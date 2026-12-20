import {
  Icon,
  type IconProps,
  Forward,
  Reply,
  ReplyAll
} from '@linagora/twake-icons'
import {
  Checkbox,
  Divider,
  ListItemIcon,
  Menu,
  MenuItem,
  useMediaQuery,
  type PopoverPosition
} from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { ActionSheet } from '@/ds/ActionSheet/ActionSheet'
import { MenuItemLabel } from '@/ds/MenuItemLabel/MenuItemLabel'
import { MenuSubmenuItem } from '@/ds/MenuSubmenu/MenuSubmenu'
import { useComposer } from '@common/features/composer/ComposerProvider'
import type { ReplyAction } from '@common/features/composer/replyRecipients'
import type { EmailDetail } from '@common/features/email/queries'
import {
  useRunViewedEmailAction,
  useViewedEmailExtras
} from '@common/features/email/useRunViewedEmailAction'
import { REPLY_LABELS } from '@common/features/email/useReplyOptions'
import { isDraftsMailbox } from '@common/features/mailbox/mailboxTree'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useLabelActions } from '@common/features/labels/LabelActionsProvider'
import { labelDisplayName } from '@common/features/labels/labelDisplayName'
import { useLabels, useLabelsAvailable } from '@common/features/labels/queries'
import {
  isRestrictedDistributionLabel,
  useIsRestrictedEmail
} from '@common/features/labels/restrictedDistribution'
import { useI18n } from '@common/i18n/useI18n'

import {
  availableEmailActions,
  type EmailActionId,
  type EmailActionItem
} from './emailActionItems'
import type { TargetEmail } from './planEmailChanges'
import { useRunEmailAction } from './useRunEmailAction'

const REPLY_MENU_IDS: Record<ReplyAction, string> = {
  reply: 'reply',
  replyAll: 'reply-all',
  replyToList: 'reply-to-list',
  forward: 'forward'
}

/** The icons of the answers */
const REPLY_ICONS: Record<ReplyAction, IconProps['icon']> = {
  reply: Reply,
  replyAll: ReplyAll,
  replyToList: Reply,
  forward: Forward
}

/** tmail-flutter's order of the answers in a menu: Forward before Reply all */
const REPLY_MENU_ORDER: readonly ReplyAction[] = [
  'reply',
  'forward',
  'replyAll',
  'replyToList'
]

/** Where the menu opens: under a button or row, or at the mouse pointer */
export type EmailActionsMenuAnchor =
  { element: HTMLElement } | { position: PopoverPosition }

export interface EmailActionsMenuProps {
  /** Null when closed */
  anchor: EmailActionsMenuAnchor | null
  onClose: () => void
  emails: readonly TargetEmail[]
  /** The folder shown, null in search results */
  mailboxId: string | null
  /** Leaves out actions shown elsewhere (the buttons beside the menu) */
  exclude?: readonly EmailActionId[]
  /** After an action ran (e.g. to clear the selection) */
  onAction?: (id: EmailActionId) => void
  /**
   * The answers offered first, for one email: by default reply, forward
   * and reply all, none in Drafts; shown in tmail-flutter's order
   */
  replies?: readonly ReplyAction[]
  /**
   * The email the answers go to: by default the email when there is one; a
   * conversation row gives the email standing for it (its newest in the
   * folder, the one its conversation opens on)
   */
  answerEmailId?: string | null
  /**
   * The open email, when the menu is its "More" menu: adds the actions
   * that need all of it (Print, Download as EML, Unsubscribe)
   */
  detail?: EmailDetail
  /**
   * What the actions and labels take, `emails` by default: in a
   * conversation, a message and its copies
   */
  copies?: readonly TargetEmail[]
  /**
   * A sheet rising from the bottom edge instead of a popover, as the menus
   * of tmail-flutter on phones and tablets
   */
  asSheet?: boolean
  'data-testid'?: string
}

/**
 * The actions on one email or a selection, in a menu: from the ⋮ button of a
 * row, a right click or the context menu key on a row, the "More" button of
 * an open email or of the selection toolbar. Items are grouped as in
 * tmail-flutter; the menu closes before the action runs, giving the focus
 * back to what opened it.
 */
