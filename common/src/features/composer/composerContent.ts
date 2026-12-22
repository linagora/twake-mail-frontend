import type { Email, EmailAddress, JmapClient } from '@linagora/jmap-client-ts'

import {
  findReferencedCids,
  joinHtmlValues,
  plainTextToHtml
} from '@common/features/email/emailBody'
import { isInlineImageType } from '@common/features/email/attachmentPreview'
import { withoutBodyParts } from '@common/features/email/bodyParts'
import type { IdentitySummary } from '@common/features/identities/queries'
import { normalizeCid } from '@common/features/email/sanitizeEmailHtml'
import { isRestricted } from '@common/features/labels/restrictedDistribution'

import {
  isMarkedImportant,
  PRIORITY_HEADERS,
  type PriorityHeaders
} from '@common/features/email/importance'

import {
  ANSWERING_HEADER,
  IDENTITY_HEADER,
  parseAnswering,
  READ_RECEIPT_REQUEST_HEADER,
  type AttachedFile
} from './composeEmail'
import { sanitizeDraftHtml } from './draftHtml'
import { blockRemoteImages, fromEmailHtml, hasBlockedImages } from './emailHtml'
import type { InlineImageStore, StoredImage } from './InlineImageStore'
import { mailtoBodyHtml, type MailtoFields } from './mailto'
import { mergeRecipients, parseRecipients, type Recipient } from './recipients'
import type { RecipientKind, RecipientLists } from './RecipientsEditor'
import type { Answering } from './replyContent'
import { signatureBlock, signatureHtml } from './signature'

/** A file of the message, uploaded or uploading */
export interface ComposerAttachment extends AttachedFile {
  /** Local id, for the list */
  id: string
  status: 'uploading' | 'done' | 'failed'
  /** 0 to 100 */
  progress: number
}

/** What a composer opens with, before the editor exists */
/** Where a composer opens: in its text (recipients folded) or in To */
export type ComposerFocus = 'text' | 'recipients'

const FOCUSES: readonly string[] = ['text', 'recipients']

function isComposerFocus(value: unknown): value is ComposerFocus {
  return typeof value === 'string' && FOCUSES.includes(value)
}

export interface ComposerContent {
  identityId: string | null
  recipients: RecipientLists
  /** The optional recipient fields shown */
  shown: RecipientKind[]
  subject: string
  /** Editor HTML, images with their display URL */
  html: string
  attachments: ComposerAttachment[]
  /** The draft on the server, null before the first save */
  draftId: string | null
  /**
   * Previous versions of the draft a save failed to destroy (see
   * `saveDraft`): the next save destroys them
   */
  leftovers: string[]
  /**
   * What the message was when last saved, or opened (`fingerprint`): null
   * until the editor computes it (a draft, a new message)
   */
  savedFingerprint: string | null
  /** Message-IDs of the email answered (`In-Reply-To`) */
  inReplyTo: string[] | null
  /** Message-IDs of the thread (`References`) */
  references: string[] | null
  /** The email answered, marked once the answer is sent; null for none */
  answering: Answering | null
  /**
   * Its remote images are kept but not loaded (a reopened draft), until
   * the user shows them
   */
  hasBlockedImages: boolean
  /** Names the composer in the versions it saves (`DRAFT_SESSION_HEADER`) */
  draftSession: string
  /**
   * A save may have created a version whose id was lost (its answer never
   * came): the next one looks for it (`findStrayVersions`)
   */
  mayHaveStrays: boolean
  /**
   * "Request read receipt", "Mark as important", "Restricted
   * distribution" and "Send anonymously" of the "More" menu
   */
  options: SendOptions
  /**
   * The message answers a restricted email: restricted distribution stays
   * on, and no recipient can be added (`docs/restricted-distribution.md`)
   */
  isRestrictedRequired: boolean
  /**
   * Where read receipts go: the sender of a reopened draft (tmail-flutter);
   * null for the account address
   */
  readReceiptAddress: string | null
  /**
   * The template the message was opened from, or last saved as: "Save as
   * template" replaces it
   */
  templateId: string | null
  /**
   * Where it opens, as it was left (a composer back after a reload); null
   * to decide from what it is (`opensOnText`)
   */
  opensOn: ComposerFocus | null
}

