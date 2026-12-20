import type { EmailAddress } from '@linagora/jmap-client-ts'

import { formatAddressName } from '@common/features/email/addresses'
import {
  DRAFT,
  FLAGGED,
  hasKeyword,
  SEEN
} from '@common/features/email/keywords'
import { deletesForever } from '@common/features/emailActions/useRemoveEmails'
import {
  hasMailboxRole,
  isDraftsMailbox,
  isPersonalMailbox
} from '@common/features/mailbox/mailboxTree'
import type { MailboxSummary } from '@common/features/mailbox/queries'

import type { MessageIdentity, ThreadMember } from './queries'

/** What the row of a conversation shows of all its emails */
export interface ThreadSummary {
  /**
   * Every email of the conversation, the oldest first: what actions target,
   * the copies in Sent included
   */
  members: readonly ThreadMember[]
  count: number
  /**
   * The senders, each once, in the order they wrote; "me" for the user (the
   * owner's name in a mailbox delegated to them)
   */
  participants: readonly string[]
  /** One of its emails is unread, starred, has an attachment */
  isUnread: boolean
  isStarred: boolean
  hasAttachment: boolean
}

function isOwnAddress(address: EmailAddress, ownAddress: string): boolean {
  return address.email.toLowerCase() === ownAddress.toLowerCase()
}

/**
 * The copy in Sent of an email the user sent to themselves duplicates the
 * one received: tmail-flutter hides it (`checkEmailValidForThreadDetail`)
 */
export function isOwnSentCopy(
  email: Pick<ThreadMember, 'mailboxIds' | 'from' | 'to'>,
  sentId: string | null,
  ownAddress: string
): boolean {
  const isMine = (address: EmailAddress): boolean =>
    isOwnAddress(address, ownAddress)
  return (
    sentId !== null &&
    sentId in email.mailboxIds &&
    (email.from ?? []).some(isMine) &&
    (email.to ?? []).some(isMine)
  )
}

/**
 * An email the user received from someone else: not one they sent (in Sent,
 * or from their address) nor a draft of theirs
 */
export function isReceivedFromOthers(
  email: Pick<ThreadMember, 'mailboxIds' | 'from' | 'keywords'>,
  sentId: string | null,
  ownAddress: string
): boolean {
  const isSent = sentId !== null && sentId in email.mailboxIds
  const isFromMe = (email.from ?? []).some(address =>
    isOwnAddress(address, ownAddress)
  )
  return !isSent && !isFromMe && !hasKeyword(email, DRAFT)
}

/** The folders of the team mailboxes the user belongs to, by id */
export function getTeamMailboxIds(
  mailboxes: readonly Pick<MailboxSummary, 'id' | 'namespace'>[]
): ReadonlySet<string> {
  return new Set(
    mailboxes
      .filter(mailbox => !isPersonalMailbox(mailbox))
      .map(mailbox => mailbox.id)
  )
}

function isTeamCopy(
  email: Pick<ThreadMember, 'mailboxIds'>,
  teamMailboxIds: ReadonlySet<string>
): boolean {
  const mailboxIds = Object.keys(email.mailboxIds)
  return mailboxIds.length > 0 && mailboxIds.every(id => teamMailboxIds.has(id))
}

/**
 * A mail a team mailbox sent to one of its members has two copies in the
 * member's account, the team's in its Sent and the member's, and
 * tmail-backend puts them in the same thread. The conversation shows the
 * side of `keptEmailId` (the email opened, the email of the row): a copy of
 * the other side whose Message-ID is one of this side is hidden, so that the
 * mail is shown, counted and acted on once.
 */
export function withoutTeamCopies<
  T extends Pick<ThreadMember, 'id' | 'mailboxIds'> & MessageIdentity
