import type { SearchRequest } from './queries'

/**
 * The request of a view gathering emails from every folder (Starred, a
 * label, Action required), whatever the "Thread" preference: out of the
 * folders `trashAndSpamIds` names, the Trash and the Spam as the default
 * search does (Starred, Action required), or none for a view that keeps
 * them (a label, as tmail-flutter). With `collapseThreads`, one row per
 * thread with at least one email matching, its most recent matching email
 * standing for it, as a search does: out of the Trash and the Spam, the
 * row never stands for a deleted or a spam email (`onSide`), and its
 * actions never reach one. James refuses `someInThreadHaveKeyword`: the
 * filter stays on each email, `collapseThreads` gathering them.
 * Conversations off, one row per email.
 */
export function virtualViewRequest(
  request: SearchRequest,
  collapseThreads: boolean,
  trashAndSpamIds: readonly string[]
): SearchRequest {
  const filter =
    trashAndSpamIds.length === 0
      ? request.filter
      : {
          operator: 'AND' as const,
          conditions: [
            request.filter,
            { inMailboxOtherThan: [...trashAndSpamIds] }
          ]
        }
  return collapseThreads
    ? { ...request, filter, collapseThreads: true }
    : { ...request, filter }
}
