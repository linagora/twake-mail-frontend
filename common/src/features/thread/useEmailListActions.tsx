import type { VirtualizedTableRow } from '@linagora/twake-mui'
import {
  useCallback,
  useMemo,
  useState,
  type DragEvent,
  type ReactElement
} from 'react'

import { setDragLabel } from '@/ds/DropTarget/DropTarget'
import type { RowMenuAnchor } from '@/ds/VirtualizedListTable/VirtualizedListTable'
import {
  EmailActionsMenu,
  type EmailActionsMenuAnchor
} from '@common/features/emailActions/EmailActionsMenu'
import {
  availableEmailActions,
  type EmailActionId
} from '@common/features/emailActions/emailActionItems'
import { fetchMailboxEmails } from '@common/features/emailActions/mailboxEmails'
import type { TargetEmail } from '@common/features/emailActions/planEmailChanges'
import { withoutConversationSentAndDrafts } from '@common/features/emailActions/useEmailActions'
import { useRunEmailAction } from '@common/features/emailActions/useRunEmailAction'
import {
  deletesForever,
  useRemoveEmails
} from '@common/features/emailActions/useRemoveEmails'
import { useLabelsAvailable } from '@common/features/labels/queries'
import { useIsRestrictedEmail } from '@common/features/labels/restrictedDistribution'
import type { MailboxSummary } from '@common/features/mailbox/queries'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { EmptyFolderBanner } from '@common/features/mailboxActions/EmptyFolderBanner'
import { useTeamMailboxEmbed } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { isEmailRow } from './EmailCell'
import { EmailListToolbar } from './EmailListToolbar'
import { listFilterCondition, type ListFilter } from './listFilter'
import type { EmailListItemData } from './queries'
import { SpamReportBanner } from './SpamReportBanner'
import type { EmailSelection } from './useEmailSelection'

/** Type of the emails dragged from a list, read by the folder tree */
export const DRAGGED_EMAILS_TYPE = 'application/x-twake-mail-emails'

/** What a drag from the list carries */
export interface DraggedEmails {
  /** The folder they are dragged from, null from search results */
  mailboxId: string | null
  emailIds: string[]
}

export function readDraggedEmails(
  dataTransfer: DataTransfer
): DraggedEmails | null {
  try {
    const value: unknown = JSON.parse(dataTransfer.getData(DRAGGED_EMAILS_TYPE))
    if (
      typeof value === 'object' &&
      value !== null &&
      'emailIds' in value &&
      Array.isArray(value.emailIds) &&
      'mailboxId' in value
    ) {
      return {
        mailboxId: typeof value.mailboxId === 'string' ? value.mailboxId : null,
        emailIds: value.emailIds.filter(id => typeof id === 'string')
      }
    }
  } catch {
    // Not ours
  }
  return null
}

export interface EmailListActions {
  /** The selection toolbar, the Trash / Spam banner, the actions menu */
  toolbar: ReactElement | null
  banner: ReactElement | null
  menu: ReactElement
  deletesForever: boolean
  onRemove: (email: EmailListItemData) => void
  /** Asks for a folder, then moves the row (or the selection it is in) */
  onMove: (email: EmailListItemData) => void
  /**
   * Runs an action of the menus (Archive, Spam, Label as…) on the row, or
   * on the selection it is in
   */
  onRunAction: (email: EmailListItemData, id: EmailActionId) => void
  /**
   * The actions the menu of the row offers, for the emails it acts on
   * (the row alone, or the selection it is in): the quick actions of the
   * row show only these
   */
  actionsOf: (email: EmailListItemData) => ReadonlySet<EmailActionId>
  onOpenMenu: (email: EmailListItemData, element: HTMLElement) => void
  onRowMenu: (row: VirtualizedTableRow, anchor: RowMenuAnchor) => void
  onRowDragStart: (
    row: VirtualizedTableRow,
    event: DragEvent<HTMLElement>
  ) => void
}

/**
 * The actions of an email list: the selection and its toolbar, the menu of
 * a row (⋮ button, right click, menu key), removing a row, dragging rows
 * to a folder, and emptying the Trash or Spam. A row acted on while
 * selected acts on the whole selection.
 */
