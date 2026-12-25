import type { Email } from '@linagora/jmap-client-ts'

import { SEEN, type EmailKeyword } from '@common/features/email/keywords'
import { readThreadPreference } from '@common/features/settings/threadPreference'

/**
 * What an action needs to know of an email: where it is, its keywords, and
 * its Message-ID when known, which its copies share
 */
export type TargetEmail = Pick<Email, 'id' | 'mailboxIds' | 'keywords'> &
  Partial<Pick<Email, 'messageId'>>

/**
 * The number of mails among `emails` as the user sees them: the copies of a
 * mail delivered several times (one Message-ID) count once
 */
export function countMails(emails: readonly TargetEmail[]): number {
  const seen = new Set<string>()
  return emails.filter(email => {
    const messageIds = email.messageId ?? []
    if (messageIds.some(id => seen.has(id))) return false
    for (const id of messageIds) seen.add(id)
    return true
  }).length
}

/**
 * The number of emails a toast or a confirmation tells about: with
 * conversations, the copies of a mail count once, as they are shown; else
 * each email, which is a row of its own
 */
export function countShownMails(emails: readonly TargetEmail[]): number {
  return readThreadPreference() ? countMails(emails) : emails.length
}

/** What an action does to each email */
export type EmailOperation =
  | {
      kind: 'move'
      /**
       * The mailbox the email is taken out of (the folder shown); null, or a
       * mailbox the email is not in, takes it out of all its mailboxes
       */
      from: string | null
      to: string
      /** Also marks the email read (moving to Spam) */
      markSeen?: boolean
    }
  /** A system keyword, or the keyword of a label */
  | { kind: 'keyword'; keyword: EmailKeyword | (string & {}); isSet: boolean }
  /** Several keywords at once, set (true) or taken off (false) */
  | { kind: 'keywords'; keywords: Readonly<Record<string, boolean>> }
  | { kind: 'destroy' }

/** The change of one email: its state before and after, null once destroyed */
export interface EmailChange {
  before: TargetEmail
  after: TargetEmail | null
}

/** An `Email/set` patch: `mailboxIds/<id>` and `keywords/<keyword>` paths */
export type EmailPatch = Record<string, true | null>

function withFlag(
  map: Record<string, true>,
  key: string,
  isSet: boolean
): Record<string, true> {
  if (isSet) return { ...map, [key]: true }
  const { [key]: _removed, ...rest } = map
  return rest
}

function applyOperation(
  email: TargetEmail,
  operation: EmailOperation
): TargetEmail | null {
  switch (operation.kind) {
    case 'destroy':
      return null
    case 'keyword':
      return {
        ...email,
        keywords: withFlag(email.keywords, operation.keyword, operation.isSet)
      }
    case 'keywords':
      return {
        ...email,
        keywords: Object.entries(operation.keywords).reduce(
          (keywords, [keyword, isSet]) => withFlag(keywords, keyword, isSet),
          email.keywords
        )
      }
    case 'move': {
      const { from, to, markSeen = false } = operation
      const sources =
        from !== null && from in email.mailboxIds
          ? [from]
          : Object.keys(email.mailboxIds)
      let mailboxIds: Record<string, true> = { ...email.mailboxIds }
      for (const source of sources) {
        mailboxIds = withFlag(mailboxIds, source, false)
      }
      return {
        ...email,
        mailboxIds: withFlag(mailboxIds, to, true),
        keywords: markSeen
          ? withFlag(email.keywords, SEEN, true)
          : email.keywords
      }
    }
  }
}

function sameKeys(
  left: Record<string, true>,
  right: Record<string, true>
): boolean {
  const leftKeys = Object.keys(left)
  return (
    leftKeys.length === Object.keys(right).length &&
    leftKeys.every(key => key in right)
  )
}

function isNoOp(change: EmailChange): boolean {
  const { before, after } = change
  return (
    after !== null &&
    sameKeys(before.mailboxIds, after.mailboxIds) &&
    sameKeys(before.keywords, after.keywords)
  )
}

