import { Plus, Template } from '@linagora/twake-icons'
import {
  Box,
  Button,
  CircularProgress,
  Typography,
  type VirtualizedTableColumn,
  type VirtualizedTableRow
} from '@linagora/twake-mui'
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement
} from 'react'
import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
  type UseInfiniteQueryResult
} from '@tanstack/react-query'
import { createPortal } from 'react-dom'
import {
  NavigationType,
  useLocation,
  useMatch,
  useNavigationType
} from 'react-router'

import { EmptyListView } from '@/ds/EmptyListView/EmptyListView'
import { ErrorScreen } from '@/ds/ErrorScreen/ErrorScreen'
import { ListPane } from '@/ds/ListPane/ListPane'
import { SENDER_WIDTH } from '@/ds/RowSender/RowSender'
import { COMPACT_AVATAR_SIZE } from '@/ds/SelectableAvatar/SelectableAvatar'
import { ThinProgressBar } from '@/ds/ThinProgressBar/ThinProgressBar'
import { useFloatingActionInset } from '@/ds/FloatingActionButton/FloatingActionButton'
import { IconAction } from '@/ds/IconAction/IconAction'
import { ToolbarButton } from '@/ds/ToolbarButton/ToolbarButton'
import { useIsHandheld, useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import {
  VirtualizedListTable,
  type ListTableScroll,
  type RowAttributes
} from '@/ds/VirtualizedListTable/VirtualizedListTable'
import { FLAGGED, hasKeyword, SEEN } from '@common/features/email/keywords'
import { useDocumentTitle } from '@common/app/DocumentTitleProvider'
import { ViewErrorScreen } from '@common/components/ViewErrorScreen'
import { useComposer } from '@common/features/composer/ComposerProvider'
import { listTemplatesMailboxIds } from '@common/features/composer/templatesFolder'
import type { TargetEmail } from '@common/features/emailActions/planEmailChanges'
import { useEmailActions } from '@common/features/emailActions/useEmailActions'
import {
  findMailboxIdByRole,
  hasMailboxRole,
  isTeamDrafts,
  isTeamTemplates,
  isTemplatesMailbox,
  mailboxDisplayName
} from '@common/features/mailbox/mailboxTree'
import { useAiNeedsActionEnabled } from '@common/features/ai/aiNeedsAction'
import { useLabels, useLabelsAvailable } from '@common/features/labels/queries'
import { mailboxKeys } from '@common/features/mailbox/queries'
import { PAST_SEARCH_GC_TIME } from '@common/features/search/queries'
import { useListQuickActions } from '@common/features/settings/listQuickActions'
import { useShowsSenderPriority } from '@common/features/settings/serverSettings'
import { useSpaceScrollRef } from '@common/features/teamMailboxEmbed/SpaceScrollContext'
import { useTeamMailboxEmbed } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import { useMailboxName } from '@common/features/mailbox/useMailboxName'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useOnlineStatus } from '@common/features/network/useOnlineStatus'
import { useThreadPreference } from '@common/features/settings/threadPreference'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { OPENED_FROM_LIST } from './conversationTarget'
import {
  EmailCell,
  emailPath as mailboxEmailPath,
  isEmailRow,
  type EmailColumnId,
  type EmailRowData,
  type TemplateRowActions
} from './EmailCell'
import {
  emailListSourceQueryOptions,
  mailboxFilterScope,
  mailboxListSource,
  type EmailListSource
} from './emailListSource'
import {
  listedTotal,
  type EmailListData,
  type EmailListItemData,
  type SearchRequest,
  type ThreadMember
} from './queries'
import {
  getFolderSides,
  getTeamMailboxIds,
  summarizeThread,
  type ThreadSummary
} from './threadSummary'
import { useEmailListActions } from './useEmailListActions'
import { useEmailListShortcuts } from './useEmailListShortcuts'
import { useMeLabel } from './useMeLabel'
import {
  EmailListDefaultToolbar,
  type ListToolbarFilter
} from './EmailListDefaultToolbar'
import {
  availableListFilters,
  withListFilter,
  type ListFilter
} from './listFilter'
import {
  useListFilter,
  useReportSelecting,
  useSelectionBarSlot
} from './ListFilterProvider'
import { useEmailListScrollMemory } from './EmailSelectionMemoryProvider'
import { EmailSelectionContext, useEmailSelection } from './useEmailSelection'
import { EmailListSkeleton } from './EmailListSkeleton'
import { useNewEmailCount } from './useNewEmailCount'
import {
  getLeadWidth,
  getTrailingWidth,
  MAILBOX_TAG_ROOM,
  getCompactRowLayout,
  ROW_LAYOUT,
  useRowPointer
} from './emailListGeometry'
import { lastRowInView, type RenderedRow } from './lastRowInView'