/** The options of the "More" menu of a message */
export interface SendOptions {
  requestReadReceipt: boolean
  isImportant: boolean
  /** Sent with the `dr` keyword and the `X-Twake-Restricted-Distribution` header */
  isRestricted: boolean
  /**
   * Sent from a team mailbox, the message does not name the user in
   * `Sender`: only the address of the team shows. Without effect from the
   * user's own addresses.
   */
  isAnonymous: boolean
}

export const NO_SEND_OPTIONS: SendOptions = {
  requestReadReceipt: false,
  isImportant: false,
  isRestricted: false,
  isAnonymous: false
}

/**
 * The Bcc of an identity, added to the messages it sends when it is
 * chosen (tmail-flutter `_applyBccEmailAddressFromIdentity`)
 */
export function identityBcc(
  identity: Pick<IdentitySummary, 'bcc'> | null | undefined
): Recipient[] {
  return toRecipients(identity?.bcc)
}

const EMPTY_LINE = '<p></p>'

/** Empty lines at the end are no change: a click below the quote adds one */
function withoutTrailingEmptyLines(html: string): string {
  let end = html.length
  while (html.endsWith(EMPTY_LINE, end)) end -= EMPTY_LINE.length
  return html.slice(0, end)
}

/** What makes two states of a message different */
export function fingerprint(
  identityId: string | null,
  recipients: RecipientLists,
  subject: string,
  storageHtml: string,
  attachments: readonly Pick<ComposerAttachment, 'id' | 'status'>[],
  options: SendOptions = NO_SEND_OPTIONS
): string {
  return JSON.stringify([
    identityId,
    recipients,
    subject,
    withoutTrailingEmptyLines(storageHtml),
    options.requestReadReceipt,
    options.isImportant,
    options.isRestricted,
    options.isAnonymous,
    // Their local ids: a save moves their blobs, not the files
    attachments
      .filter(attachment => attachment.status === 'done')
      .map(attachment => attachment.id)
  ])
}

export const EMPTY_RECIPIENTS: RecipientLists = {
  to: [],
  cc: [],
  bcc: [],
  replyTo: []
}

/**
 * A new message: the signature of the default identity, below a line, and
 * its Bcc; `options` are the preferences of the user (read receipts).
 * `fromEmail` picks another identity by its address when there is one (the
 * team mailbox of the facade).
 */
export function newMessageContent(
  identities: readonly IdentitySummary[],
  options: SendOptions = NO_SEND_OPTIONS,
  fromEmail: string | null = null
): ComposerContent {
  const preferred =
    fromEmail === null
      ? undefined
      : identities.find(
          candidate => candidate.email.toLowerCase() === fromEmail
        )
  const identity = preferred ?? identities[0] ?? null
  const signature = identity ? signatureHtml(identity) : null
  const bcc = identityBcc(identity)
  return {
    identityId: identity?.id ?? null,
    recipients: { ...EMPTY_RECIPIENTS, bcc },
    shown: bcc.length > 0 ? ['bcc'] : [],
    subject: '',
    html: `<p></p>${signature === null ? '' : signatureBlock(signature)}`,
    attachments: [],
    draftId: null,
    leftovers: [],
    savedFingerprint: null,
    inReplyTo: null,
    references: null,
    answering: null,
    hasBlockedImages: false,
    draftSession: crypto.randomUUID(),
    mayHaveStrays: false,
    options,
    isRestrictedRequired: false,
    readReceiptAddress: null,
    templateId: null,
    opensOn: null
  }
}

/**
 * A new message from a `mailto:` link: its recipients (the Bcc of the
 * identity kept beside its own, as tmail-flutter), its subject, and its
 * body as plain text above the signature
 */
