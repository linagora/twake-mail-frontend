import {
  Eye,
  EyeClosed,
  Magnifier,
  FolderOutlined,
  Plus
} from '@linagora/twake-icons'
import { Box, ListItem, ListItemText } from '@linagora/twake-mui'
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import { useMatch } from 'react-router'

import { NavCategory } from '@/ds/NavCategory/NavCategory'
import { NavSectionAction } from '@/ds/NavSectionAction/NavSectionAction'
import { NavSectionHeader } from '@/ds/NavSectionHeader/NavSectionHeader'
import { NavTree } from '@/ds/NavTree/NavTree'
import { NavTreeDepth } from '@/ds/NavTreeItem/NavTreeItem'
import { NavTreeSkeleton } from '@/ds/NavTreeSkeleton/NavTreeSkeleton'
import {
  FolderActionsMenu,
  type FolderMenuAnchor
} from '@common/features/mailboxActions/FolderActionsMenu'
import { useFolderActions } from '@common/features/mailboxActions/FolderActionsProvider'
import { useAiNeedsActionEnabled } from '@common/features/ai/aiNeedsAction'
import { useTeamMailboxScope } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import { useI18n } from '@common/i18n/useI18n'

import {
  buildMailboxSections,
  findAncestorIds,
  listVisibleMailboxes,
  splitPersonalTree,
  type VisibleMailbox
} from './mailboxTree'
import { countUnreadInTree } from './mailboxDisplay'
import { MailboxSearch } from './MailboxSearch'
import { MailboxTreeItem } from './MailboxTreeItem'
import { useSidebarSections } from './SidebarSectionsProvider'
import type { MailboxSummary } from './queries'
import { ActionRequiredTreeItem } from './ActionRequiredTreeItem'
import { StarredTreeItem } from './StarredTreeItem'
import { useMailboxes } from './useMailboxes'

/** The system folders and Starred: Action required comes with its feature */
const SKELETON_ROWS = 8

interface TreeRowsProps {
  rows: readonly VisibleMailbox[]
  selectedId: string | null
  onToggle: (mailboxId: string, isExpanded: boolean) => void
  onOpenMenu: (mailbox: MailboxSummary, anchor: FolderMenuAnchor) => void
  /** Puts the Starred virtual folder after the Inbox and its subfolders */
  withStarred?: boolean
  /** Puts the Action required virtual folder after Starred */
  withActionRequired?: boolean
  /** The unread emails of each team mailbox, by the id of its root */
  teamUnread?: ReadonlyMap<string, number>
}

function TreeRows({
  rows,
  selectedId,
  onToggle,
  onOpenMenu,
  withStarred = false,
  withActionRequired = false,
  teamUnread
}: TreeRowsProps): ReactElement {
  const inbox = rows.find(
    row => row.level === 1 && row.mailbox.role === 'inbox'
  )
  const starredAt = withStarred && inbox !== undefined ? inbox.position : null
  // The Starred folder comes after the whole subtree of the Inbox
  const inboxIndex = inbox === undefined ? -1 : rows.indexOf(inbox)
  const nextTopLevel = rows.findIndex(
    (row, index) => index > inboxIndex && row.level === 1
  )
  const starredBefore = nextTopLevel === -1 ? rows.length : nextTopLevel
  // Starred and Action required take a place among the top level folders
  const virtualCount = withActionRequired ? 2 : 1
  const shift = (row: VisibleMailbox): VisibleMailbox =>
    starredAt === null || row.level !== 1
      ? row
      : {
          ...row,
          position:
            row.position > starredAt
              ? row.position + virtualCount
              : row.position,
          siblingCount: row.siblingCount + virtualCount
        }
  const starredItem =
    inbox !== undefined && starredAt !== null ? (
      <>
        <StarredTreeItem
          position={starredAt + 1}
          siblingCount={inbox.siblingCount + virtualCount}
        />
        {withActionRequired ? (
          <ActionRequiredTreeItem
            position={starredAt + 2}
            siblingCount={inbox.siblingCount + virtualCount}
          />
        ) : null}
      </>
    ) : null
  return (
    <>
      {rows.map((row, index) => (
        <Fragment key={row.mailbox.id}>
          {index === starredBefore ? starredItem : null}
          <MailboxTreeItem
            row={shift(row)}
            isSelected={row.mailbox.id === selectedId}
            onToggle={onToggle}
            onOpenMenu={onOpenMenu}
            teamUnread={teamUnread?.get(row.mailbox.id)}
          />
        </Fragment>
      ))}
      {starredBefore === rows.length ? starredItem : null}
    </>
  )
}

