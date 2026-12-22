import { queryOptions } from '@tanstack/react-query'
import type { Email, JmapClient } from '@linagora/jmap-client-ts'

import type { QueryOptionsFor } from '@common/app/queryOptionsTypes'

import { PRIORITY_HEADERS, type PriorityHeaders } from './importance'
import { SMIME_STATUS_HEADER } from './smimeStatus'
import { CALENDAR_SENDER_MISMATCH_HEADER } from './calendarSenderMismatch'
import { withoutBodyParts } from './bodyParts'
import {
  SUSPICIOUS_DISPLAY_NAME_HEADER,
  SUSPICIOUS_DOMAIN_HEADER,
  TWP_MESSAGE_HEADER
} from './twpWarnings'

/** The email properties the reading view shows */
export const EMAIL_VIEW_PROPERTIES = [
  'id',
  'threadId',
  'mailboxIds',
  'keywords',
  'receivedAt',
  'subject',
  'from',
  'sender',
  'to',
  'cc',
  'bcc',
  'htmlBody',
  'bodyValues',
  // Before attachments, as tmail-backend expects (#2686): a text/plain
  // body part listed among them too is told apart (withoutBodyParts)
  'textBody',
  'attachments',
  'hasAttachment',
  'replyTo',
  'blobId',
  'sender'
] as const

/** The posting address of a mailing list (RFC 2369), for "Reply to list" */
export const LIST_POST_HEADER = 'header:List-Post:asURLs'

/** Where to unsubscribe (RFC 2369): the `<…>` URLs of the header */
export const LIST_UNSUBSCRIBE_HEADER = 'header:List-Unsubscribe:asURLs'

/** Where the sender asks a read receipt to go (RFC 8098, RFC 9007) */
export const READ_RECEIPT_HEADER = 'header:Disposition-Notification-To:asText'

export type EmailDetail = Pick<
  Email,
  Exclude<
    (typeof EMAIL_VIEW_PROPERTIES)[number],
    'replyTo' | 'blobId' | 'sender' | 'textBody'
  >
> &
  Partial<Pick<Email, 'replyTo' | 'blobId' | 'sender' | 'textBody'>> &
  PriorityHeaders & {
    [LIST_POST_HEADER]?: string[] | null
    [LIST_UNSUBSCRIBE_HEADER]?: string[] | null
    [READ_RECEIPT_HEADER]?: string | null
    [TWP_MESSAGE_HEADER]?: string[] | null
    [SUSPICIOUS_DISPLAY_NAME_HEADER]?: string | null
    [SUSPICIOUS_DOMAIN_HEADER]?: string | null
    [CALENDAR_SENDER_MISMATCH_HEADER]?: string | null
    [SMIME_STATUS_HEADER]?: string | null
  }

export type EmailDetailKey = readonly ['email', string, 'detail', string]

export const emailKeys = {
  all: (accountId: string): readonly ['email', string] => ['email', accountId],
  detail: (accountId: string, emailId: string): EmailDetailKey => [
    ...emailKeys.all(accountId),
    'detail',
    emailId
  ]
}

/**
 * An email with the values of its HTML body parts (the text parts when it
 * has no HTML), or null when it does not exist (any more).
 */
export function emailQueryOptions(
  client: JmapClient,
  accountId: string,
  emailId: string
): QueryOptionsFor<EmailDetail | null, EmailDetailKey> {
  return queryOptions({
    queryKey: emailKeys.detail(accountId, emailId),
    queryFn: async ({ signal }): Promise<EmailDetail | null> => {
      const response = await client.call(
        'Email/get',
        {
          accountId,
          ids: [emailId],
          properties: [
            ...EMAIL_VIEW_PROPERTIES,
            LIST_POST_HEADER,
            LIST_UNSUBSCRIBE_HEADER,
            READ_RECEIPT_HEADER,
            TWP_MESSAGE_HEADER,
            SUSPICIOUS_DISPLAY_NAME_HEADER,
            SUSPICIOUS_DOMAIN_HEADER,
            CALENDAR_SENDER_MISMATCH_HEADER,
            SMIME_STATUS_HEADER,
            ...PRIORITY_HEADERS
          ],
          fetchHTMLBodyValues: true
        },
        { signal }
      )
      // SAFETY: the properties asked above, the header under its name
      const email = response.list[0] as EmailDetail | undefined
      return email ? withoutBodyParts(email) : null
    }
  })
}
