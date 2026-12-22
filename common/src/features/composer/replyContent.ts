import type { Email, JmapClient } from '@linagora/jmap-client-ts'

import {
  findReferencedCids,
  joinHtmlValues,
  plainTextToHtml
} from '@common/features/email/emailBody'
import { isInlineImageType } from '@common/features/email/attachmentPreview'
import { withoutBodyParts } from '@common/features/email/bodyParts'
import type { RemoteContentPolicy } from '@common/features/email/remoteContentPolicy'
import { normalizeCid } from '@common/features/email/sanitizeEmailHtml'
import { LIST_POST_HEADER } from '@common/features/email/queries'
import { identityForEmail } from '@common/features/identities/identityForEmail'
import { isRestricted } from '@common/features/labels/restrictedDistribution'
import type { IdentitySummary } from '@common/features/identities/queries'
import type { MailboxSummary } from '@common/features/mailbox/queries'

import {
  identityBcc,
  NO_SEND_OPTIONS,
  type ComposerAttachment,
  type ComposerContent,
  type SendOptions
} from './composerContent'
import { blockRemoteImages, fromEmailHtml, hasBlockedImages } from './emailHtml'
import type { InlineImageStore } from './InlineImageStore'
import { buildQuoteHtml, prefixSubject, type QuoteLabels } from './quote'
import { mergeRecipients } from './recipients'
import {
  replyRecipients,
  type IsSelf,
  type ReplyAction
} from './replyRecipients'
import { signatureBlock, signatureHtml } from './signature'

/** What the answer to an email is made of */
const SOURCE_PROPERTIES = [
  'id',
  'mailboxIds',
  'keywords',
  'messageId',
  'references',
  'receivedAt',
  'subject',
  'from',
  'to',
  'cc',
  'bcc',
  'replyTo',
  'htmlBody',
  'bodyValues',
  'attachments',
  LIST_POST_HEADER
] as const

const SOURCE_BODY_PROPERTIES = [
  'partId',
  'blobId',
  'type',
  'size',
  'name',
  'disposition',
  'cid',
  'charset'
] as const

type SourceEmail = Pick<
  Email,
  | 'id'
  | 'mailboxIds'
  | 'keywords'
  | 'messageId'
  | 'references'
  | 'receivedAt'
  | 'subject'
  | 'from'
  | 'to'
  | 'cc'
  | 'bcc'
  | 'replyTo'
  | 'htmlBody'
  | 'bodyValues'
  | 'attachments'
> & { [LIST_POST_HEADER]?: string[] | null }

/** The keyword the answered email gets once the answer is sent */
export type AnswerKeyword = '$answered' | '$forwarded'

/** The email a composer answers */
export interface Answering {
  emailId: string
  keyword: AnswerKeyword
}

/** The strings of an answer, in the UI language */
export interface ReplyLabels {
  quote: QuoteLabels
  replyPrefix: string
  forwardPrefix: string
}

function bodyHtml(email: SourceEmail): string {
  const html = joinHtmlValues(email.htmlBody, email.bodyValues)
  if (html !== '') return html
  return email.htmlBody
    .map(part => email.bodyValues[part.partId ?? '']?.value ?? '')
    .map(plainTextToHtml)
    .join('')
}

/**
 * Message-IDs of an answer (RFC 5322 3.6.4): a reply is `In-Reply-To` the
 * email, both reference its `References` then its `Message-ID`; a forward
 * only references it, as tmail-flutter does.
 */
export function threadHeaders(
  source: Pick<SourceEmail, 'messageId' | 'references'>,
  action: ReplyAction
): { inReplyTo: string[] | null; references: string[] | null } {
  const messageId = source.messageId ?? []
  const references = Array.from(
    new Set([...(source.references ?? []), ...messageId])
  )
  return {
    inReplyTo:
      action === 'forward' || messageId.length === 0 ? null : messageId,
    references: references.length === 0 ? null : references
  }
}

/**
 * A composer answering an email (reply, reply all, reply to list,
 * forward), as tmail-flutter opens it: the recipients of its rules, the
 * subject with the prefix of the UI language, two empty lines, the
 * signature of the identity that received the email (its team mailbox or
 * alias, `identityForEmail`; tmail-flutter takes the default one), then the
 * quote. The quote keeps the
 * email's HTML (sanitized) in an HtmlBlock; its `cid:` images are
 * registered, to be sent again as inline parts. A forward also takes the
 * other files of the email (the same blobs), which the user can remove.
 * The answer to a restricted email is restricted, and must stay so
 * (`isRestrictedRequired`); the composer shows it only when the account
 * has the feature.
 */
