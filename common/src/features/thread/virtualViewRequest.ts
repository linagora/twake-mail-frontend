import type { SearchRequest } from './queries'

/**
 * The request of a view gathering emails from every folder (Starred, a
 * label, Action required), grouped by conversation when `collapseThreads`:
 * one row per thread with at least one email matching, its most recent
 * matching email standing for it, as a search does. The Trash and the Spam
 * are left out, as the default search does, so that the row stands for the
 * emails out of them (`onSide`) and its actions never reach a deleted or a
 * spam email. James refuses `someInThreadHaveKeyword`: the filter stays on
 * each email, `collapseThreads` gathering them.
 *
 * Conversations off, the request is the view's own, one row per email.
 */
export function virtualViewRequest(
  request: SearchRequest,
  collapseThreads: boolean,
  trashAndSpamIds: readonly string[]
): SearchRequest {
  if (!collapseThreads) return request
  return {
    ...request,
    filter:
      trashAndSpamIds.length === 0
        ? request.filter
        : {
            operator: 'AND',
            conditions: [
              request.filter,
              { inMailboxOtherThan: [...trashAndSpamIds] }
            ]
          },
    collapseThreads: true
  }
}