export interface MailboxTreeProps {
  /** The folder search opens or closes: it takes the place of the labels */
  onSearchChange?: (isOpen: boolean) => void
}

/**
 * The folder trees of the sidebar: the folders of the user (with the
 * Starred virtual folder after the Inbox), then, when the user belongs to
 * team mailboxes, a "Team-mailboxes" section, and, when other users share
 * folders with the user, an "Other users" section. Folders are collapsed, except
 * the ones leading to the selected folder, until the user toggles them.
 * Hidden folders show on demand, in the folder search and in Settings >
 * Folder visibility; "+" creates a folder.
 */
export function MailboxTree({
  onSearchChange
}: MailboxTreeProps): ReactElement {
  const { t } = useI18n()
  const titleId = useId()
  const teamTitleId = useId()
  const sharedTitleId = useId()
  const personalTitleId = useId()
  const personalContentId = useId()
  const foldersContentId = useId()
  const teamContentId = useId()
  const sharedContentId = useId()
  const collapsible = useSidebarSections()
  const query = useMailboxes()
  const folderActions = useFolderActions()
  const isActionRequiredOn = useAiNeedsActionEnabled()
  const match = useMatch('/mailbox/:mailboxId/*')
  const selectedId = match?.params.mailboxId ?? null
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const [showHidden, setShowHidden] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  const isRefocusPending = useRef(false)
  const [menu, setMenu] = useState<{
    mailbox: MailboxSummary
    anchor: FolderMenuAnchor
  } | null>(null)

  const sections = useMemo(
    () => buildMailboxSections(query.data ?? [], showHidden),
    [query.data, showHidden]
  )
  // The eye goes with the last hidden folder: the next folder hidden must
  // leave the tree, not stay in it under an eye already pressed
  if (showHidden && sections.hiddenCount === 0) setShowHidden(false)
  const selectedAncestors = useMemo(
    () =>
      new Set(
        selectedId === null ? [] : findAncestorIds(query.data ?? [], selectedId)
      ),
    [query.data, selectedId]
  )
  const isExpanded = (mailboxId: string): boolean =>
    toggled[mailboxId] ?? selectedAncestors.has(mailboxId)
  const personal = useMemo(
    () => splitPersonalTree(sections.personal),
    [sections.personal]
  )
  const systemRows = listVisibleMailboxes(personal.system, isExpanded)
  const folderRows = listVisibleMailboxes(personal.folders, isExpanded)
  const teamRows = listVisibleMailboxes(sections.team, isExpanded)
  const teamUnread = useMemo(
    () =>
      new Map(
        sections.team.map(root => [root.mailbox.id, countUnreadInTree(root)])
      ),
    [sections.team]
  )
  const sharedRows = listVisibleMailboxes(sections.shared, isExpanded)
  // Bound to a team mailbox by the mailbox switcher: its folders only, at
  // the top level, without the virtual folders nor the other sections
  const boundRootId = useTeamMailboxScope()
  const boundRows =
    boundRootId === null
      ? null
      : listVisibleMailboxes(
          sections.team.find(node => node.mailbox.id === boundRootId)
            ?.children ?? [],
          isExpanded
        )

  // A folder moved under a collapsed one would vanish from the tree: its
  // new parent expands to show it
  const { onMovedUnder } = folderActions
  useEffect(
    () =>
      onMovedUnder(parentIds => {
        setToggled(previous => ({
          ...previous,
          ...Object.fromEntries(parentIds.map(id => [id, true]))
        }))
      }),
    [onMovedUnder]
  )

  const handleToggle = (mailboxId: string, expanded: boolean): void => {
    setToggled(previous => ({ ...previous, [mailboxId]: !expanded }))
  }
  const handleOpenMenu = (
    mailbox: MailboxSummary,
    anchor: FolderMenuAnchor
  ): void => {
    setMenu({ mailbox, anchor })
  }
  const handleCloseMenu = (): void => {
    setMenu(null)
  }
  const handleCreate = (): void => {
    folderActions.create(null)
  }
  // The magnifier mounts again with the header when the search closes
  useEffect(() => {
    if (isSearching || !isRefocusPending.current) return
    isRefocusPending.current = false
    searchButtonRef.current?.focus()
  }, [isSearching])

  // Also on unmount: a closed drawer unmounts the tree, not the sidebar that
  // hides the labels
  useEffect(() => {
    if (!isSearching) return undefined
    onSearchChange?.(true)
    return () => {
      onSearchChange?.(false)
    }
  }, [isSearching, onSearchChange])

  const handleOpenSearch = (): void => {
    setIsSearching(true)
  }
  const handleCloseSearch = (): void => {
    isRefocusPending.current = true
    setIsSearching(false)
  }
  const handleToggleHidden = (): void => {
    setShowHidden(shown => !shown)
  }

  let systemContent: ReactNode
  if (query.isError) {
    systemContent = (
      <ListItem data-testid="mailbox-tree-error">
        <ListItemText secondary={t('common.errorOccurred')} />
      </ListItem>
    )
  } else if (boundRows !== null) {
    systemContent = (
      <TreeRows
        rows={boundRows}
        selectedId={selectedId}
        onToggle={handleToggle}
        onOpenMenu={handleOpenMenu}
      />
    )
  } else {
    systemContent = (
      <TreeRows
        rows={systemRows}
        selectedId={selectedId}
        onToggle={handleToggle}
        onOpenMenu={handleOpenMenu}
        withStarred
        withActionRequired={isActionRequiredOn}
      />
    )
  }

  const searchLabel = t('folders.search.label')
  const newFolderLabel = t('folders.newFolder')
  const hiddenLabel = t('folders.hidden.show')

  // The titles stay outside the trees: a tree only holds tree items. Each
  // section is one named navigation landmark, the trees in it are not
  return (
    <>
      <Box component="nav" aria-label={t('sidebar.mailboxes')}>
        {/* At once, not after a delay: the titles under it would jump when it
            appears. The page is told "Loading" by the list, not by the tree */}
        {query.isPending ? (
          <NavTreeSkeleton
            rowCount={SKELETON_ROWS}
            data-testid="mailbox-tree-loading"
          />
        ) : null}
        {(isSearching && boundRows === null) || query.isPending ? null : (
          <NavTree
            role="tree"
            aria-label={t('sidebar.mailboxes')}
            data-testid="mailbox-tree"
          >
            {systemContent}
          </NavTree>
        )}
        {boundRows !== null ? null : isSearching ? (
          <MailboxSearch
            selectedId={selectedId}
            onClose={handleCloseSearch}
            onOpenMenu={handleOpenMenu}
          />
        ) : (
          <>
            <NavSectionHeader
              title={t('sidebar.folders')}
              titleId={titleId}
              toggle={{
                isExpanded: collapsible.isExpanded('folders'),
                onToggle: () => {
                  collapsible.toggle('folders')
                },
                controlsId: foldersContentId,
                'data-testid': 'folders-section-toggle'
              }}
              data-testid="mailbox-tree-title"
              actions={
                <>
                  {sections.hiddenCount > 0 ? (
                    <NavSectionAction
                      label={hiddenLabel}
                      icon={showHidden ? Eye : EyeClosed}
                      aria-pressed={showHidden}
                      onClick={handleToggleHidden}
                      data-testid="show-hidden-folders-button"
                    />
                  ) : null}
                  <NavSectionAction
                    buttonRef={searchButtonRef}
                    label={searchLabel}
                    icon={Magnifier}
                    onClick={handleOpenSearch}
                    data-testid="mailbox-search-button"
                  />
                  <NavSectionAction
                    label={newFolderLabel}
                    icon={Plus}
                    onClick={handleCreate}
                    data-testid="add-new-folder-button"
                  />
                </>
              }
            />
            <div
              id={foldersContentId}
              hidden={!collapsible.isExpanded('folders')}
              className="u-pt-1"
            >
              {/* As tmail-flutter: the folders of the user and the team
                  mailboxes are two categories of the "Folders" section; the
                  folders other users share come last */}
              {folderRows.length > 0 ? (
                <NavCategory
                  title={t('sidebar.personalFolders')}
                  titleId={personalTitleId}
                  icon={FolderOutlined}
                  isExpanded={collapsible.isExpanded('personalFolders')}
                  onToggle={() => {
                    collapsible.toggle('personalFolders')
                  }}
                  controlsId={personalContentId}
                  toggleTestId="personal-folders-section-toggle"
                >
                  <NavTree
                    role="tree"
                    aria-labelledby={personalTitleId}
                    data-testid="mailbox-folders-tree"
                  >
                    <TreeRows
                      rows={folderRows}
                      selectedId={selectedId}
                      onToggle={handleToggle}
                      onOpenMenu={handleOpenMenu}
                    />
                  </NavTree>
                </NavCategory>
              ) : null}
              {teamRows.length > 0 ? (
                <NavCategory
                  title={t('sidebar.teamMailboxes')}
                  titleId={teamTitleId}
                  icon={FolderOutlined}
                  isExpanded={collapsible.isExpanded('teamMailboxes')}
                  onToggle={() => {
                    collapsible.toggle('teamMailboxes')
                  }}
                  controlsId={teamContentId}
                  toggleTestId="team-mailboxes-section-toggle"
                  data-testid="team-mailboxes-section"
                >
                  {/* The roots at the level of the category, their folders
                      one level in */}
                  <NavTreeDepth value={0}>
                    <NavTree role="tree" aria-labelledby={teamTitleId}>
                      <TreeRows
                        rows={teamRows}
                        selectedId={selectedId}
                        onToggle={handleToggle}
                        onOpenMenu={handleOpenMenu}
                        teamUnread={teamUnread}
                      />
                    </NavTree>
                  </NavTreeDepth>
                </NavCategory>
              ) : null}
              {sharedRows.length > 0 ? (
                <NavCategory
                  title={t('sidebar.otherUsers')}
                  titleId={sharedTitleId}
                  icon={FolderOutlined}
                  isExpanded={collapsible.isExpanded('otherUsers')}
                  onToggle={() => {
                    collapsible.toggle('otherUsers')
                  }}
                  controlsId={sharedContentId}
                  toggleTestId="other-users-section-toggle"
                  data-testid="other-users-section"
                >
                  <NavTree role="tree" aria-labelledby={sharedTitleId}>
                    <TreeRows
                      rows={sharedRows}
                      selectedId={selectedId}
                      onToggle={handleToggle}
                      onOpenMenu={handleOpenMenu}
                    />
                  </NavTree>
                </NavCategory>
              ) : null}
            </div>
          </>
        )}
      </Box>
      <FolderActionsMenu
        mailbox={menu?.mailbox ?? null}
        anchor={menu?.anchor ?? null}
        onClose={handleCloseMenu}
      />
    </>
  )
}
