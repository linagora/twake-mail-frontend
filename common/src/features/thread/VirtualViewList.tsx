import { useMemo, type ReactElement } from 'react'

import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { findTrashAndSpamIds } from '@common/features/mailbox/mailboxTree'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useThreadPreference } from '@common/features/settings/threadPreference'

import { EmailList, type EmailListSearch } from './EmailList'
import { EmailListSkeleton } from './EmailListSkeleton'
import type { SearchRequest } from './queries'
import { virtualViewRequest } from './virtualViewRequest'

/**
 * `virtualViewRequest` for the "Thread" preference and the folders of the
 * account: null while the folders load, so that the first query is the
 * right one. Folders that fail to load leave the Trash and the Spam in, as
 * a view that keeps them.
 */
function useVirtualViewRequest(
  request: SearchRequest,
  keepsTrashAndSpam: boolean
): SearchRequest | null {
  const { isEnabled: collapseThreads } = useThreadPreference()
  const mailboxes = useMailboxes()
  // A stable key: the folders are read again on every change of a counter
  const trashAndSpamKey = keepsTrashAndSpam
    ? ''
    : findTrashAndSpamIds(mailboxes.data ?? [])
        .sort()
        .join('\n')
  const isWaiting = !keepsTrashAndSpam && mailboxes.isPending
  return useMemo(
    () =>
      isWaiting
        ? null
        : virtualViewRequest(
            request,
            collapseThreads,
            trashAndSpamKey === '' ? [] : trashAndSpamKey.split('\n')
          ),
    [request, collapseThreads, trashAndSpamKey, isWaiting]
  )
}

export interface VirtualViewListProps {
  /** The view, its request one row per email (`virtualViewRequest`) */
  search: EmailListSearch
  /**
   * Lists the emails of the Trash and the Spam too, their folder named in
   * the rows: a label, as tmail-flutter. False by default (Starred, Action
   * required), as the default search
   */
  keepsTrashAndSpam?: boolean
}

/**
 * The list of a view gathering emails from every folder (Starred, a label,
 * Action required): one row per conversation when conversations are on, as
 * the search results; out of the Trash and the Spam whatever the
 * preference, unless it keeps them. The skeleton while the folders it
 * leaves out load
 */
export function VirtualViewList({
  search,
  keepsTrashAndSpam = false
}: VirtualViewListProps): ReactElement {
  const isDesktopSize = useScreenSize() === 'desktop'
  const request = useVirtualViewRequest(search.request, keepsTrashAndSpam)
  const grouped = useMemo(
    () => (request === null ? null : { ...search, request }),
    [search, request]
  )
  return grouped === null ? (
    <EmailListSkeleton
      isCompact={!isDesktopSize}
      isSearch
      className="u-flex-auto"
    />
  ) : (
    <EmailList search={grouped} />
  )
}