/** `compute`, run once per email (by id) */
function oncePerEmail<T extends object>(
  compute: (email: EmailListItemData) => T
): (email: EmailListItemData) => T {
  const cache = new Map<string, T>()
  return email => {
    const cached = cache.get(email.id)
    if (cached !== undefined) return cached
    const value = compute(email)
    cache.set(email.id, value)
    return value
  }
}

export function useEmailListActions({
  emails,
  selection,
  mailbox,
  mailboxId,
  filter,
  total,
  expandTargets = rows => [...rows],
  onFocusList,
  keepFocusAfterRow
}: {
  emails: readonly EmailListItemData[]
  selection: EmailSelection
  /** The folder shown, null for search results */
  mailbox: MailboxSummary | null
  mailboxId: string | null
  /** The filter of the list: selecting the whole folder keeps to it */
  filter: ListFilter
  total: number | null
  /** The emails rows act on: all the emails of a conversation */
  expandTargets?: (rows: readonly EmailListItemData[]) => TargetEmail[]
  /** Gives the focus back to the list once the selection went */
  onFocusList: () => void
  /** Keeps the focus in the list while a row acted on leaves it */
  keepFocusAfterRow: (emailId: string, action: Promise<boolean>) => void
}): EmailListActions {
  const { t } = useI18n()
  const client = useJmapClient()
  const { accountId, extraCapabilities } = useJmapSession()
  const removeEmails = useRemoveEmails()
  const runEmailAction = useRunEmailAction()
  const isFramed = useTeamMailboxEmbed() !== null
  const [menu, setMenu] = useState<{
    anchor: EmailActionsMenuAnchor
    emails: readonly TargetEmail[]
    /** The row alone (a conversation too): what answers go to */
    answerEmailId: string | null
  } | null>(null)

  /** The row alone, or the selection when the row is in it */
  const targetsOf = useCallback(
    (email: EmailListItemData): TargetEmail[] =>
      expandTargets(
        selection.isSelected(email.id) && selection.selected.length > 0
          ? selection.selected
          : [email]
      ),
    [selection, expandTargets]
  )

  const { data: mailboxes } = useMailboxes()
  const canLabel = useLabelsAvailable()
  const isRestricted = useIsRestrictedEmail()
  // Asked by the cells of each row on every render: computed once per row
  // until the selection, the folders or the labels change
  const actionsOf = useMemo(() => {
    const allMailboxes = mailboxes ?? []
    const menuMailbox =
      allMailboxes.find(candidate => candidate.id === mailboxId) ?? null
    return oncePerEmail(
      (email): ReadonlySet<EmailActionId> =>
        new Set(
          availableEmailActions(targetsOf(email), menuMailbox, allMailboxes, {
            canLabel,
            isRestricted
          }).map(item => item.id)
        )
    )
  }, [mailboxes, mailboxId, targetsOf, canLabel, isRestricted])

  /** The row answered from its menu, unless the menu acts on a selection */
  const answerOf = useCallback(
    (email: EmailListItemData): string | null =>
      selection.isSelected(email.id) && selection.selected.length > 1
        ? null
        : email.id,
    [selection]
  )

  const selectedTargets = useMemo(
    () => expandTargets(selection.selected),
    [expandTargets, selection.selected]
  )

  const resolveTargets = useCallback(async (): Promise<
    readonly TargetEmail[]
  > => {
    if (!selection.isAllInFolder || mailboxId === null) {
      return selectedTargets
    }
    return fetchMailboxEmails(client, accountId, mailboxId, {
      extraCapabilities,
      filter: listFilterCondition(filter)
    })
  }, [
    selection.isAllInFolder,
    selectedTargets,
    mailboxId,
    filter,
    client,
    accountId,
    extraCapabilities
  ])

  const handleDone = useCallback((): void => {
    selection.clear()
    onFocusList()
  }, [selection, onFocusList])

  /**
   * Runs the action of a row button: on the selection the row is in, the
   * focus then goes back to the list; on the row alone, to the row taking
   * its place
   */
  const actOnRow = useCallback(
    (
      email: EmailListItemData,
      act: (targets: readonly TargetEmail[]) => Promise<boolean>
    ): void => {
      const action = act(targetsOf(email))
      if (selection.isSelected(email.id) && selection.selected.length > 1) {
        void action.then(done => {
          if (done) handleDone()
        })
      } else {
        keepFocusAfterRow(email.id, action)
      }
    },
    [targetsOf, selection, handleDone, keepFocusAfterRow]
  )

  const onRemove = useCallback(
    (email: EmailListItemData): void => {
      actOnRow(email, targets => removeEmails(targets, mailboxId))
    },
    [actOnRow, removeEmails, mailboxId]
  )

  const onMove = useCallback(
    (email: EmailListItemData): void => {
      actOnRow(email, targets => runEmailAction('move', targets, mailboxId))
    },
    [actOnRow, runEmailAction, mailboxId]
  )

  const onRunAction = useCallback(
    (email: EmailListItemData, id: EmailActionId): void => {
      actOnRow(email, targets => runEmailAction(id, targets, mailboxId))
    },
    [actOnRow, runEmailAction, mailboxId]
  )

  const onOpenMenu = useCallback(
    (email: EmailListItemData, element: HTMLElement): void => {
      setMenu({
        anchor: { element },
        emails: targetsOf(email),
        answerEmailId: answerOf(email)
      })
    },
    [targetsOf, answerOf]
  )

  const onRowMenu = useCallback(
    (row: VirtualizedTableRow, anchor: RowMenuAnchor): void => {
      if (isEmailRow(row)) {
        setMenu({
          anchor,
          emails: targetsOf(row),
          answerEmailId: answerOf(row)
        })
      }
    },
    [targetsOf, answerOf]
  )

  const onRowDragStart = useCallback(
    (row: VirtualizedTableRow, event: DragEvent<HTMLElement>): void => {
      if (!isEmailRow(row)) return
      // A drop moves them: out of a folder, the other emails of the
      // conversations stay in Sent and Drafts, as for the other moves
      const targets = targetsOf(row)
      const emailIds = (
        mailboxId === null
          ? withoutConversationSentAndDrafts(targets, mailboxes ?? [])
          : targets
      ).map(email => email.id)
      const dragged: DraggedEmails = { mailboxId, emailIds }
      event.dataTransfer.setData(DRAGGED_EMAILS_TYPE, JSON.stringify(dragged))
      event.dataTransfer.effectAllowed = 'move'
      setDragLabel(
        event,
        t('emailActions.drag', { smart_count: emailIds.length })
      )
    },
    [targetsOf, mailboxId, mailboxes, t]
  )

  const handleCloseMenu = useCallback((): void => {
    setMenu(null)
  }, [])

  const handleMenuAction = useCallback((): void => {
    if (menu !== null && menu.emails.length > 1) handleDone()
  }, [menu, handleDone])

  const hasSelection = selection.isAllInFolder || selection.selected.length > 0
  return {
    toolbar: hasSelection ? (
      <EmailListToolbar
        selection={selection}
        targets={selectedTargets}
        loadedCount={emails.length}
        total={total}
        mailbox={mailbox}
        resolveTargets={resolveTargets}
        onDone={handleDone}
      />
    ) : null,
    // Whatever the selection: the rows must not move under the pointer
    banner: (
      <>
        {/* The facade of a team mailbox cannot show the user's own Spam */}
        {isFramed ? null : <SpamReportBanner mailbox={mailbox} />}
        {mailbox === null ? null : <EmptyFolderBanner mailbox={mailbox} />}
      </>
    ),
    menu: (
      <EmailActionsMenu
        anchor={menu?.anchor ?? null}
        onClose={handleCloseMenu}
        emails={menu?.emails ?? []}
        answerEmailId={menu?.answerEmailId ?? null}
        mailboxId={mailboxId}
        onAction={handleMenuAction}
        data-testid="email-context-menu"
      />
    ),
    deletesForever: deletesForever(mailbox),
    onRemove,
    onMove,
    onRunAction,
    actionsOf,
    onOpenMenu,
    onRowMenu,
    onRowDragStart
  }
}