export async function loadReplyContent(
  client: JmapClient,
  accountId: string,
  reply: { emailId: string; action: ReplyAction },
  identities: readonly IdentitySummary[],
  mailboxes: readonly MailboxSummary[],
  images: InlineImageStore,
  labels: ReplyLabels,
  locale: string,
  isSelf: IsSelf,
  allowsRemoteContent: RemoteContentPolicy,
  options: SendOptions = NO_SEND_OPTIONS
): Promise<ComposerContent> {
  const response = await client.call('Email/get', {
    accountId,
    ids: [reply.emailId],
    properties: [...SOURCE_PROPERTIES],
    bodyProperties: [...SOURCE_BODY_PROPERTIES],
    fetchHTMLBodyValues: true
  })
  // SAFETY: the header property asked above comes back under its name
  const found = response.list[0] as SourceEmail | undefined
  if (!found) throw new Error(`Email ${reply.emailId} not found`)
  const source = withoutBodyParts(found)
  const { action } = reply
  const isForward = action === 'forward'
  const isRestrictedRequired = isRestricted(source.keywords)

  const html = bodyHtml(source)
  const inline = findReferencedCids(html)
  const attachments: ComposerAttachment[] = []
  for (const part of source.attachments) {
    if (!part.blobId) continue
    const cid = part.cid ? normalizeCid(part.cid) : null
    if (cid !== null && inline.has(cid) && isInlineImageType(part.type)) {
      images.register({
        cid,
        blobId: part.blobId,
        type: part.type,
        size: part.size,
        name: part.name ?? cid
      })
    } else if (isForward) {
      attachments.push({
        id: part.blobId,
        blobId: part.blobId,
        type: part.type,
        name: part.name ?? part.blobId,
        size: part.size,
        charset: part.charset,
        status: 'done',
        progress: 100
      })
    }
  }
  await images.downloadAll()

  const quote = buildQuoteHtml(
    isForward ? 'forward' : 'reply',
    {
      receivedAt: source.receivedAt,
      subject: source.subject,
      from: source.from,
      to: source.to,
      cc: source.cc,
      bcc: source.bcc,
      replyTo: source.replyTo,
      html
    },
    labels.quote,
    locale
  )
  const recipients = replyRecipients(
    {
      from: source.from,
      to: source.to,
      cc: source.cc,
      bcc: source.bcc,
      replyTo: source.replyTo,
      listPost: source[LIST_POST_HEADER] ?? null
    },
    action,
    isSelf
  )
  const { identity } = identityForEmail(source, { identities, mailboxes })
  const signature = identity ? signatureHtml(identity) : null
  // The quote is text to edit: its cid images shown, its remote ones as in
  // the reader, shown or waiting for the user (the signature block keeps
  // its own)
  const composed = fromEmailHtml(
    [
      '<p></p><p></p>',
      signature === null ? '' : signatureBlock(signature),
      `<div data-html-block="quote">${quote}</div>`
    ].join(''),
    cid => images.urlFor(cid)
  )
  const editorHtml = allowsRemoteContent({
    id: source.id,
    senderEmail: source.from?.[0]?.email ?? null
  })
    ? composed
    : blockRemoteImages(composed)
  // Nobody the conversation does not have joins a restricted answer
  const bcc = isRestrictedRequired
    ? recipients.bcc
    : mergeRecipients(recipients.bcc, identityBcc(identity))
  return {
    identityId: identity?.id ?? null,
    recipients: { ...recipients, bcc, replyTo: [] },
    shown: (['cc', 'bcc'] as const).filter(kind =>
      kind === 'bcc' ? bcc.length > 0 : recipients[kind].length > 0
    ),
    subject: isForward
      ? prefixSubject(source.subject, 'Fwd:', labels.forwardPrefix)
      : prefixSubject(source.subject, 'Re:', labels.replyPrefix),
    html: editorHtml,
    attachments,
    draftId: null,
    leftovers: [],
    savedFingerprint: null,
    ...threadHeaders(source, action),
    answering: {
      emailId: source.id,
      keyword: isForward ? '$forwarded' : '$answered'
    },
    hasBlockedImages: hasBlockedImages(editorHtml),
    draftSession: crypto.randomUUID(),
    mayHaveStrays: false,
    options: isRestrictedRequired
      ? { ...options, isRestricted: true }
      : options,
    isRestrictedRequired,
    readReceiptAddress: null,
    templateId: null,
    opensOn: null
  }
}