>(
  emails: readonly T[],
  keptEmailId: string,
  teamMailboxIds: ReadonlySet<string>
): T[] {
  const kept = emails.find(email => email.id === keptEmailId)
  const isTeamSide = kept !== undefined && isTeamCopy(kept, teamMailboxIds)
  const isOnSide = (email: T): boolean =>
    isTeamCopy(email, teamMailboxIds) === isTeamSide
  const sideMessageIds = new Set(
    emails.filter(isOnSide).flatMap(email => email.messageId ?? [])
  )
  return emails.filter(
    email =>
      isOnSide(email) ||
      !(email.messageId ?? []).some(id => sideMessageIds.has(id))
  )
}

type CopyIdentity = Pick<ThreadMember, 'id'> & MessageIdentity

/**
 * A mail delivered several times, through several mailing lists, has a copy
 * per delivery in the user's folders, all with its Message-ID and in the
 * same thread. One copy is shown and counted: one of `keptEmailIds` (the
 * email opened or of the row, the copies already shown) if it is one, else
 * the first unread, so that the message shows unread, else the first. The
 * actions still take every copy (`withCopies`).
 */
export function oneCopyPerMessage<
  T extends CopyIdentity & Pick<ThreadMember, 'keywords'>
>(emails: readonly T[], keptEmailIds: ReadonlySet<string>): T[] {
  const claimed = new Set<string>()
  const shown = new Set<string>()
  // In the order of `keptEmailIds`: the email opened before those shown
  const kept = [...keptEmailIds].flatMap(id =>
    emails.filter(email => email.id === id)
  )
  const unread = emails.filter(email => !hasKeyword(email, SEEN))
  for (const email of [...kept, ...unread, ...emails]) {
    const messageIds = email.messageId ?? []
    if (messageIds.some(id => claimed.has(id))) continue
    for (const id of messageIds) claimed.add(id)
    shown.add(email.id)
  }
  return emails.filter(email => shown.has(email.id))
}

/** `emails` and their copies among `all`: what an action on them takes */
export function withCopies<T extends CopyIdentity>(
  emails: readonly T[],
  all: readonly T[]
): T[] {
  const ids = new Set(emails.map(email => email.id))
  const messageIds = new Set(emails.flatMap(email => email.messageId ?? []))
  return all.filter(
    email =>
      ids.has(email.id) ||
      (email.messageId ?? []).some(id => messageIds.has(id))
  )
}

/**
 * The folders whose emails are deleted forever (Trash, Spam and Drafts,
 * the Trash and Drafts of the team mailboxes, and their subfolders): the
 * sides a conversation is shown from
 */
export interface FolderSides {
  /** The folder deleting forever that each folder is in, by folder id */
  sideOf: ReadonlyMap<string, string>
  /** The Drafts: their emails stay in the conversations shown elsewhere */
  keptElsewhere: ReadonlySet<string>
}

export function getFolderSides(
  mailboxes: readonly MailboxSummary[]
): FolderSides {
  const byId = new Map(mailboxes.map(mailbox => [mailbox.id, mailbox]))
  const sideOf = new Map<string, string>()
  for (const mailbox of mailboxes) {
    let current: MailboxSummary | undefined = mailbox
    while (current !== undefined && !deletesForever(current)) {
      current =
        current.parentId === null ? undefined : byId.get(current.parentId)
    }
    if (current !== undefined) sideOf.set(mailbox.id, current.id)
  }
  return {
    sideOf,
    keptElsewhere: new Set(
      mailboxes.filter(mailbox => isDraftsMailbox(mailbox)).map(({ id }) => id)
    )
  }
}

/** The folder deleting forever an email is in; null for the others */
export function sideOfEmail(
  email: Pick<ThreadMember, 'mailboxIds'> | undefined,
  sides: FolderSides
): string | null {
  for (const id of Object.keys(email?.mailboxIds ?? {})) {
    const side = sides.sideOf.get(id)
    if (side !== undefined) return side
  }
  return null
}

