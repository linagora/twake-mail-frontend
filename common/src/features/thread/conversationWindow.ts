import { hasKeyword, SEEN } from '@common/features/email/keywords'

import type { EmailListItemData } from './queries'

/**
 * Messages a conversation shows when it opens (its last ones), and shows
 * more of at a time: about a screen of collapsed messages. However long the
 * conversation (an outside sender can fill one with replies, #1446), the
 * others wait behind "N more messages", as tmail-flutter loads a long
 * conversation in segments.
 */
export const CONVERSATION_PAGE_SIZE = 20

/**
 * Unread messages expanded (hence loaded and read) when it opens, the first
 * ones: each expanded message loads, cleans and lays out its body
 */
export const MAX_EXPANDED_UNREAD = 5

type WindowEmail = Pick<EmailListItemData, 'id' | 'keywords'>

/**
 * Shown expanded when the conversation opens: its first unread messages
 * (`MAX_EXPANDED_UNREAD` at most), the last one and the one opened
 */
export function initiallyExpanded(
  emails: readonly WindowEmail[],
  openedId: string
): Set<string> {
  const expanded = new Set(
    emails
      .filter(email => !hasKeyword(email, SEEN))
      .slice(0, MAX_EXPANDED_UNREAD)
      .map(email => email.id)
  )
  const last = emails[emails.length - 1]
  if (last) expanded.add(last.id)
  expanded.add(openedId)
  return expanded
}

/**
 * Shown when the conversation opens: its first message, its last
 * `CONVERSATION_PAGE_SIZE` ones, and `pinnedIds` (the expanded messages,
 * the one it opens on)
 */
export function initiallyShown(
  emails: readonly WindowEmail[],
  pinnedIds: Iterable<string>
): Set<string> {
  return new Set([
    ...emails.slice(0, 1).map(email => email.id),
    ...emails.slice(-CONVERSATION_PAGE_SIZE).map(email => email.id),
    ...pinnedIds
  ])
}

export type ConversationSlot<T extends WindowEmail> =
  | { kind: 'message'; email: T }
  /** Messages in a row not shown, in their order; keyed by the first one */
  | { kind: 'gap'; key: string; ids: string[] }

/** The messages of a conversation shown, those in between in gaps */
export function conversationSlots<T extends WindowEmail>(
  emails: readonly T[],
  isShown: (id: string) => boolean
): ConversationSlot<T>[] {
  // Built in place: linear in the length of the conversation
  const slots: ConversationSlot<T>[] = []
  for (const email of emails) {
    const last = slots[slots.length - 1]
    if (isShown(email.id)) {
      slots.push({ kind: 'message', email })
    } else if (last?.kind === 'gap') {
      last.ids.push(email.id)
    } else {
      slots.push({ kind: 'gap', key: email.id, ids: [email.id] })
    }
  }
  return slots
}

/**
 * The messages of a gap shown next: its last `CONVERSATION_PAGE_SIZE`, the
 * closest to the messages below it, read last
 */
export function revealedOfGap(ids: readonly string[]): string[] {
  return ids.slice(-CONVERSATION_PAGE_SIZE)
}