export function mailtoContent(
  identities: readonly IdentitySummary[],
  mailto: MailtoFields,
  options: SendOptions = NO_SEND_OPTIONS
): ComposerContent {
  const content = newMessageContent(identities, options)
  const recipients: RecipientLists = {
    to: parseRecipients(mailto.to.join(',')),
    cc: parseRecipients(mailto.cc.join(',')),
    bcc: mergeRecipients(
      parseRecipients(mailto.bcc.join(',')),
      content.recipients.bcc
    ),
    replyTo: []
  }
  const body = mailto.body ?? ''
  return {
    ...content,
    recipients,
    shown: (['cc', 'bcc'] as const).filter(kind => recipients[kind].length > 0),
    subject: mailto.subject ?? '',
    html:
      body === ''
        ? content.html
        : content.html.replace(/^<p><\/p>/, mailtoBodyHtml(body))
  }
}

/**
 * The properties of a draft the composer reads. A body property comes
 * before `attachments`: tmail-backend answers serverFail otherwise
 * (tmail-backend#2686), and past four properties the order it uses is not
 * this one: this exact list is checked by the end to end tests.
 */
export const DRAFT_PROPERTIES = [
  'htmlBody',
  'textBody',
  'bodyValues',
  'attachments',
  'subject',
  'from',
  'sender',
  'to',
  'cc',
  'bcc',
  'replyTo',
  'inReplyTo',
  'references',
  'keywords',
  'mailboxIds',
  IDENTITY_HEADER,
  ANSWERING_HEADER,
  READ_RECEIPT_REQUEST_HEADER,
  ...PRIORITY_HEADERS
] as const

const DRAFT_BODY_PROPERTIES = [
  'partId',
  'blobId',
  'type',
  'size',
  'name',
  'disposition',
  'cid',
  'charset'
] as const

type DraftEmail = Pick<
  Email,
  | 'id'
  | 'htmlBody'
  | 'bodyValues'
  | 'attachments'
  | 'subject'
  | 'from'
  | 'sender'
  | 'to'
  | 'cc'
  | 'bcc'
  | 'replyTo'
  | 'inReplyTo'
  | 'references'
  | 'keywords'
> & {
  [IDENTITY_HEADER]?: string | null
  [ANSWERING_HEADER]?: string | null
  [READ_RECEIPT_REQUEST_HEADER]?: string | null
} & PriorityHeaders

function toRecipients(
  addresses: EmailAddress[] | null | undefined
): Recipient[] {
  return (addresses ?? []).map(address => ({
    name: address.name ?? null,
    email: address.email
  }))
}

function draftHtml(email: DraftEmail): string {
  const html = joinHtmlValues(email.htmlBody, email.bodyValues)
  if (html !== '') return html
  return email.htmlBody
    .map(part => email.bodyValues[part.partId ?? '']?.value ?? '')
    .map(plainTextToHtml)
    .join('')
}

/** The identity of a draft: the one it names, else the one of its sender */
function draftIdentity(
  email: DraftEmail,
  identities: readonly IdentitySummary[]
): string | null {
  const named = (email[IDENTITY_HEADER] ?? '').trim()
  const sender = email.from?.[0]?.email.toLowerCase()
  return (
    identities.find(identity => identity.id === named)?.id ??
    identities.find(identity => identity.email.toLowerCase() === sender)?.id ??
    identities[0]?.id ??
    null
  )
}

/**
 * Whether a restricted draft answers a restricted email, so that it keeps
 * the constraints of the answer (no recipient added, the option locked).
 * The draft knows what it answers (`ANSWERING_HEADER`, written by this app):
 * the answered email is read again, the source of truth, rather than
 * trusting the draft alone, so that a reply where the author turned the
 * option on by hand stays free. When the answered email cannot be told
 * (deleted since, the request failing, or a draft of another client that
 * only has `In-Reply-To`), the lock stays: it fails closed.
 */