/**
 * A thread can hold emails the user deleted (in Trash), others in Spam,
 * drafts and the rest. The conversation shows one side: shown from a folder
 * deleting forever, only its emails, so that deleting it forever destroys
 * none of the others; shown elsewhere (`side` null), none of the emails of
 * Trash and Spam, so that archiving it does not take them out. Its drafts
 * stay there, to be edited.
 */
export function onSide<T extends Pick<ThreadMember, 'mailboxIds'>>(
  emails: readonly T[],
  side: string | null,
  sides: FolderSides
): T[] {
  return emails.filter(email => {
    const own = sideOfEmail(email, sides)
    return (
      own === side ||
      (side === null && own !== null && sides.keptElsewhere.has(own))
    )
  })
}

/**
 * Out of a folder (a search result, a link), the emails of a conversation a
 * move takes: not the emails the user sent, in Sent, nor the drafts, which
 * stay where users look for them. `keptEmailId` (the email opened) moves
 * whatever it is.
 */
export function withoutSentAndDrafts<
  T extends Pick<ThreadMember, 'id' | 'mailboxIds'>
>(
  emails: readonly T[],
  keptEmailId: string,
  mailboxes: readonly MailboxSummary[]
): T[] {
  const staying = new Set(
    mailboxes
      .filter(
        mailbox => hasMailboxRole(mailbox, 'sent') || isDraftsMailbox(mailbox)
      )
      .map(({ id }) => id)
  )
  return emails.filter(
    email =>
      email.id === keptEmailId ||
      !Object.keys(email.mailboxIds).some(id => staying.has(id))
  )
}

/** Where the row of a conversation stands */
export interface ThreadContext {
  /** The address of the owner of the mailbox shown, said `meLabel` */
  ownAddress: string
  /**
   * "Me" in the user's own mailbox; the name of the owner in a mailbox
   * delegated to them, null for the name the email gives the address
   */
  meLabel: string | null
  /** The Sent mailbox, whose copies of emails sent to oneself are not counted */
  sentId: string | null
  /** The folders of the team mailboxes, whose copies of a mail are hidden */
  teamMailboxIds: ReadonlySet<string>
  /** The folders deleting forever, whose emails stay apart (`onSide`) */
  sides: FolderSides
  /** The email the row stands for: counted, whatever it is */
  rowEmailId: string
}

/**
 * The summary of a conversation from its emails (`members`, the oldest
 * first): its participants, as most webmails write them ("Alice, Bob, me"),
 * its state, the state of any of its emails, and the number of messages the
 * conversation shows (not the copy in Sent of an email sent to oneself, one
 * copy of a mail delivered several times).
 * The copies of a team mailbox, and the emails of another side than the
 * row (`onSide`), are left out.
 */
export function summarizeThread(
  threadMembers: readonly ThreadMember[],
  {
    ownAddress,
    meLabel,
    sentId,
    teamMailboxIds,
    sides,
    rowEmailId
  }: ThreadContext
): ThreadSummary {
  const sideMembers = withoutTeamCopies(
    threadMembers,
    rowEmailId,
    teamMailboxIds
  )
  const members = onSide(
    sideMembers,
    sideOfEmail(
      sideMembers.find(member => member.id === rowEmailId),
      sides
    ),
    sides
  )
  const participants: string[] = []
  for (const member of members) {
    for (const address of member.from ?? []) {
      const name =
        meLabel !== null && isOwnAddress(address, ownAddress)
          ? meLabel
          : formatAddressName(address)
      if (!participants.includes(name)) participants.push(name)
    }
  }
  return {
    members,
    count: oneCopyPerMessage(
      members.filter(
        member =>
          member.id === rowEmailId || !isOwnSentCopy(member, sentId, ownAddress)
      ),
      new Set([rowEmailId])
    ).length,
    participants,
    isUnread: members.some(member => !hasKeyword(member, SEEN)),
    isStarred: members.some(member => hasKeyword(member, FLAGGED)),
    hasAttachment: members.some(member => member.hasAttachment)
  }
}