export function EmailActionsMenu({
  anchor,
  onClose,
  emails,
  mailboxId,
  exclude = [],
  onAction,
  replies,
  answerEmailId,
  detail,
  copies = emails,
  asSheet = false,
  'data-testid': testId = 'email-actions-menu'
}: EmailActionsMenuProps): ReactElement {
  const { t } = useI18n()
  const { data: mailboxes = [] } = useMailboxes()
  const canLabel = useLabelsAvailable()
  const runAction = useRunEmailAction()
  const runViewedAction = useRunViewedEmailAction()
  const viewedEmailExtras = useViewedEmailExtras()
  const { openComposer } = useComposer()
  const mailbox =
    mailboxes.find(candidate => candidate.id === mailboxId) ?? null
  const isRestricted = useIsRestrictedEmail()
  const single = emails.length === 1 ? emails[0] : undefined
  const answered = answerEmailId ?? single?.id ?? null
  // A restricted email is never forwarded: the one answered is judged on
  // its own keywords (a conversation row: its newest email); unknown, the
  // emails the menu acts on stand for it
  const answeredEmail =
    (detail?.id === answered ? detail : undefined) ??
    emails.find(email => email.id === answered)
  const isAnsweredRestricted =
    answeredEmail === undefined
      ? emails.some(isRestricted)
      : isRestricted(answeredEmail)
  const offered: readonly ReplyAction[] =
    anchor === null || answered === null
      ? []
      : (replies ??
        (mailbox !== null && isDraftsMailbox(mailbox)
          ? []
          : ['reply', 'forward', 'replyAll']))
  const answers = REPLY_MENU_ORDER.filter(
    action =>
      offered.includes(action) &&
      !(action === 'forward' && isAnsweredRestricted)
  )
  const items =
    anchor === null
      ? []
      : availableEmailActions(emails, mailbox, mailboxes, {
          canLabel,
          extras:
            detail !== undefined ? viewedEmailExtras(detail) : ['edit-as-new'],
          isRestricted,
          readStateOf: copies
        }).filter(item => !exclude.includes(item.id))

  const handleReply = (action: ReplyAction): void => {
    onClose()
    if (answered !== null)
      openComposer({ reply: { emailId: answered, action } })
  }

  const replyItems = answers.map(action => (
    <MenuItem
      key={action}
      onClick={() => {
        handleReply(action)
      }}
      data-testid={`email-action-${REPLY_MENU_IDS[action]}`}
    >
      <ListItemIcon>
        <Icon icon={REPLY_ICONS[action]} />
      </ListItemIcon>
      <MenuItemLabel label={t(REPLY_LABELS[action])} />
    </MenuItem>
  ))

  // As tmail-flutter with a pointer: "Label as" opens the labels beside it,
  // each one ticked when every email has it; a touch screen keeps the dialog
  const labelActions = useLabelActions()
  // The label of restricted distribution is the server's to put
  const labels = (useLabels().data?.list ?? []).filter(
    label => !isRestrictedDistributionLabel(label)
  )
  const canHover = useMediaQuery('(hover: hover) and (pointer: fine)')
  const hasLabelSubmenu = canHover && !asSheet
  const labelSubmenu = (item: EmailActionItem): ReactElement => (
    <MenuSubmenuItem
      key={item.id}
      label={t(item.label)}
      icon={<Icon icon={item.icon} />}
      menuLabel={t(item.label)}
      data-testid={`email-action-${item.id}`}
      submenuTestId="email-action-label-as-menu"
    >
      {[
        ...labels.map(label => {
          const isOn =
            copies.length > 0 &&
            copies.every(email => email.keywords[label.keyword] === true)
          return (
            <MenuItem
              key={label.id}
              role="menuitemcheckbox"
              aria-checked={isOn}
              onClick={() => {
                onClose()
                void labelActions
                  .toggle(label, !isOn, copies, mailboxId)
                  .then(done => {
                    if (done) onAction?.(item.id)
                  })
              }}
              data-testid="email-action-label-item"
            >
              {/* The item is the checkbox: this one only shows its state */}
              <ListItemIcon>
                <Checkbox
                  checked={isOn}
                  size="small"
                  tabIndex={-1}
                  disableRipple
                  aria-hidden="true"
                  slotProps={{ input: { tabIndex: -1 } }}
                />
              </ListItemIcon>
              <MenuItemLabel label={labelDisplayName(label, t)} />
            </MenuItem>
          )
        }),
        ...(labels.length > 0 ? [<Divider key="divider-labels" />] : []),
        <MenuItem
          key="create-label"
          onClick={() => {
            onClose()
            // As tmail-flutter: the label created goes on the emails
            labelActions.create({ emails: copies, mailboxId })
          }}
          data-testid="email-action-create-label"
        >
          <MenuItemLabel label={t('labels.form.createTitle')} />
        </MenuItem>
      ]}
    </MenuSubmenuItem>
  )

  const handleRun = (item: EmailActionItem): void => {
    onClose()
    let running: Promise<boolean>
    if (detail !== undefined) {
      running = runViewedAction(item.id, detail, mailboxId, copies)
    } else if (item.id === 'edit-as-new') {
      if (answered !== null) openComposer({ editAsNewEmailId: answered })
      running = Promise.resolve(false)
    } else {
      running = runAction(item.id, copies, mailboxId)
    }
    void running.then(done => {
      if (done) onAction?.(item.id)
    })
  }

  // An array, no Fragment: the menus read their children for the focus
  const entries = [
    ...replyItems,
    ...(replyItems.length > 0 && items.length > 0
      ? [<Divider key="divider-replies" />]
      : []),
    ...items.flatMap((item, index) => {
      const menuItem =
        item.id === 'label-as' && hasLabelSubmenu ? (
          labelSubmenu(item)
        ) : (
          <MenuItem
            key={item.id}
            onClick={() => {
              handleRun(item)
            }}
            data-testid={`email-action-${item.id}`}
          >
            <ListItemIcon>
              <Icon icon={item.icon} />
            </ListItemIcon>
            <MenuItemLabel
              label={t(item.label)}
              color={item.isDestructive ? 'error.dark' : 'inherit'}
            />
          </MenuItem>
        )
      return index > 0 && items[index - 1]?.group !== item.group
        ? [<Divider key={`divider-${item.id}`} />, menuItem]
        : [menuItem]
    })
  ]

  if (asSheet) {
    return (
      <ActionSheet
        open={anchor !== null}
        onClose={onClose}
        label={t('emailActions.menu.label')}
        data-testid={testId}
      >
        {entries}
      </ActionSheet>
    )
  }

  return (
    <Menu
      open={anchor !== null}
      onClose={onClose}
      // The labels of "Label as" are beside it, outside the menu
      disableEnforceFocus={hasLabelSubmenu}
      {...(anchor !== null && 'position' in anchor
        ? { anchorReference: 'anchorPosition', anchorPosition: anchor.position }
        : { anchorEl: anchor?.element ?? null })}
      slotProps={{ list: { 'aria-label': t('emailActions.menu.label') } }}
      data-testid={testId}
    >
      {entries}
    </Menu>
  )
}
