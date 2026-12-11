import {
  CalendarToday,
  Icon,
  Email,
  EmailNotification,
  EmailOpen,
  InfoOutlined,
  Pen,
  Right,
  Star,
  StarOutline
} from '@linagora/twake-icons'
import {
  Checkbox,
  Tooltip,
  type VirtualizedTableColumn,
  type VirtualizedTableRow
} from '@linagora/twake-mui'
import { Fragment, type MouseEvent, type ReactElement } from 'react'
import { useHref, useNavigate } from 'react-router'

import { GradientAvatar } from '@/ds/GradientAvatar/GradientAvatar'
import { FAVORITE_COLOR, IconAction } from '@/ds/IconAction/IconAction'
import {
  AttachmentIcon,
  ForwardOutlineIcon,
  MoreVerticalIcon,
  ReplyOutlineIcon
} from '@/ds/ListIcons/ListIcons'
import { MailboxTag } from '@/ds/MailboxTag/MailboxTag'
import {
  SubjectMark,
  type SubjectMarkProps
} from '@/ds/SubjectMark/SubjectMark'
import {
  COMPACT_ROW_ASIDE_ROOM,
  CompactRowAside
} from '@/ds/CompactRowAside/CompactRowAside'
import { CompactRowLines } from '@/ds/CompactRowLines/CompactRowLines'
import { RowDate } from '@/ds/RowDate/RowDate'
import { RowHoverActions } from '@/ds/RowHoverActions/RowHoverActions'
import { RowHoverSpace } from '@/ds/RowHoverActions/RowHoverSpace'
import { RowLine } from '@/ds/RowLine/RowLine'
import { RowLink } from '@/ds/RowLink/RowLink'
import { ROW_AVATAR_SIZE, RowSender } from '@/ds/RowSender/RowSender'
import { RowStateSlot } from '@/ds/RowStateSlot/RowStateSlot'
import { SecondaryText } from '@/ds/SecondaryText/SecondaryText'
import {
  COMPACT_AVATAR_SIZE,
  SelectableAvatar
} from '@/ds/SelectableAvatar/SelectableAvatar'
import { StatusDot } from '@/ds/StatusDot/StatusDot'
import type { ScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { hasCalendarEvent } from '@common/features/calendar/calendarHeader'
import {
  emailActionItem,
  type EmailActionId
} from '@common/features/emailActions/emailActionItems'
import { useEmailViewReady } from '@common/features/email/useEmailViewReady'
import { prepareViewTransition } from '@/ds/ViewTransition/viewTransition'
import {
  addressAvatar,
  formatAddressNames
} from '@common/features/email/addresses'
import { isMarkedImportant } from '@common/features/email/importance'
import { TemplateAvatar } from '@common/features/templates/TemplateAvatar'
import {
  ANSWERED,
  DRAFT,
  FLAGGED,
  FORWARDED,
  hasKeyword,
  NEEDS_ACTION,
  SEEN
} from '@common/features/email/keywords'
import { useI18n } from '@common/i18n/useI18n'

import { ActionRequiredTag } from '@common/features/ai/ActionRequiredTag'
import { LabelChips, labelsOfEmail } from '@common/features/labels/LabelChips'
import type { Label } from '@linagora/jmap-client-ts/linagora'
import { HighlightedText } from '@common/features/search/HighlightedText'
import {
  DEFAULT_LIST_QUICK_ACTIONS,
  type ListQuickActionId
} from '@common/features/settings/listQuickActions'
import { LIST_QUICK_ACTION_ITEMS } from '@common/features/settings/listQuickActionItems'

import type { ConversationOpenState } from './conversationTarget'
import {
  ACTION_SIZE,
  getHoverActionsRoom,
  HOVER_DATE_GAP,
  TEMPLATE_MARK_SIZE
} from './emailListGeometry'
import { formatFullDate, formatListDate } from './formatListDate'
import type { EmailListItemData, EmailSnippet } from './queries'
import type { ThreadSummary } from './threadSummary'
import { useEmailSelectionContext } from './useEmailSelection'

const CHEVRON_ICON_COLOR = 'var(--twake-palette-text-icon)'
const SECONDARY_ICON_COLOR = 'var(--twake-palette-text-secondary)'

/** The quick actions running an action of the menus, shown only with it */
type MenuQuickActionId = 'archive' | 'spam' | 'label-as'

const QUICK_ACTION_TEST_IDS: Record<MenuQuickActionId, string> = {
  archive: 'email-list-item-archive',
  spam: 'email-list-item-spam',
  'label-as': 'email-list-item-label'
}

/**
 * A quick action a row shows; one of the menus with the action it runs
 * (Spam: mark as spam, or not spam in Spam)
 */
type ShownQuickAction =
  | { id: MenuQuickActionId; action: EmailActionId }
  /** Star or unstar the emails of the menu; null, the row alone */
  | { id: 'toggle-star'; action: 'star' | 'unstar' | null }
  | {
      id: Exclude<ListQuickActionId, MenuQuickActionId | 'toggle-star'>
      action: null
    }

/**
 * The columns of the email list, in their order, as tmail-flutter: `lead`
 * (selection, star, unread), `sender` (avatar and name), `subject` (after
 * the answered or forwarded state) and `trailing` (attachment and date, replaced by the
 * actions on hover) on a wide list; `select` (the avatar, which selects
 * the row) and `message` (sender, date, subject, preview on three lines)
 * on a narrow one (phone, tablet)
 */
export type EmailColumnId =
  | 'lead'
  | 'select'
  | 'sender'
  | 'subject'
  | 'trailing'
  | 'message'
  | 'check'
  | 'avatar'

/**
 * A row of the table: an email, its snippet in search results, and in a
 * list of conversations the summary of the conversation it stands for
 */
export type EmailRowData = EmailListItemData & {
  snippet: EmailSnippet | null
  thread: ThreadSummary | null
  /** The server could not read the email: only its metadata is known */
  isUnavailable: boolean
}

/** The rows of the table are the emails themselves */
export function isEmailRow(
  row: VirtualizedTableRow | undefined
): row is VirtualizedTableRow & EmailRowData {
  return (
    row !== undefined &&
    typeof row.id === 'string' &&
    typeof row.threadId === 'string' &&
    typeof row.receivedAt === 'string' &&
    typeof row.keywords === 'object' &&
    row.keywords !== null
  )
}

export function emailPath(mailboxId: string, emailId: string): string {
  return `/mailbox/${encodeURIComponent(mailboxId)}/email/${encodeURIComponent(emailId)}`
}

export interface EmailCellProps {
  /** Path of the email of a row, opened by its link */
  getEmailPath: (emailId: string) => string
  /**
   * Navigation state of the link: a conversation opened from a list opens
   * on its first unread message
   */
  openState?: ConversationOpenState
  /** Names of the mailboxes of an email, shown in search results */
  getMailboxNames?: (email: EmailListItemData) => string | null
  /** Shows the recipients instead of the sender (Sent, Drafts…) */
  showRecipients: boolean
  /** On a conversation, these act on all its emails */
  onToggleStar: (email: EmailRowData) => void
  onToggleSeen: (email: EmailRowData) => void
  /** To the Trash, or deleted forever (after a confirmation) */
  onRemove: (email: EmailListItemData) => void
  /** Whether removing deletes forever (Trash, Spam, Drafts) */
  deletesForever: boolean
  /** Opens the actions menu of the email under `element` */
  onOpenMenu: (email: EmailListItemData, element: HTMLElement) => void
  /** Asks for a folder, then moves the email (or its selection) there */
  onMove: (email: EmailListItemData) => void
  /** The email open beside the list, if any */
  openEmailId: string | null
  /** Opens a draft (`$draft`) in the composer instead of reading it */
  onOpenDraft?: (email: EmailListItemData) => void
  /** Opens a template in the composer (the emails of `templateMailboxIds`) */
  onOpenTemplate?: (email: EmailListItemData) => void
  /**
   * The Templates folders: an email filed in one is a template, wherever the
   * list comes from (a search finds them too); left out, every row is one
   */
  templateMailboxIds?: ReadonlySet<string>
  /**
   * The rows of the Templates folder: a template mark in place of the
   * correspondents and the star, a click edits the template, and the
   * actions on hover use it in a new message, edit it or remove it
   */
  templateActions?: TemplateRowActions | null
  /**
   * Marks the emails their sender set important (the "Sender-set important
   * flag" preference of tmail-flutter, on by default)
   */
  showImportant?: boolean
  /** The labels of the account, shown on the emails that have them */
  labels?: readonly Label[]
  /**
   * Tags the emails with the `needs-action` keyword "Action required" (the
   * AI feature of tmail-flutter, on when the server offers it)
   */
  showActionRequired?: boolean
  /** Touch screen: the actions are 44 px touch targets (`getHoverActionsRoom`) */
  isTouch?: boolean
  /**
   * The actions shown on hover before "More", in their order (Settings >
   * Preferences); one the row does not offer is left out
   */
  quickActions?: readonly ListQuickActionId[]
  /**
   * The actions of the menus the row offers (`availableEmailActions`):
   * whether Archive, Spam or "Label as" show. Left out, they never do
   */
  getEmailActions?: (email: EmailListItemData) => ReadonlySet<EmailActionId>
  /** Runs an action of the menus (Archive, Spam, Label as) on the row */
  onRunAction?: (email: EmailListItemData, id: EmailActionId) => void
  /**
   * The screen size the list is laid out for, read once by the list rather
   * than by each cell (issue #1091)
   */
  screenSize: ScreenSize
  /**
   * A screen held in the hand (`useIsHandheld`), read once by the list too
   */
  isHandheld: boolean
  /** Set by `VirtualizedTable` for each cell */
  row?: VirtualizedTableRow
  column?: VirtualizedTableColumn
}

/** What the row of a template does, in the Templates folder */
export interface TemplateRowActions {
  /** A new message from the template, ready to send */
  onUse: (email: EmailListItemData) => void
  /** The template itself in the composer, saved with "Save" */
  onEdit: (email: EmailListItemData) => void
}

/**
 * A cell of the email list, rendered according to its column: unread marker
 * and star, sender, subject and preview (the link opening the email, whose
 * name says it all), attachment, date, and the actions shown on hover. The
 * compact columns gather the same content: the link holds the marker, the
 * sender, the date, the subject and two lines of preview; the star and the
 * read toggle are stacked beside it.
 */
export function EmailCell({
  getEmailPath,
  openState,
  getMailboxNames,
  showRecipients,
  onToggleStar,
  onToggleSeen,
  onRemove,
  deletesForever,
  onOpenMenu,
  onMove,
  openEmailId,
  onOpenDraft,
  onOpenTemplate: openTemplate,
  templateMailboxIds,
  templateActions = null,
  showImportant = true,
  labels = [],
  showActionRequired = false,
  isTouch = false,
  quickActions = DEFAULT_LIST_QUICK_ACTIONS,
  getEmailActions,
  onRunAction,
  screenSize,
  isHandheld,
  row,
  column
}: EmailCellProps): ReactElement | null {
  const { t, lang } = useI18n()
  const selection = useEmailSelectionContext()
  const navigate = useNavigate()
  const ensureEmailViewReady = useEmailViewReady()
  const isPhone = screenSize === 'mobile'
  const path = isEmailRow(row) ? getEmailPath(row.id) : ''
  const href = useHref(path)

  if (!isEmailRow(row) || !column) return null
  const email = row
  const { thread } = email
  // A conversation takes the state of all its emails. A template is never
  // unread, even one put in Templates without `$seen` (an admin task)
  const isUnread =
    templateActions === null && (thread?.isUnread ?? !hasKeyword(email, SEEN))
  const isStarred =
    templateActions === null &&
    (thread?.isStarred ?? hasKeyword(email, FLAGGED))
  const hasAttachment = thread?.hasAttachment ?? email.hasAttachment
  const isImportant = showImportant && isMarkedImportant(email)
  const isEvent = hasCalendarEvent(email)
  const isActionRequired = showActionRequired && hasKeyword(email, NEEDS_ACTION)
  // A table renders this component once per column: each part below is
  // built by the columns that show it only (a wide row has 4 cells)
  // As tmail-flutter (`LabelTagListWidget`): 3 tags on a wide row, 1 on a
  // compact one (a narrow table on a desktop too), the others behind "+N"
  const labelChipsOf = (): ReactElement | null => {
    // As tmail-flutter: a conversation row shows the labels of the email that
    // represents it. To show the union of its emails (issue #110), pass
    // `thread.members` here instead of `email`.
    const emailLabels = labelsOfEmail(labels, email)
    return emailLabels.length === 0 && !isActionRequired ? null : (
      <>
        {isActionRequired ? (
          <span className="u-flex-shrink-0 u-mr-half">
            <ActionRequiredTag maxLength={16} size="small" />
          </span>
        ) : null}
        <LabelChips
          labels={emailLabels}
          max={column.id === 'subject' ? 3 : 1}
          size="small"
          nowrap
          className="u-flex-shrink-0 u-mr-half"
        />
      </>
    )
  }
  // Its participants ("Alice, Bob, Me") rather than the last sender
  const correspondentsOf = (): string => {
    const names =
      thread !== null && !showRecipients
        ? thread.participants.join(', ')
        : formatAddressNames(showRecipients ? email.to : email.from)
    // As mail clients do for a draft without recipient: never a blank column
    return names !== ''
      ? names
      : t(showRecipients ? 'thread.row.noRecipient' : 'thread.row.noSender')
  }

  // Decorative: the name of the sender is the text next to it. The same
  // avatar as in the reading view
  const avatarAddress = (showRecipients ? email.to : email.from)?.[0] ?? null
  const avatarOf = (): ReactElement =>
    templateActions !== null ? (
      <TemplateAvatar
        size={
          column.id === 'select' || column.id === 'avatar'
            ? COMPACT_AVATAR_SIZE
            : TEMPLATE_MARK_SIZE
        }
        data-testid="email-list-item-avatar"
      />
    ) : (
      <GradientAvatar
        {...addressAvatar(avatarAddress)}
        size={
          column.id === 'select' || column.id === 'avatar'
            ? COMPACT_AVATAR_SIZE
            : ROW_AVATAR_SIZE
        }
        data-testid="email-list-item-avatar"
      />
    )
  // A toggle keeps its name: aria-pressed carries the state
  const starLabel = t('email.starred')
  const handleToggleStar = (): void => {
    onToggleStar(email)
  }
  const wideStarButton = (
    <IconAction
      label={starLabel}
      icon={isStarred ? Star : StarOutline}
      tone={isStarred ? 'starred' : 'default'}
      iconSize={16}
      aria-pressed={isStarred}
      onClick={handleToggleStar}
      data-testid="email-list-item-star"
    />
  )
  const isDraft = hasKeyword(email, DRAFT)
  const onOpenTemplate =
    openTemplate !== undefined &&
    (templateMailboxIds === undefined ||
      Object.keys(email.mailboxIds).some(id => templateMailboxIds.has(id)))
      ? openTemplate
      : undefined
  // Whether the email was answered or forwarded, an icon named by its tooltip
  const isAnswered = email.keywords[ANSWERED] === true
  const isForwarded = email.keywords[FORWARDED] === true
  const answeredLabel = isAnswered
    ? t(isForwarded ? 'email.repliedAndForwarded' : 'email.replied')
    : isForwarded
      ? t('email.forwardedState')
      : null
  const answeredState =
    answeredLabel === null ? null : (
      <Tooltip title={answeredLabel}>
        <span
          role="img"
          aria-label={answeredLabel}
          className="u-flex"
          data-testid="email-list-item-answered"
        >
          <Icon
            icon={isAnswered ? ReplyOutlineIcon : ForwardOutlineIcon}
            size={16}
            color={SECONDARY_ICON_COLOR}
            aria-hidden="true"
          />
        </span>
      </Tooltip>
    )
  const seenLabel = t(isUnread ? 'email.markAsRead' : 'email.markAsUnread')
  const handleToggleSeen = (): void => {
    onToggleSeen(email)
  }
  const seenButton = (
    <IconAction
      label={seenLabel}
      icon={isUnread ? EmailOpen : EmailNotification}
      onClick={handleToggleSeen}
      tone="icon"
      iconSize={16}
      size={ACTION_SIZE}
      data-testid="email-list-item-toggle-seen"
    />
  )
  const openItem = LIST_QUICK_ACTION_ITEMS['open-in-new-tab']
  const openLabel = t(openItem.label)
  // The email in a tab of its own, beside the list: same route as the row
  const handleOpenInNewTab = (): void => {
    window.open(href, '_blank', 'noopener,noreferrer')
  }
  const openButton =
    isDraft || onOpenTemplate ? null : (
      <IconAction
        label={openLabel}
        icon={openItem.icon}
        onClick={handleOpenInNewTab}
        tone="icon"
        iconSize={16}
        size={ACTION_SIZE}
        data-testid="email-list-item-open-in-new-tab"
      />
    )
  const moveItem = LIST_QUICK_ACTION_ITEMS.move
  const moveLabel = t(moveItem.label)
  const handleMove = (): void => {
    onMove(email)
  }
  const moveButton = (
    <IconAction
      label={moveLabel}
      icon={moveItem.icon}
      onClick={handleMove}
      tone="icon"
      iconSize={16}
      size={ACTION_SIZE}
      data-testid="email-list-item-move"
    />
  )
  const removeLabel = t(
    deletesForever
      ? 'emailActions.menu.deletePermanently'
      : 'emailActions.menu.moveToTrash'
  )
  const handleRemove = (): void => {
    onRemove(email)
  }
  const removeButton = (
    <IconAction
      label={removeLabel}
      icon={LIST_QUICK_ACTION_ITEMS.remove.icon}
      onClick={handleRemove}
      tone="icon"
      iconSize={16}
      size={ACTION_SIZE}
      data-testid="email-list-item-remove"
    />
  )
  const useTemplateButton =
    templateActions === null ? null : (
      <IconAction
        label={t('templates.row.use')}
        icon={Email}
        onClick={() => {
          templateActions.onUse(email)
        }}
        tone="icon"
        iconSize={16}
        size={ACTION_SIZE}
        data-testid="email-list-item-use-template"
      />
    )
  const editTemplateButton =
    templateActions === null ? null : (
      <IconAction
        label={t('templates.row.edit')}
        icon={Pen}
        onClick={() => {
          templateActions.onEdit(email)
        }}
        tone="icon"
        iconSize={16}
        size={ACTION_SIZE}
        data-testid="email-list-item-edit-template"
      />
    )
  // Compact rows have no hover actions: "Use template" ends their last line
  const compactUseTemplateButton =
    templateActions === null ? null : (
      <IconAction
        label={t('templates.row.use')}
        icon={Email}
        iconSize={16}
        onClick={() => {
          templateActions.onUse(email)
        }}
        data-testid="email-list-item-compact-use-template"
      />
    )
  const moreLabel = t('emailActions.menu.label')
  const handleOpenMenu = (event: MouseEvent<HTMLElement>): void => {
    onOpenMenu(email, event.currentTarget)
  }
  const moreButton = (
    <IconAction
      label={moreLabel}
      icon={MoreVerticalIcon}
      aria-haspopup="menu"
      onClick={handleOpenMenu}
      tone="icon"
      iconSize={16}
      size={ACTION_SIZE}
      data-testid="email-list-item-more"
    />
  )
  // A toggle keeps its name: aria-pressed carries the state. Run as the
  // menu does, on the emails the row acts on (the selection it is in)
  const hoverStarButton = (action: 'star' | 'unstar' | null): ReactElement => {
    const isPressed = action === null ? isStarred : action === 'unstar'
    return (
      <IconAction
        label={starLabel}
        icon={isPressed ? Star : StarOutline}
        aria-pressed={isPressed}
        onClick={() => {
          if (action === null) handleToggleStar()
          else onRunAction?.(email, action)
        }}
        tone="icon"
        iconSize={16}
        size={ACTION_SIZE}
        data-testid="email-list-item-hover-star"
      />
    )
  }
  // An action of the menus, as they name and draw it
  const menuActionButton = (
    id: EmailActionId,
    testId: string
  ): ReactElement => {
    const item = emailActionItem(id)
    return (
      <IconAction
        label={t(item.label)}
        icon={item.icon}
        onClick={() => {
          onRunAction?.(email, id)
        }}
        tone="icon"
        iconSize={16}
        size={ACTION_SIZE}
        data-testid={testId}
      />
    )
  }
  /**
   * The quick actions the row offers, in the order of the settings: the
   * ones its menu offers for the emails it acts on (folder, rights). Without
   * the actions of the menu, the ones of the row alone, and none of the
   * menus
   */
  const shownQuickActions = (): readonly ShownQuickAction[] => {
    const offered =
      onRunAction === undefined ? null : (getEmailActions?.(email) ?? null)
    const offers = (...ids: EmailActionId[]): boolean =>
      offered === null || ids.some(id => offered.has(id))
    const menuOffers = (id: EmailActionId): boolean => offered?.has(id) === true
    return quickActions.flatMap((id): ShownQuickAction[] => {
      switch (id) {
        case 'archive':
          return menuOffers('archive') ? [{ id, action: 'archive' }] : []
        case 'spam':
          if (menuOffers('not-spam')) return [{ id, action: 'not-spam' }]
          return menuOffers('mark-as-spam')
            ? [{ id, action: 'mark-as-spam' }]
            : []
        case 'label-as':
          return menuOffers('label-as') ? [{ id, action: 'label-as' }] : []
        case 'toggle-star':
          if (offered === null) return [{ id, action: null }]
          if (offered.has('unstar')) return [{ id, action: 'unstar' }]
          return offered.has('star') ? [{ id, action: 'star' }] : []
        // A draft or a template opens in the composer, not in a tab
        case 'open-in-new-tab':
          return openButton === null ? [] : [{ id, action: null }]
        case 'toggle-seen':
          return offers('mark-as-read', 'mark-as-unread')
            ? [{ id, action: null }]
            : []
        case 'move':
          return offers('move') ? [{ id, action: null }] : []
        case 'remove':
          return offers('move-to-trash', 'delete-permanently')
            ? [{ id, action: null }]
            : []
      }
    })
  }
  const quickButtonOf = (shown: ShownQuickAction): ReactElement | null => {
    switch (shown.id) {
      case 'archive':
      case 'spam':
      case 'label-as':
        return menuActionButton(shown.action, QUICK_ACTION_TEST_IDS[shown.id])
      case 'toggle-star':
        return hoverStarButton(shown.action)
      case 'open-in-new-tab':
        return openButton
      case 'toggle-seen':
        return seenButton
      case 'move':
        return moveButton
      case 'remove':
        return removeButton
    }
  }
  const isSelected = selection?.isSelected(email.id) ?? false
  const handleSelect = (event: MouseEvent<HTMLElement>): void => {
    selection?.toggle(email.id, event.shiftKey)
  }
  const checkbox =
    selection === null ? null : (
      <Checkbox
        checked={isSelected}
        onClick={handleSelect}
        size="small"
        slotProps={{
          input: {
            'aria-label': t('thread.selection.select', {
              subject: email.subject ?? ''
            })
          }
        }}
        data-testid="email-list-item-checkbox"
      />
    )
  const unreadDot = isUnread ? (
    <StatusDot label={t('email.unread')} data-testid="unread-status-icon" />
  ) : null
  // The frame stays when the email is read: the names line up
  const framedDot = (
    <StatusDot
      label={isUnread ? t('email.unread') : null}
      framed
      data-testid="unread-status-icon"
    />
  )
  // On a phone or a touch tablet a long press selects the row; while rows
  // are selected a tap selects or unselects one instead of opening it
  const isSelecting =
    selection !== null &&
    (selection.selected.length > 0 || selection.isAllInFolder)
  const handleLongPress =
    isHandheld && selection !== null
      ? (): void => {
          selection.toggle(email.id, false)
        }
      : undefined
  const handleNavigate = (): void => {
    if (isHandheld && isSelecting) {
      selection.toggle(email.id, false)
      return
    }
    if (templateActions !== null) {
      templateActions.onEdit(email)
      return
    }
    if (onOpenTemplate) {
      onOpenTemplate(email)
      return
    }
    if (onOpenDraft && hasKeyword(email, DRAFT)) {
      onOpenDraft(email)
      return
    }
    // The transition ends on the email, not on its skeleton
    void ensureEmailViewReady(email.id, email.threadId).then(isReady => {
      void navigate(path, {
        state: openState,
        viewTransition: isReady && prepareViewTransition('forward')
      })
    })
  }
  // A compact row spaces its marks and its date itself
  const wideDateOf = (isSpaced = true): ReactElement => (
    <RowDate
      isStrong={isUnread}
      isSpaced={isSpaced}
      data-testid="email-list-item-date"
    >
      <time
        dateTime={email.receivedAt}
        title={formatFullDate(email.receivedAt, lang)}
      >
        {formatListDate(email.receivedAt, lang)}
      </time>
    </RowDate>
  )
  const subject = (
    <HighlightedText
      text={email.subject ?? ''}
      snippet={email.snippet?.subject ?? null}
    />
  )
  const previewText = email.isUnavailable
    ? t('thread.unavailable')
    : email.preview
  const preview = (
    <HighlightedText
      text={previewText}
      snippet={email.snippet?.preview ?? null}
    />
  )
  const mailboxNamesOf = (): string | null => getMailboxNames?.(email) ?? null
  const threadSize = thread !== null && thread.count > 1 ? thread.count : null
  // As tmail-flutter: the folder of a search result in a pill
  const mailboxLabelOf = (): ReactElement | null => {
    const mailboxNames = mailboxNamesOf()
    return mailboxNames === null ? null : (
      <MailboxTag
        name={mailboxNames}
        label={t('search.inMailbox', { name: mailboxNames })}
        data-testid="email-list-item-mailbox"
      />
    )
  }
  // As tmail-flutter: an email carrying a calendar event shows a calendar
  // before the subject, and an email its sender set important an "i"; both
  // said in the name of the row link
  const subjectMarkOf = (
    icon: SubjectMarkProps['icon'],
    testId: string
  ): ReactElement => (
    <SubjectMark
      icon={icon}
      // 8 px before the subject, 4 in a compact row on a phone
      gap={screenSize === 'mobile' && column.id !== 'subject' ? 4 : 8}
      size={screenSize === 'mobile' ? 18 : 20}
      data-testid={testId}
    />
  )
  const eventMark = isEvent
    ? subjectMarkOf(CalendarToday, 'email-list-item-event-icon')
    : null
  const importantIcon = isImportant
    ? subjectMarkOf(InfoOutlined, 'important-flag-icon')
    : null

  // As tmail-flutter: 8 px after the folder, the date 8 px after it
  // 16 px in the line of a compact row, as the answered state
  const attachmentMark = (size: 16 | 20): ReactElement | null =>
    hasAttachment ? (
      // A compact row (16 px) spaces its marks itself, with its gap
      <span
        className={`u-flex u-flex-shrink-0${size === 20 ? ' u-ml-half' : ''}`}
      >
        <Icon
          icon={AttachmentIcon}
          size={size}
          color={SECONDARY_ICON_COLOR}
          role="img"
          aria-label={t('email.attachment')}
        />
      </span>
    ) : null

  switch (column.id as EmailColumnId) {
    case 'select':
      // The avatar, which selects the row
      return selection === null ? (
        avatarOf()
      ) : (
        <SelectableAvatar
          avatar={avatarOf()}
          checked={isSelected}
          isSelecting={isSelecting}
          onClick={handleSelect}
          label={t('thread.selection.select', { subject: email.subject ?? '' })}
          checkedLook={isHandheld ? 'round' : 'square'}
          data-testid="email-list-item-checkbox"
        />
      )
    // A compact row in a list wide enough for the checkbox of the wide rows:
    // the checkbox selects, the avatar is only an avatar
    case 'check':
      return checkbox
    case 'avatar':
      return <span className="u-flex u-flex-justify-center">{avatarOf()}</span>
    case 'lead':
      return templateActions !== null ? (
        // A template is neither starred nor unread: its mark instead
        <span className="u-flex u-flex-items-center">
          {checkbox}
          <RowStateSlot>{avatarOf()}</RowStateSlot>
        </span>
      ) : (
        <span className="u-flex u-flex-items-center">
          {checkbox}
          {wideStarButton}
          <RowStateSlot>{framedDot}</RowStateSlot>
        </span>
      )
    case 'sender':
      return (
        // The names take the ellipsis, the number of messages stays in view
        <RowSender
          avatar={avatarOf()}
          isStrong={isUnread}
          trailing={
            threadSize === null ? null : (
              <SecondaryText
                component="span"
                className="u-flex-shrink-0 u-ml-half"
                aria-hidden="true"
                data-testid="email-list-item-thread-count"
              >
                {`(${threadSize})`}
              </SecondaryText>
            )
          }
          data-testid="email-list-item-sender"
        >
          {correspondentsOf()}
        </RowSender>
      )
    case 'subject': {
      const mailboxNames = mailboxNamesOf()
      // Read before the subject: what the other cells show to the eye
      const context = [
        isUnread ? t('email.unread') : null,
        isStarred ? t('email.starred') : null,
        isImportant ? t('email.important') : null,
        isEvent ? t('calendar.eventMark') : null,
        templateActions !== null ? t('templates.row.name') : correspondentsOf(),
        threadSize === null
          ? null
          : t('thread.messageCount', { smart_count: threadSize })
      ].filter(part => part !== null && part !== '')
      return (
        <RowLink
          href={href}
          onNavigate={handleNavigate}
          current={email.id === openEmailId}
        >
          {context.length > 0 ? (
            <>
              <span className="u-visuallyhidden">{`${context.join(', ')},`}</span>{' '}
            </>
          ) : null}
          <RowLine
            isStrong={isUnread}
            // The labels first, then the state icons, then the subject
            start={labelChipsOf()}
            leading={
              answeredState === null &&
              eventMark === null &&
              importantIcon === null ? null : (
                <>
                  {answeredState === null ? null : (
                    <span className="u-flex u-flex-shrink-0 u-mr-half">
                      <RowStateSlot inLink>{answeredState}</RowStateSlot>
                    </span>
                  )}
                  {eventMark}
                  {importantIcon}
                </>
              )
            }
            primary={
              <span data-testid="email-list-item-subject">{subject}</span>
            }
            secondary={
              previewText.trim() === '' ? null : (
                <span data-testid="email-list-item-preview">{preview}</span>
              )
            }
            trailing={
              // As tmail-flutter: the preview stops before the date of the
              // row, and before the actions on hover (they run out of the
              // narrow cell of the date over this room)
              <RowHoverSpace
                gap={HOVER_DATE_GAP}
                // The quick actions of the row, then "More"
                hoverWidth={getHoverActionsRoom(
                  isTouch,
                  templateActions !== null ? 3 : shownQuickActions().length + 1
                )}
              >
                {mailboxNames === null ? null : (
                  <MailboxTag name={mailboxNames} label={mailboxNames} />
                )}
                {/* Kept without an attachment: the previews end in line */}
                <span className="u-flex u-flex-shrink-0 u-ml-half">
                  <RowStateSlot
                    size={20}
                    data-testid="email-list-item-attachment-room"
                  >
                    {hasAttachment ? (
                      <Icon
                        icon={AttachmentIcon}
                        size={20}
                        color={SECONDARY_ICON_COLOR}
                      />
                    ) : null}
                  </RowStateSlot>
                </span>
                <RowDate isStrong={isUnread}>
                  {formatListDate(email.receivedAt, lang)}
                </RowDate>
              </RowHoverSpace>
            }
          />
        </RowLink>
      )
    }
    case 'trailing':
      return (
        // Mounted once the row is hovered or focused: a list mounts its
        // rows without these buttons and their tooltips
        <RowHoverActions
          lazy
          replaces={
            <>
              {/* As tmail-flutter: the folder right before the attachment */}
              {mailboxLabelOf()}
              {attachmentMark(20)}
              {wideDateOf()}
            </>
          }
        >
          {templateActions !== null ? (
            <>
              {useTemplateButton}
              {editTemplateButton}
              {removeButton}
            </>
          ) : (
            <>
              {shownQuickActions().map(shown => (
                <Fragment key={shown.id}>{quickButtonOf(shown)}</Fragment>
              ))}
              {moreButton}
            </>
          )}
        </RowHoverActions>
      )
    case 'message': {
      // Read before the content of the link: what the other cells show
      const states = [
        isUnread ? t('email.unread') : null,
        isStarred ? t('email.starred') : null,
        isImportant ? t('email.important') : null,
        isEvent ? t('calendar.eventMark') : null
      ].filter(state => state !== null)
      // As tmail-flutter's compact tile: sender, marks and date then a
      // chevron; subject (the folder, the star); one line of preview. A
      // phone has no chevron, and the star toggle ends the preview line
      const link = (
        <RowLink
          href={href}
          onNavigate={handleNavigate}
          current={email.id === openEmailId}
          multiline
          onLongPress={handleLongPress}
        >
          {states.length > 0 ? (
            <>
              <span className="u-visuallyhidden">{`${states.join(', ')},`}</span>{' '}
            </>
          ) : null}
          <CompactRowLines
            isStrong={isUnread}
            // Said first in the name of the link: shown only
            marker={
              unreadDot === null ? null : (
                <span aria-hidden="true" className="u-flex">
                  {unreadDot}
                </span>
              )
            }
            sender={templateActions !== null ? subject : correspondentsOf()}
            senderCount={
              templateActions !== null || threadSize === null ? null : (
                <>
                  <span aria-hidden="true">{`(${threadSize})`}</span>
                  <span className="u-visuallyhidden">
                    {` ${t('thread.messageCount', { smart_count: threadSize })}`}
                  </span>
                </>
              )
            }
            senderEnd={
              // Words apart in the name of the link, which the flex row of
              // the marks does not draw
              <>
                {answeredState} {attachmentMark(16)} {wideDateOf(false)}
              </>
            }
            end={
              isPhone ? null : (
                <Icon
                  icon={Right}
                  size={16}
                  color={CHEVRON_ICON_COLOR}
                  aria-hidden="true"
                  className="u-flex-shrink-0"
                />
              )
            }
            subject={
              templateActions !== null ? (
                preview
              ) : (
                <>
                  {eventMark}
                  {importantIcon}
                  {subject}
                </>
              )
            }
            subjectEnd={
              <>
                {mailboxLabelOf()}
                {isStarred && !isPhone ? (
                  <Icon
                    icon={Star}
                    size={15}
                    color={FAVORITE_COLOR}
                    aria-hidden="true"
                    className="u-flex-shrink-0"
                  />
                ) : null}
              </>
            }
            preview={templateActions !== null ? null : preview}
            previewEnd={labelChipsOf()}
            subjectEndRoom={
              templateActions === null ? 0 : COMPACT_ROW_ASIDE_ROOM
            }
            previewEndRoom={
              isPhone && templateActions === null ? COMPACT_ROW_ASIDE_ROOM : 0
            }
            testIds={{
              sender: 'email-list-item-sender',
              senderCount: 'email-list-item-thread-count',
              subject: 'email-list-item-subject',
              preview: 'email-list-item-preview'
            }}
          />
        </RowLink>
      )
      if (compactUseTemplateButton !== null) {
        return (
          <CompactRowAside aside={compactUseTemplateButton}>
            {link}
          </CompactRowAside>
        )
      }
      return isPhone ? (
        <CompactRowAside aside={wideStarButton}>{link}</CompactRowAside>
      ) : (
        link
      )
    }
    default:
      return null
  }
}
