import type { SearchFilter } from '@common/features/search/searchFilter'

/**
 * What the card offers beside the answer; each has a button label and a
 * prompt in the translations (`assistant.quickActions.<id>`)
 */
export type QuickActionId =
  'markRead' | 'sortFuture' | 'todo' | 'label' | 'move'

const MAX_QUICK_ACTIONS = 3

/** Those the search asks for come first, the general ones fill the rest */
const GENERAL_ACTIONS: readonly QuickActionId[] = ['todo', 'label', 'move']

/**
 * The quick actions that fit a search, at most three: mark as read for
 * unread emails, sort the future emails of a single sender, then the
 * to-do, the label and the move to complete.
 *
 * Used by: SearchAssistantCard
 */
export function quickActionsFor(filter: SearchFilter): QuickActionId[] {
  const specific: QuickActionId[] = []
  if (filter.unread) specific.push('markRead')
  if (filter.from.length === 1) specific.push('sortFuture')
  return [...specific, ...GENERAL_ACTIONS].slice(0, MAX_QUICK_ACTIONS)
}
