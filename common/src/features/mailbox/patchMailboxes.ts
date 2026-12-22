import {
  MAILBOX_PROPERTIES,
  normalizeMailbox,
  type MailboxListData,
  type MailboxSummary,
  type RawMailbox
} from './queries'

/**
 * What the server told of a mailbox: every property the app reads, or only
 * the ones that changed
 */
export type MailboxPatch = Pick<MailboxSummary, 'id'> & Partial<MailboxSummary>

/** A mailbox as `Mailbox/get` may send it, with all its properties or some */
export type PartialRawMailbox = Pick<RawMailbox, 'id'> & Partial<RawMailbox>

/** What changed among the mailboxes since the state of the cache */
export interface MailboxChanges {
  /** Created and updated mailboxes */
  changed: readonly MailboxPatch[]
  /** Destroyed mailboxes, and changed ones the server no longer finds */
  destroyed: readonly string[]
  oldState: string
  newState: string
}

function pickProperties<T, K extends keyof T>(
  object: T,
  properties: readonly K[]
): Partial<Pick<T, K>> {
  const picked: Partial<Pick<T, K>> = {}
  for (const property of properties) picked[property] = object[property]
  return picked
}

/**
 * The patch of a mailbox the server sent, `properties` being the ones it was
 * asked for (null: all of them). James leaves out the properties without a
 * value: one asked for and missing has none, and is in the patch as such;
 * one not asked for did not change, and is not in the patch.
 */
export function toMailboxPatch(
  mailbox: PartialRawMailbox,
  properties: readonly string[] | null
): MailboxPatch {
  const asked =
    properties === null
      ? MAILBOX_PROPERTIES
      : MAILBOX_PROPERTIES.filter(property => properties.includes(property))
  return { ...pickProperties(normalizeMailbox(mailbox), asked), id: mailbox.id }
}

function isWholeMailbox(patch: MailboxPatch): patch is MailboxSummary {
  return MAILBOX_PROPERTIES.every(property => property in patch)
}

/**
 * Whether `changes` bring the cached mailboxes to their new state. Not when
 * the cache left the state they start from (another synchronization was
 * faster): they may be older than the cache, and a later change of the
 * counters alone would not correct the rest. Nor when they tell only some
 * properties of a mailbox that is not cached, not enough to show it.
 */
export function canPatchMailboxes(
  data: MailboxListData,
  { changed, oldState, newState }: MailboxChanges
): boolean {
  // Another synchronization already applied the same changes
  if (data.state === newState) return true
  if (data.state !== oldState) return false
  const known = new Set(data.list.map(mailbox => mailbox.id))
  return changed.every(patch => known.has(patch.id) || isWholeMailbox(patch))
}

/**
 * Applies `changes` to the cached mailboxes: updates the properties that
 * changed, adds the created mailboxes, removes the destroyed ones. The data
 * stays as it is when its state is no longer the one the changes start from.
 * `canPatchMailboxes` tells first whether the changes are enough.
 */
export function patchMailboxes(
  data: MailboxListData,
  { changed, destroyed, oldState, newState }: MailboxChanges
): MailboxListData {
  if (data.state !== oldState) return data
  const destroyedIds = new Set(destroyed)
  const changedById = new Map(changed.map(patch => [patch.id, patch]))
  const list = data.list
    .filter(mailbox => !destroyedIds.has(mailbox.id))
    .map(mailbox => {
      const patch = changedById.get(mailbox.id)
      return patch === undefined ? mailbox : { ...mailbox, ...patch }
    })
  const known = new Set(list.map(mailbox => mailbox.id))
  for (const patch of changed) {
    if (
      !known.has(patch.id) &&
      !destroyedIds.has(patch.id) &&
      isWholeMailbox(patch)
    ) {
      list.push(patch)
    }
  }
  return { state: newState, list }
}