/** Folders whose list shows the recipients rather than the sender */
const RECIPIENT_ROLES: readonly string[] = [
  'sent',
  'drafts',
  'outbox',
  'templates'
]

/** Rows left below the visible ones when the next page is requested */
const PRELOAD_ROWS = 10

/** Rows rendered beyond the viewport, in pixels: for scrolling and focus */
const OVERSCAN_PX = 400

/**
 * Every email of the pages, once (positions shift when mail arrives), with
 * its search snippet when the list holds search results, and the summary
 * of its conversation when the list shows one row per conversation
 */
function flattenPages(
  data: EmailListData | undefined,
  summarize: (
    members: readonly ThreadMember[],
    rowEmailId: string
  ) => ThreadSummary
): EmailRowData[] {
  const seen = new Set<string>()
  return (data?.pages ?? []).flatMap(page =>
    page.emails.flatMap((email): EmailRowData[] => {
      if (seen.has(email.id)) return []
      seen.add(email.id)
      const members = page.threads?.[email.threadId]
      return [
        {
          ...email,
          snippet: page.snippets?.[email.id] ?? null,
          thread: members === undefined ? null : summarize(members, email.id),
          isUnavailable: page.unavailable?.includes(email.id) ?? false
        }
      ]
    })
  )
}

function computeRowKey(_index: number, row: VirtualizedTableRow): string {
  return String(row.id)
}

function getRowProps(row: VirtualizedTableRow): RowAttributes {
  if (!isEmailRow(row)) return {}
  const attributes: RowAttributes = {
    'data-testid': 'email-list-item',
    'data-email-id': row.id,
    'data-thread-id': row.threadId
  }
  if (row.thread?.isUnread ?? !hasKeyword(row, SEEN)) {
    attributes['data-unread'] = 'true'
  }
  return attributes
}

/** Router state of the list: the email to focus, when coming back from it */
export interface EmailListLocationState {
  focusEmailId: string
}

function readFocusEmailId(state: unknown): string | null {
  return typeof state === 'object' &&
    state !== null &&
    'focusEmailId' in state &&
    typeof state.focusEmailId === 'string'
    ? state.focusEmailId
    : null
}

/** A list of search results rather than of the emails of a mailbox */
export interface EmailListSearch {
  request: SearchRequest
  /** Path of a result, opened beside or instead of the list */
  emailPath: (emailId: string) => string
  /** Its results open on the message that matched, not the first unread */
  opensAtMatch?: boolean
  /** The result open beside the list, if any */
  openEmailId: string | null
  /** Shown when nothing matches */
  empty: ReactElement
  /** At the end of the list toolbar: the order of the results */
  toolbarEnd?: ReactElement
  /**
   * Title of the page and name of the table, "Search results" by default
   * (a virtual folder such as Starred has its own)
   */
  title?: string
  /**
   * The list can be filtered by the toolbar (Starred, a label; not the
   * results of a search, which have their own filters): the name of the
   * list, the filter lasting while it is shown
   */
  filterScope?: string
  /** The list is the Starred view: no "starred" filter */
  isStarredView?: boolean
  /** The list is the Action required view: it is unread-only, no "unread" filter */
  isActionRequiredView?: boolean
  /**
   * The results of a query the user typed: the next query keeps them on
   * screen while its own load (the table is updated, not rebuilt), and they
   * leave the cache soon after they are no longer shown
   */
  isTransient?: boolean
}

export type EmailListProps = { mailboxId: string } | { search: EmailListSearch }

interface ListQuery {
  query: UseInfiniteQueryResult<EmailListData>
  /**
   * What the list shows (account, folder or search, filter, conversations):
   * its query key, which tells the selection of one list from another's
   */
  listKey: string
}

function useListQuery(props: EmailListProps, filter: ListFilter): ListQuery {
  const client = useJmapClient()
  const { accountId } = useJmapSession()
  const { isEnabled: collapseThreads } = useThreadPreference()
  const source: EmailListSource =
    'search' in props
      ? {
          kind: 'search',
          request: withListFilter(props.search.request, filter)
        }
      : mailboxListSource(props.mailboxId, filter, collapseThreads)
  const options = emailListSourceQueryOptions(client, accountId, source)
  const isTransient = 'search' in props && props.search.isTransient === true
  return {
    query: useInfiniteQuery(
      isTransient
        ? {
            ...options,
            placeholderData: keepPreviousData,
            gcTime: PAST_SEARCH_GC_TIME
          }
        : options
    ),
    listKey: JSON.stringify(options.queryKey)
  }
}