async function answersRestrictedEmail(
  client: JmapClient,
  accountId: string,
  draft: Pick<DraftEmail, 'inReplyTo'>,
  answering: Answering | null
): Promise<boolean> {
  if (answering === null) return (draft.inReplyTo ?? []).length > 0
  try {
    const response = await client.call('Email/get', {
      accountId,
      ids: [answering.emailId],
      properties: ['keywords']
    })
    const answered = response.list[0]
    return answered === undefined || isRestricted(answered.keywords)
  } catch (error: unknown) {
    console.warn('[composer] Answered email not read', error)
    return true
  }
}

/**
 * A draft of the server, as the composer reopens it: its inline images
 * registered and downloaded, its other files attached. A template opens
 * the same way, as a new message that "Save as template" updates
 * (tmail-flutter `editAsNewEmail` with its template id). With `asNew`, any
 * email opens that way: recipients, subject, body, attachments, importance
 * and read receipt request are kept, the identity is the one the email
 * names, else the default one.
 */
export async function loadDraftContent(
  client: JmapClient,
  accountId: string,
  draftId: string,
  identities: readonly IdentitySummary[],
  images: InlineImageStore,
  {
    isTemplate = false,
    asNew = false,
    isAnonymousByDefault = false
  }: {
    isTemplate?: boolean
    asNew?: boolean
    /** The preference of the user, for a template (it keeps no `Sender`) */
    isAnonymousByDefault?: boolean
  } = {}
): Promise<ComposerContent> {
  // A template or an email edited as new opens as a message of its own
  const isCopy = isTemplate || asNew
  const response = await client.call('Email/get', {
    accountId,
    ids: [draftId],
    properties: [...DRAFT_PROPERTIES],
    bodyProperties: [...DRAFT_BODY_PROPERTIES],
    fetchHTMLBodyValues: true
  })
  // SAFETY: the header property asked above comes back under its name
  const found = response.list[0] as DraftEmail | undefined
  if (!found) throw new Error(`Draft ${draftId} not found`)
  const email = withoutBodyParts(found)
  // Its HTML comes from the server, maybe from someone else: sanitized as
  // a quote, its own blocks (signature, Drive cards) given back
  const html = sanitizeDraftHtml(draftHtml(email), { isForeign: asNew })
  const inline = findReferencedCids(html)
  const attachments: ComposerAttachment[] = []
  for (const part of email.attachments) {
    const cid = part.cid ? normalizeCid(part.cid) : null
    if (
      cid !== null &&
      inline.has(cid) &&
      part.blobId &&
      isInlineImageType(part.type)
    ) {
      images.register({
        cid,
        blobId: part.blobId,
        type: part.type,
        size: part.size,
        name: part.name ?? cid
      })
    } else if (part.blobId) {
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
  // Its remote images wait for the user, as in the reader
  const editorHtml = blockRemoteImages(
    fromEmailHtml(html, cid => images.urlFor(cid))
  )
  const recipients: RecipientLists = {
    to: toRecipients(email.to),
    cc: toRecipients(email.cc),
    bcc: toRecipients(email.bcc),
    replyTo: toRecipients(email.replyTo)
  }
  const answering = isCopy ? null : parseAnswering(email[ANSWERING_HEADER])
  const isRestrictedDraft = isRestricted(email.keywords)
  return {
    identityId: draftIdentity(email, identities),
    recipients,
    shown: (['cc', 'bcc', 'replyTo'] as const).filter(
      kind => recipients[kind].length > 0
    ),
    subject: email.subject ?? '',
    html: editorHtml,
    attachments,
    draftId: isCopy ? null : draftId,
    leftovers: [],
    savedFingerprint: null,
    // Edited as new, it answers nothing (tmail-flutter sets these for
    // replies and forwards only)
    inReplyTo: asNew ? null : (email.inReplyTo ?? null),
    references: asNew ? null : (email.references ?? null),
    answering,
    hasBlockedImages: hasBlockedImages(editorHtml),
    draftSession: crypto.randomUUID(),
    mayHaveStrays: false,
    options: {
      requestReadReceipt: (email[READ_RECEIPT_REQUEST_HEADER] ?? '') !== '',
      isImportant: isMarkedImportant(email),
      isRestricted: isRestrictedDraft,
      // A draft names the user in Sender unless it is sent anonymously
      isAnonymous: isTemplate
        ? isAnonymousByDefault
        : (email.sender ?? []).length === 0
    },
    isRestrictedRequired:
      isRestrictedDraft &&
      !isCopy &&
      (await answersRestrictedEmail(client, accountId, email, answering)),
    readReceiptAddress: isCopy ? null : (email.from?.[0]?.email ?? null),
    templateId: isTemplate ? draftId : null,
    opensOn: null
  }
}

// --- kept by the browser (tmail-flutter ADR 0112, `docs/composer-drafts.md`) ---------------

/** A composer as the browser keeps it (`composerStorage`): images by Content-ID, no URL */
export interface ComposerSnapshot {
  identityId: string | null
  recipients: RecipientLists
  shown: RecipientKind[]
  subject: string
  /** Editor HTML, images in `cid:` form */
  html: string
  images: Omit<StoredImage, 'url'>[]
  /** The uploaded files only */
  attachments: AttachedFile[]
  draftId: string | null
  /** Absent from the snapshots written before it existed */
  leftovers?: string[]
  savedFingerprint: string | null
  inReplyTo?: string[] | null
  references?: string[] | null
  answering?: Answering | null
  draftSession?: string
  mayHaveStrays?: boolean
  options?: SendOptions
  /** Absent from the snapshots written before it existed */
  isRestrictedRequired?: boolean
  readReceiptAddress?: string | null
  templateId?: string | null
  /** Absent from the snapshots written before it existed */
  opensOn?: ComposerFocus
}

function isSnapshot(value: unknown): value is ComposerSnapshot {
  return (
    typeof value === 'object' &&
    value !== null &&
    'html' in value &&
    typeof value.html === 'string' &&
    'recipients' in value &&
    'images' in value &&
    Array.isArray(value.images) &&
    'attachments' in value &&
    Array.isArray(value.attachments)
  )
}

/** What the browser kept, if it is a composer */
export function parseSnapshot(value: unknown): ComposerSnapshot | null {
  return isSnapshot(value) ? value : null
}

/** A composer back after a reload, its images downloaded again */
export async function restoreSnapshotContent(
  snapshot: ComposerSnapshot,
  images: InlineImageStore
): Promise<ComposerContent> {
  snapshot.images.forEach(image => {
    images.register(image)
  })
  await images.downloadAll()
  const html = fromEmailHtml(snapshot.html, cid => images.urlFor(cid))
  return {
    identityId: snapshot.identityId,
    recipients: snapshot.recipients,
    shown: snapshot.shown,
    subject: snapshot.subject,
    html,
    attachments: snapshot.attachments.map(file => ({
      ...file,
      id: file.blobId,
      status: 'done',
      progress: 100
    })),
    draftId: snapshot.draftId,
    leftovers: (snapshot.leftovers ?? []).filter(
      (id): id is string => typeof id === 'string'
    ),
    savedFingerprint: snapshot.savedFingerprint,
    inReplyTo: snapshot.inReplyTo ?? null,
    references: snapshot.references ?? null,
    answering: snapshot.answering ?? null,
    hasBlockedImages: hasBlockedImages(html),
    draftSession:
      typeof snapshot.draftSession === 'string'
        ? snapshot.draftSession
        : crypto.randomUUID(),
    mayHaveStrays: snapshot.mayHaveStrays === true,
    options: {
      requestReadReceipt: snapshot.options?.requestReadReceipt === true,
      isImportant: snapshot.options?.isImportant === true,
      isRestricted: snapshot.options?.isRestricted === true,
      isAnonymous: snapshot.options?.isAnonymous === true
    },
    isRestrictedRequired: snapshot.isRestrictedRequired === true,
    readReceiptAddress:
      typeof snapshot.readReceiptAddress === 'string'
        ? snapshot.readReceiptAddress
        : null,
    templateId:
      typeof snapshot.templateId === 'string' ? snapshot.templateId : null,
    opensOn: isComposerFocus(snapshot.opensOn) ? snapshot.opensOn : null
  }
}