/**
 * The change `operation` makes to each email; emails it would leave as they
 * are (already read, already there) are left out, as tmail-flutter does.
 */
export function planEmailChanges(
  emails: readonly TargetEmail[],
  operation: EmailOperation
): EmailChange[] {
  const seen = new Set<string>()
  return emails.flatMap(email => {
    if (seen.has(email.id)) return []
    seen.add(email.id)
    const change = { before: email, after: applyOperation(email, operation) }
    return isNoOp(change) ? [] : [change]
  })
}

function keysOnlyIn(
  map: Record<string, true>,
  other: Record<string, true>
): string[] {
  return Object.keys(map).filter(key => !(key in other))
}

/**
 * Where the undo of a mailbox change puts the email, from where it is now.
 * Still in the mailboxes the change put it in: out of those, back in the
 * ones it was taken out of, the others kept. Moved again since (another
 * tab, another client): back to exactly the mailboxes it was in, else it
 * would end up in two folders.
 */
function undoneMailboxIds(
  { before, after }: { before: TargetEmail; after: TargetEmail },
  current: TargetEmail
): Record<string, true> {
  const added = keysOnlyIn(after.mailboxIds, before.mailboxIds)
  const removed = keysOnlyIn(before.mailboxIds, after.mailboxIds)
  if (added.length === 0 && removed.length === 0) return current.mailboxIds
  if (!added.every(id => id in current.mailboxIds)) return before.mailboxIds
  const withoutAdded = added.reduce(
    (mailboxIds, id) => withFlag(mailboxIds, id, false),
    current.mailboxIds
  )
  return removed.reduce(
    (mailboxIds, id) => withFlag(mailboxIds, id, true),
    withoutAdded
  )
}

/** Back the keywords the change set or took off, the others kept */
function undoneKeywords(
  { before, after }: { before: TargetEmail; after: TargetEmail },
  current: TargetEmail
): Record<string, true> {
  const withoutAdded = keysOnlyIn(after.keywords, before.keywords).reduce(
    (keywords, keyword) => withFlag(keywords, keyword, false),
    current.keywords
  )
  return keysOnlyIn(before.keywords, after.keywords).reduce(
    (keywords, keyword) => withFlag(keywords, keyword, true),
    withoutAdded
  )
}

/**
 * The changes that undo `changes`, planned from the emails as they are now
 * (`findCurrent`, null when unknown: as the change left it), not from the
 * state the change left: another client may have changed them meanwhile.
 * A destroyed email cannot come back; one already back is left out.
 */
export function undoEmailChanges(
  changes: readonly EmailChange[],
  findCurrent: (id: string) => TargetEmail | null
): EmailChange[] {
  return changes.flatMap(({ before, after }) => {
    if (after === null) return []
    const current = findCurrent(before.id) ?? after
    const change = {
      before: current,
      after: {
        ...current,
        mailboxIds: undoneMailboxIds({ before, after }, current),
        keywords: undoneKeywords({ before, after }, current)
      }
    }
    return isNoOp(change) ? [] : [change]
  })
}

function diffFlags(
  prefix: string,
  before: Record<string, true>,
  after: Record<string, true>,
  patch: EmailPatch
): void {
  for (const key of Object.keys(before)) {
    if (!(key in after)) patch[`${prefix}/${key}`] = null
  }
  for (const key of Object.keys(after)) {
    if (!(key in before)) patch[`${prefix}/${key}`] = true
  }
}

/**
 * The `Email/set` patch of a change, path by path (`mailboxIds/<id>`,
 * `keywords/<keyword>`), never whole maps: changes made meanwhile by other
 * clients to the other mailboxes and keywords are kept. Null to destroy.
 */
export function toEmailPatch({
  before,
  after
}: EmailChange): EmailPatch | null {
  if (after === null) return null
  const patch: EmailPatch = {}
  diffFlags('mailboxIds', before.mailboxIds, after.mailboxIds, patch)
  diffFlags('keywords', before.keywords, after.keywords, patch)
  return patch
}