/**
 * The emails of a mailbox, most recent first, or the results of a search,
 * in a virtualized table that loads the next page when its end comes into
 * view. Each row is a link to the email; emails arriving by push are
 * announced to screen readers. Search results also show the mailboxes of
 * each email and highlight the matches.
 */
export function EmailList(props: EmailListProps): ReactElement {
  const { t } = useI18n()
  const search = 'search' in props ? props.search : null
  const mailboxId = 'mailboxId' in props ? props.mailboxId : null
  const mailboxes = useMailboxes()
  const mailbox =
    mailboxes.data?.find(candidate => candidate.id === mailboxId) ?? null
  // The personal Templates folder lists templates, not emails: no filter,
  // no correspondents, a click edits the template
  const isTemplatesFolder =
    search === null && mailbox !== null && isTemplatesMailbox(mailbox)
  const filterScope =
    search === null
      ? isTemplatesFolder
        ? null
        : mailboxFilterScope(mailboxId ?? '')
      : (search.filterScope ?? null)
  const listFilter = useListFilter(filterScope)
  // Nothing to filter in an empty Trash or Spam: the filters are gone
  const isEmptyTrashOrSpam =
    mailbox !== null &&
    (mailbox.role === 'trash' || mailbox.role === 'junk') &&
    mailbox.totalEmails <= 0
  // Only a desktop has the filter button: one set there would hide emails
  // with nothing to clear it once the window narrows, so it waits
  const screenSize = useScreenSize()
  // The rows follow a breakpoint once the frame has painted: switching
  // between the wide and compact columns remounts every cell, an
  // interruptible render rather than a blocking one (issue #1091)
  const listScreenSize = useDeferredValue(screenSize)
  const isDesktopSize = screenSize === 'desktop'
  const filter: ListFilter =
    isEmptyTrashOrSpam || !isDesktopSize ? 'all' : listFilter.filter
  const { query, listKey } = useListQuery(props, filter)
  const role = mailbox?.role ?? null
  const getMailboxName = useMailboxName()
  useDocumentTitle(
    search === null
      ? mailbox === null
        ? null
        : getMailboxName(mailbox)
      : (search.title ?? t('search.title'))
  )
  // The heading of the view: the name of the folder, or of a virtual one
  // (Starred, a label). The results of a search have their own.
  const heading =
    search === null
      ? mailbox === null
        ? null
        : getMailboxName(mailbox)
      : (search.title ?? null)
  const isTemplates = mailbox !== null && isTemplatesMailbox(mailbox)
  // The folders of a team mailbox (Sent, Drafts…) are known by their name
  const showRecipients =
    isTemplates ||
    (mailbox !== null &&
      (isTeamDrafts(mailbox) ||
        isTeamTemplates(mailbox) ||
        RECIPIENT_ROLES.some(name => hasMailboxRole(mailbox, name)))) ||
    (role !== null && RECIPIENT_ROLES.includes(role))
  // A result of a search opens on the message that matched; the rows of a
  // folder, a label or Starred on the first unread one
  const openState = search?.opensAtMatch === true ? undefined : OPENED_FROM_LIST
  const getEmailPath = useCallback(
    (emailId: string): string =>
      search === null
        ? mailboxEmailPath(mailboxId ?? '', emailId)
        : search.emailPath(emailId),
    [search, mailboxId]
  )
  // Search results come from any mailbox: each row says which, a team
  // mailbox folder with its team mailbox
  const getMailboxNames = useCallback(
    (email: EmailListItemData): string | null => {
      if (search === null) return null
      const all = mailboxes.data ?? []
      const names = all
        .filter(candidate => candidate.id in email.mailboxIds)
        .map(mailbox => mailboxDisplayName(all, mailbox, getMailboxName))
      return names.length === 0 ? null : names.join(', ')
    },
    [search, mailboxes.data, getMailboxName]
  )
  const { mailAddress, accountId } = useJmapSession()
  const meLabel = useMeLabel()
  const sentId = findMailboxIdByRole(mailboxes.data ?? [], 'sent')
  const teamMailboxIds = useMemo(
    () => getTeamMailboxIds(mailboxes.data ?? []),
    [mailboxes.data]
  )
  const sides = useMemo(
    () => getFolderSides(mailboxes.data ?? []),
    [mailboxes.data]
  )
  // Until the folders tell the sides apart (loading, or failed), a
  // conversation row stands for its email alone: shown, counted and acted on
  const hasSides = mailboxes.data !== undefined
  const emails = useMemo(
    () =>
      flattenPages(query.data, (members, rowEmailId) =>
        summarizeThread(
          hasSides
            ? members
            : members.filter(member => member.id === rowEmailId),
          {
            ownAddress: mailAddress,
            meLabel,
            sentId,
            teamMailboxIds,
            sides,
            rowEmailId
          }
        )
      ),
    [query.data, hasSides, mailAddress, meLabel, sentId, teamMailboxIds, sides]
  )
  const isOnline = useOnlineStatus()
  // The actions on a conversation act on all its emails of its side
  const emailsById = useMemo(
    () => new Map(emails.map(row => [row.id, row])),
    [emails]
  )
  const expandTargets = useCallback(
    (rows: readonly EmailListItemData[]): TargetEmail[] =>
      rows.flatMap(row => emailsById.get(row.id)?.thread?.members ?? [row]),
    [emailsById]
  )
  const total = listedTotal(query.data?.pages ?? [])
  const location = useLocation()
  const focusEmailId = readFocusEmailId(location.state)
  // Back from an email that left the list (deleted, moved), the focus goes
  // to the list: its first row
  const focusedIndex =
    focusEmailId === null
      ? null
      : Math.max(
          0,
          emails.findIndex(email => email.id === focusEmailId)
        )
  // Back from an email (its back button, or the browser's), the list shows
  // where it was; opened again from the sidebar, its most recent emails.
  // Read once, then forgotten: back from another list shows the top too
  const scrollMemory = useEmailListScrollMemory()
  const navigationType = useNavigationType()
  const [kept] = useState(() =>
    focusEmailId !== null || navigationType === NavigationType.Pop
      ? { listKey, scroll: scrollMemory?.read(listKey) ?? null }
      : null
  )
  const savedScroll = kept?.listKey === listKey ? kept.scroll : null
  useEffect(() => {
    scrollMemory?.clear()
  }, [scrollMemory])
  const handleLeave = useCallback(
    (scroll: ListTableScroll): void => {
      scrollMemory?.write(listKey, scroll)
    },
    [scrollMemory, listKey]
  )
  // Beside the list on large tablets: its row is highlighted like the
  // selected ones
  const openMailboxEmailId =
    useMatch('/mailbox/:mailboxId/email/:emailId')?.params.emailId ?? null
  const openEmailId = search === null ? openMailboxEmailId : search.openEmailId
  // The results of the previous search, shown while the next ones load
  const isShowingPrevious = query.isPlaceholderData
  const newEmailCount = useNewEmailCount(
    emails,
    query.isSuccess && !isShowingPrevious,
    listKey
  )
  const selection = useEmailSelection(emails, listKey)
  // A selected row is highlighted on a desktop and in the hand (Teammail
  // 1.1); on a tablet with a mouse, as tmail-flutter, it keeps its
  // background (its avatar is ticked) and only the open email is
  const isHandheld = useIsHandheld()
  const isSelectionHighlighted = isDesktopSize || isHandheld
  const isHighlightedRow = useCallback(
    (row: VirtualizedTableRow): boolean =>
      row.id === openEmailId ||
      (isSelectionHighlighted && selection.isSelected(String(row.id))),
    [openEmailId, selection, isSelectionHighlighted]
  )
  const { scrollerRef, focusList, scrollToTop, keepFocusAfterRow } =
    useEmailListShortcuts(
      emails,
      mailboxId,
      openEmailId,
      selection,
      expandTargets
    )
  const spaceScrollRef = useSpaceScrollRef()
  const handleScroller = useCallback(
    (node: HTMLElement | Window | null): void => {
      scrollerRef(node)
      spaceScrollRef(node)
    },
    [scrollerRef, spaceScrollRef]
  )
  // The open folder asked for again (its link in the sidebar): its most
  // recent emails, as when it opens. Back from an email (`focusEmailId`)
  // keeps the place
  const previousLocation = useRef(location)
  useEffect(() => {
    const previous = previousLocation.current
    previousLocation.current = location
    if (
      previous.key !== location.key &&
      previous.pathname === location.pathname &&
      previous.search === location.search &&
      focusEmailId === null
    ) {
      scrollToTop()
    }
  }, [location, focusEmailId, scrollToTop])
  // Another search keeps the table: its results start from the top
  const previousListKey = useRef(listKey)
  useEffect(() => {
    if (previousListKey.current === listKey) return
    previousListKey.current = listKey
    scrollToTop()
  }, [listKey, scrollToTop])
  const listActions = useEmailListActions({
    emails,
    selection,
    mailbox: search === null ? mailbox : null,
    mailboxId,
    filter,
    total,
    expandTargets,
    onFocusList: focusList,
    keepFocusAfterRow
  })
  const { run: runEmailAction } = useEmailActions()
  const [lastVisibleIndex, setLastVisibleIndex] = useState(0)
  const { hasNextPage, isFetching, isFetchingNextPage, fetchNextPage } = query

  // The table reports the end of the list again while a page loads, and
  // may call a stale handler: never cancel the fetch in flight, and read
  // whether a page is left at the time of the call. After the last page, a
  // call would not fetch but still mark the list fresh, and hold back the
  // refetch of a stale list shown again
  const hasNextPageRef = useRef(hasNextPage)
  useEffect(() => {
    hasNextPageRef.current = hasNextPage
  }, [hasNextPage])
  const handleEndReached = useCallback((): void => {
    if (!hasNextPageRef.current) return
    void fetchNextPage({ cancelRefetch: false })
  }, [fetchNextPage])

  // Not the rendered range (rangeChanged): it includes the overscan, which
  // would ask for the next page on the first render, before any scroll
  const handleItemsRendered = useCallback(
    (rows: readonly RenderedRow[]): void => {
      const lastInView = lastRowInView(rows, OVERSCAN_PX)
      if (lastInView !== null) setLastVisibleIndex(lastInView)
    },
    []
  )

  // endReached is not reported again when the page just appended still
  // ends in view: check after each page, and fetch a few rows ahead. Not
  // during a refetch (push cuts the list to its first page when it cannot
  // compute the changes): the call would not fetch, and the refetch may
  // leave as many rows; check again once it is done. A next page that
  // failed waits for Retry, instead of being fetched again and again
  const { isFetchNextPageError } = query
  useEffect(() => {
    if (
      hasNextPage &&
      !isFetching &&
      !isFetchNextPageError &&
      lastVisibleIndex >= emails.length - 1 - PRELOAD_ROWS
    ) {
      void fetchNextPage({ cancelRefetch: false })
    }
  }, [
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    fetchNextPage,
    lastVisibleIndex,
    emails.length
  ])

  // A conversation is starred, or unread, when one of its emails is: the
  // toggles apply to all of them
  const handleToggleStar = useCallback(
    (row: EmailRowData): void => {
      const isStarred = row.thread?.isStarred ?? hasKeyword(row, FLAGGED)
      void runEmailAction({
        action: isStarred ? 'unstar' : 'star',
        emails: expandTargets([row]),
        mailboxId,
        silent: true
      })
    },
    [runEmailAction, expandTargets, mailboxId]
  )

  const handleToggleSeen = useCallback(
    (row: EmailRowData): void => {
      const isUnread = row.thread?.isUnread ?? !hasKeyword(row, SEEN)
      void runEmailAction({
        action: isUnread ? 'markAsRead' : 'markAsUnread',
        emails: expandTargets([row]),
        mailboxId,
        silent: true
      })
    },
    [runEmailAction, expandTargets, mailboxId]
  )

  // Stable, like the cell below: the rows of the table are memoized and
  // only render again when their email changes
  const { canHover, isTouch } = useRowPointer()
  const isSearch = search !== null
  const emailColumns = useMemo<
    (VirtualizedTableColumn & { id: EmailColumnId })[]
  >(
    () => [
      {
        id: 'lead',
        label: `${t('thread.columns.select')}, ${t('thread.columns.status')}`,
        width: getLeadWidth(isTouch),
        sortable: false,
        disablePadding: true
      },
      {
        id: 'sender',
        label: t(showRecipients ? 'email.to' : 'thread.columns.sender'),
        width: SENDER_WIDTH,
        sortable: false,
        disablePadding: true
      },
      {
        id: 'subject',
        label: t('thread.columns.subject'),
        sortable: false,
        disablePadding: true
      },
      {
        // The attachment and the date, which the actions replace on hover;
        // beside them without hover
        id: 'trailing',
        label: `${t('email.attachment')}, ${t('thread.columns.date')}, ${t('thread.columns.actions')}`,
        // Search results say their folder there too; with hover all of it
        // runs out of the cell, over the room kept in the subject
        width:
          getTrailingWidth({ canHover, isTouch }) +
          (isSearch && !canHover ? MAILBOX_TAG_ROOM : 0),
        textAlign: 'right',
        sortable: false,
        disablePadding: true
      }
    ],
    [t, showRecipients, canHover, isTouch, isSearch]
  )
  // A template has no correspondent: no sender column
  const columns = useMemo(
    () =>
      isTemplatesFolder
        ? emailColumns.filter(column => column.id !== 'sender')
        : emailColumns,
    [emailColumns, isTemplatesFolder]
  )

  // Below the desktop size, as tmail-flutter's compact tiles: the avatar
  // (which selects the row) and the three lines of the email
  const isPhoneList = listScreenSize === 'mobile'
  // As tmail-flutter: while emails are selected, "New message" makes way
  // and the dividers go
  const isSelecting = selection.selected.length > 0 || selection.isAllInFolder
  useReportSelecting(isSelecting)
  const compactRowLayout = useMemo(
    () => getCompactRowLayout(isPhoneList, isSelecting),
    [isPhoneList, isSelecting]
  )
  // The context menu of a phone or a tablet in the hand is a long press
  // (Android reports one), which selects the row as on iOS; a narrow window
  // with a mouse keeps the menu of the row
  const { onRowMenu } = listActions
  const { toggle: toggleSelected } = selection
  const isLongPressMenu = isHandheld && !canHover
  const handleRowMenu = useCallback<typeof onRowMenu>(
    (row, anchor) => {
      if (!isLongPressMenu) onRowMenu(row, anchor)
      else if (isEmailRow(row)) toggleSelected(row.id, false)
    },
    [isLongPressMenu, onRowMenu, toggleSelected]
  )
  const compactColumns = useMemo<
    (VirtualizedTableColumn & { id: EmailColumnId })[]
  >(
    () => [
      {
        id: 'select',
        label: t('thread.columns.select'),
        width: compactRowLayout.paddingX + 48,
        sortable: false,
        disablePadding: true
      },
      {
        id: 'message',
        label: t('thread.columns.message'),
        sortable: false,
        disablePadding: true
      }
    ],
    [t, compactRowLayout]
  )
  // In a list beside an open email wide enough for it (`CHECKABLE_COMPACT_FROM`),
  // the checkbox of the wide rows before the avatar (issue #1356)
  const checkableCompactColumns = useMemo<
    (VirtualizedTableColumn & { id: EmailColumnId })[]
  >(
    () => [
      {
        id: 'check',
        label: t('thread.columns.select'),
        width: compactRowLayout.paddingX + 32,
        sortable: false,
        disablePadding: true
      },
      {
        id: 'avatar',
        label: t('thread.columns.sender'),
        // The gap of the cell, the avatar, and the 4 px after it of an avatar
        // in the 48 px select column
        width: compactRowLayout.gap + COMPACT_AVATAR_SIZE + 4,
        sortable: false,
        disablePadding: true
      },
      {
        id: 'message',
        label: t('thread.columns.message'),
        sortable: false,
        disablePadding: true
      }
    ],
    [t, compactRowLayout]
  )

  const { refetch } = query
  const queryClient = useQueryClient()
  const [isRefreshing, setIsRefreshing] = useState(false)
  // As tmail-flutter: the folders (their counts) and the emails, from the
  // most recent
  const handleRefresh = useCallback((): void => {
    setIsRefreshing(true)
    scrollToTop()
    Promise.all([
      refetch(),
      queryClient.invalidateQueries({ queryKey: mailboxKeys.list(accountId) })
    ])
      .catch(() => undefined)
      .finally(() => {
        setIsRefreshing(false)
      })
  }, [refetch, queryClient, accountId, scrollToTop])
  // Narrow from the first render below the desktop size, as tmail-flutter (its
  // wide tile is for `isWebDesktop` only); the table also measures itself for
  // the other cases (zoom, an email open beside the list)
  const isCompact = listScreenSize !== 'desktop'
  const bottomInset = useFloatingActionInset()
  const isFramed = useTeamMailboxEmbed() !== null

  const { openComposer } = useComposer()
  const showImportant = useShowsSenderPriority()
  // A disabled query keeps its cached data: "Display labels" off must hide
  // the chips the labels loaded before
  const labelsAvailable = useLabelsAvailable()
  const cachedLabels = useLabels().data?.list
  const labels = labelsAvailable ? cachedLabels : undefined
  const showActionRequired = useAiNeedsActionEnabled()
  const handleOpenDraft = useCallback(
    (email: { id: string }): void => {
      openComposer({ draftId: email.id })
    },
    [openComposer]
  )
  // A template, found in its folder or by a search, opens as a new message,
  // which "Save as template" updates
  const templateMailboxIds = useMemo(
    () => new Set(listTemplatesMailboxIds(mailboxes.data ?? [])),
    [mailboxes.data]
  )
  const handleOpenTemplate = useCallback(
    (email: { id: string }): void => {
      openComposer({ templateId: email.id })
    },
    [openComposer]
  )
  // The quick actions of the settings; a row shows the ones its menu
  // offers (no Archive in Archive, Spam or not spam...)
  const quickActions = useListQuickActions()
  const handleCreateTemplate = useCallback((): void => {
    openComposer({ asTemplate: true })
  }, [openComposer])
  const templateActions = useMemo(
    (): TemplateRowActions | null =>
      isTemplatesFolder
        ? {
            onUse: handleOpenTemplate,
            onEdit: email => {
              openComposer({ templateId: email.id, asTemplate: true })
            }
          }
        : null,
    [isTemplatesFolder, handleOpenTemplate, openComposer]
  )

  const componentsProps = useMemo(
    () => ({
      rowContent: {
        children: (
          <EmailCell
            getEmailPath={getEmailPath}
            openState={openState}
            getMailboxNames={getMailboxNames}
            showRecipients={showRecipients}
            onToggleStar={handleToggleStar}
            onToggleSeen={handleToggleSeen}
            onRemove={listActions.onRemove}
            deletesForever={listActions.deletesForever}
            onOpenMenu={listActions.onOpenMenu}
            onMove={listActions.onMove}
            onRunAction={listActions.onRunAction}
            quickActions={quickActions}
            getEmailActions={listActions.actionsOf}
            openEmailId={openEmailId}
            onOpenDraft={handleOpenDraft}
            onOpenTemplate={handleOpenTemplate}
            templateMailboxIds={templateMailboxIds}
            templateActions={templateActions}
            showImportant={showImportant}
            labels={labels}
            showActionRequired={showActionRequired}
            isTouch={isTouch}
            screenSize={listScreenSize}
            isHandheld={isHandheld}
          />
        )
      }
    }),
    [
      isTouch,
      isHandheld,
      listScreenSize,
      getEmailPath,
      openState,
      getMailboxNames,
      showRecipients,
      handleToggleStar,
      handleToggleSeen,
      listActions.onRemove,
      listActions.deletesForever,
      listActions.onOpenMenu,
      listActions.onMove,
      listActions.onRunAction,
      quickActions,
      listActions.actionsOf,
      openEmailId,
      handleOpenDraft,
      handleOpenTemplate,
      templateMailboxIds,
      templateActions,
      showImportant,
      labels,
      showActionRequired
    ]
  )

  let content: ReactElement
  if (!isOnline && emails.length === 0) {
    // tmail-flutter: offline, an empty list says why, a search too. A first
    // load waits there for the network (TanStack pauses it), not on skeletons.
    content = (
      <EmptyListView
        title={t('mailbox.offline')}
        data-testid="email-list-offline"
      />
    )
  } else if (
    query.isPending ||
    (emails.length === 0 && hasNextPage && !query.isError)
  ) {
    // A page may list nothing (its results no longer match the filter: the
    // index lagged behind): the next ones are loading, the list is not empty.
    // A next page that failed shows the error instead
    content = (
      <EmailListSkeleton
        isCompact={isCompact}
        isSearch={search !== null}
        className="u-flex-auto"
      />
    )
  } else if (query.isError) {
    const handleRetry = (): void => {
      void query.refetch()
    }
    const errorProps = {
      title: t('common.errorOccurred'),
      actionLabel: t('common.retry'),
      onAction: handleRetry,
      'data-testid': 'email-list-error'
    }
    // The view keeps its name and its h1 (the folder, the search results):
    // the error is a section of it. A view without a heading gets the error
    // as its whole content.
    content =
      heading === null && search === null ? (
        <ViewErrorScreen
          {...errorProps}
          documentTitle={t('common.errorTitle')}
        />
      ) : (
        <ErrorScreen {...errorProps} headingLevel="h2" />
      )
  } else if (emails.length === 0 && filter !== 'all') {
    // tmail-flutter: a filter that leaves nothing says so, without a hint
    content = (
      <EmptyListView
        title={t('mailbox.emptyFilter')}
        data-testid="empty-thread-view"
      />
    )
  } else if (emails.length === 0 && search !== null) {
    content = search.empty
  } else if (emails.length === 0 && isTemplatesFolder) {
    content = (
      <EmptyListView
        icon={Template}
        title={t('templates.empty.title')}
        text={t('templates.empty.text')}
        data-testid="empty-thread-view"
      >
        <Button
          variant="contained"
          onClick={handleCreateTemplate}
          data-testid="templates-create-button"
        >
          {t('templates.create')}
        </Button>
      </EmptyListView>
    )
  } else if (emails.length === 0) {
    content = (
      <EmptyListView
        title={t('mailbox.empty')}
        text={t('mailbox.emptyHint')}
        data-testid="empty-thread-view"
      />
    )
  } else {
    content = (
      <>
        {isShowingPrevious ? (
          <ThinProgressBar
            value={null}
            label={t('common.loading')}
            data-testid="email-list-updating"
          />
        ) : null}
        <VirtualizedListTable
          label={
            search === null
              ? t('mailbox.emails')
              : (search.title ?? t('search.results'))
          }
          className="u-flex-auto"
          data-testid="email-list"
          rows={emails}
          rowCount={total}
          columns={columns}
          compactColumns={compactColumns}
          rowLayout={ROW_LAYOUT}
          compactRowLayout={compactRowLayout}
          compact={isCompact}
          checkableCompactColumns={checkableCompactColumns}
          bottomInset={bottomInset}
          computeItemKey={computeRowKey}
          getRowProps={getRowProps}
          isSelectedItem={isHighlightedRow}
          focusedRowIndex={focusedIndex}
          savedScroll={savedScroll}
          onLeave={handleLeave}
          endReached={handleEndReached}
          itemsRendered={handleItemsRendered}
          increaseViewportBy={OVERSCAN_PX}
          scrollerRef={handleScroller}
          onRowMenu={handleRowMenu}
          onRowDragStart={listActions.onRowDragStart}
          componentsProps={componentsProps}
          isBusy={isShowingPrevious}
          // In the scroller: a box below it would shrink the list during
          // each page load, a layout shift
          footer={
            isFetchingNextPage ? (
              <Box className="u-flex u-flex-justify-center u-p-half">
                <CircularProgress size={24} aria-label={t('common.loading')} />
              </Box>
            ) : null
          }
        />
      </>
    )
  }

  const listToolbarFilter: ListToolbarFilter | null =
    filterScope === null || isEmptyTrashOrSpam
      ? null
      : {
          current: filter,
          options: availableListFilters({
            isStarredView: search?.isStarredView === true,
            isActionRequiredView: search?.isActionRequiredView === true
          }),
          onSelect: listFilter.select,
          onClear: listFilter.clear
        }
  // A new template from the list too (the empty folder has its own button)
  const createTemplateButton =
    !isTemplatesFolder || emails.length === 0 ? undefined : screenSize ===
      'mobile' ? (
      <IconAction
        label={t('templates.createTooltip')}
        icon={Plus}
        onClick={handleCreateTemplate}
        data-testid="templates-toolbar-create-button"
      />
    ) : (
      <ToolbarButton
        label={t('templates.create')}
        tooltip={t('templates.createTooltip')}
        icon={Plus}
        onClick={handleCreateTemplate}
        data-testid="templates-toolbar-create-button"
      />
    )
  // Below the desktop size there is no filter button, the search field
  // filters; the selection bar goes over the app bar
  const selectionSlot = useSelectionBarSlot()
  const selectionBarSlot = screenSize === 'desktop' ? null : selectionSlot

  return (
    <EmailSelectionContext.Provider value={selection}>
      {listActions.banner}
      <ListPane>
        {/* For the screen readers: the design names the view in the
            sidebar only */}
        {heading === null ? null : (
          <Typography
            variant="h1"
            className="u-visuallyhidden"
            data-testid="email-list-title"
          >
            {heading}
          </Typography>
        )}
        {selectionBarSlot !== null && listActions.toolbar !== null
          ? createPortal(listActions.toolbar, selectionBarSlot)
          : null}
        {(selectionBarSlot === null ? listActions.toolbar : null) ?? (
          <EmailListDefaultToolbar
            selection={selection}
            loadedCount={emails.length}
            isLoading={query.isPending}
            mailbox={mailbox}
            filter={screenSize === 'desktop' ? listToolbarFilter : null}
            end={search?.toolbarEnd ?? createTemplateButton}
            isRefreshing={isRefreshing}
            onRefresh={handleRefresh}
          />
        )}
        {isFramed ? (
          // The facade of a team mailbox scrolls its rows 16 px inside the
          // sides and the bottom of the frame, clear of its rounded corner
          // (ADR 010 of twake-space-architecture). Not on the scroller:
          // virtuoso lays the rows over its padding
          <Box className="u-flex u-flex-column u-flex-auto u-ov-hidden u-ph-1 u-pb-1">
            {content}
          </Box>
        ) : (
          content
        )}
      </ListPane>
      {listActions.menu}
      {/* Always mounted: a live region only announces changes */}
      <Box
        role="status"
        className="u-visuallyhidden"
        data-testid="new-emails-status"
      >
        {newEmailCount > 0 ? (
          <span key={newEmailCount}>{t('push.newMessages')}</span>
        ) : null}
      </Box>
    </EmailSelectionContext.Provider>
  )
}
