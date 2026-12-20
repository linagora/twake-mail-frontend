import {
  Archive,
  FolderOutlined,
  Reply,
  Star,
  StarOutline,
  Trash,
  Icon
} from '@linagora/twake-icons'
import { Box, IconButton, Tooltip } from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'

import { FAVORITE_COLOR } from '@/ds/IconAction/IconAction'
import { MoreVerticalIcon } from '@/ds/ListIcons/ListIcons'
import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import {
  availableEmailActions,
  type EmailActionId
} from '@common/features/emailActions/emailActionItems'
import { EmailActionsMenu } from '@common/features/emailActions/EmailActionsMenu'
import type { TargetEmail } from '@common/features/emailActions/planEmailChanges'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useLabelsAvailable } from '@common/features/labels/queries'
import { useIsRestrictedEmail } from '@common/features/labels/restrictedDistribution'
import { useI18n } from '@common/i18n/useI18n'

import { FLAGGED, hasKeyword } from './keywords'
import type { EmailDetail } from './queries'
import { useReplyOptions } from './useReplyOptions'
import {
  useRunViewedEmailAction,
  useViewedEmailExtras
} from './useRunViewedEmailAction'

/**
 * The actions shown as buttons, from the tablet size, between "Reply" and
 * "More" (the star and the delete button are the same in both): "Move" for
 * an email, "Archive" for a message of a conversation
 */
const MOVES: Record<EmailViewActionsVariant, EmailActionId> = {
  email: 'move',
  // As tmail-flutter's header, on every message
  message: 'move'
}

/** The delete button: the folder offers one of these, never both */
const DELETIONS: readonly EmailActionId[] = [
  'move-to-trash',
  'delete-permanently'
]

/** An open email, or an expanded message of a conversation */
export type EmailViewActionsVariant = 'email' | 'message'

export interface EmailViewActionsProps {
  email: EmailDetail
  /** The folder the email is open from, null from search results */
  mailboxId: string | null
  /** After an action changed the email: the single view closes on unread */
  onAction: (id: EmailActionId) => void
  /** Fewer buttons for a message of a conversation */
  variant?: EmailViewActionsVariant
  /**
   * Names the group of actions, e.g. with the sender and date of a message
   * among others
   */
  label?: string
  /**
   * What the actions take: in a conversation, the message and its copies;
   * the email alone by default
   */
  copies?: readonly TargetEmail[]
}

/**
 * The actions of an open email, in its header, or of a message of a
 * conversation: reply, move, star and delete as
 * icon buttons (the star and "More" only on phones), and every action in
 * "More". An email leaving the folder closes the view
 * (`useEmailViewShortcuts`).
 */
export function EmailViewActions({
  email,
  mailboxId,
  onAction,
  variant = 'email',
  label,
  copies
}: EmailViewActionsProps): ReactElement {
  const { t } = useI18n()
  const screenSize = useScreenSize()
  const isPhone = screenSize === 'mobile'
  // As tmail-flutter's messages of a conversation: "Reply" and "More"
  // below the desktop size, move, star and delete between them on desktops
  const isMessageCompact = variant === 'message' && screenSize !== 'desktop'
  const showsReply = variant === 'message' || !isPhone
  const showsShortcuts = !isPhone && !isMessageCompact
  const { data: mailboxes = [] } = useMailboxes()
  const canLabel = useLabelsAvailable()
  const runAction = useRunViewedEmailAction()
  const viewedEmailExtras = useViewedEmailExtras()
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null)
  const replies = useReplyOptions(email)
  const isRestricted = useIsRestrictedEmail()
  const mailbox =
    mailboxes.find(candidate => candidate.id === mailboxId) ?? null
  const items = availableEmailActions([email], mailbox, mailboxes, {
    canLabel,
    extras: viewedEmailExtras(email),
    isRestricted
  })
  const move = items.find(item => item.id === MOVES[variant])
  const deletion = items.find(item => DELETIONS.includes(item.id))
  const isStarred = hasKeyword(email, FLAGGED)
  // A toggle keeps its name: aria-pressed carries the state
  const starLabel = t('email.starred')
  const moreLabel = t('emailActions.menu.more')
  const replyLabel = t('emailActions.reply.reply')
  // Phones keep larger touch targets
  const buttonSize = isPhone ? 'medium' : 'small'

  const handleRun = (id: EmailActionId): void => {
    void runAction(id, email, mailboxId, copies).then(done => {
      if (done) onAction(id)
    })
  }

  return (
    <Box
      role={label === undefined ? undefined : 'group'}
      aria-label={label}
      className="u-flex u-flex-items-center u-flex-justify-end"
      data-testid="email-view-actions"
    >
      {!showsReply || replies.actions.length === 0 ? null : (
        <Tooltip title={replyLabel} disableInteractive>
          <IconButton
            size={buttonSize}
            aria-label={replyLabel}
            onClick={() => {
              replies.open('reply')
            }}
            data-testid="email-view-action-reply"
          >
            <Icon icon={Reply} />
          </IconButton>
        </Tooltip>
      )}
      {!showsShortcuts || move === undefined ? null : (
        <Tooltip title={t(move.label)} disableInteractive>
          <IconButton
            size={buttonSize}
            aria-label={t(move.label)}
            onClick={() => {
              handleRun(move.id)
            }}
            data-testid={`email-view-action-${move.id}`}
          >
            <Icon icon={move.id === 'move' ? FolderOutlined : Archive} />
          </IconButton>
        </Tooltip>
      )}
      {isMessageCompact ? null : (
        <Tooltip title={starLabel} disableInteractive>
          <IconButton
            size={buttonSize}
            aria-label={starLabel}
            aria-pressed={isStarred}
            onClick={() => {
              handleRun(isStarred ? 'unstar' : 'star')
            }}
            data-testid="email-view-star-button"
          >
            {isStarred ? (
              <Icon icon={Star} color={FAVORITE_COLOR} />
            ) : (
              <Icon icon={StarOutline} />
            )}
          </IconButton>
        </Tooltip>
      )}
      {!showsShortcuts || deletion === undefined ? null : (
        <Tooltip title={t(deletion.label)} disableInteractive>
          <IconButton
            size={buttonSize}
            aria-label={t(deletion.label)}
            onClick={() => {
              handleRun(deletion.id)
            }}
            data-testid={`email-view-action-${deletion.id}`}
          >
            <Icon icon={Trash} />
          </IconButton>
        </Tooltip>
      )}
      <Tooltip title={moreLabel} disableInteractive>
        <IconButton
          size={buttonSize}
          aria-label={moreLabel}
          aria-haspopup="menu"
          aria-expanded={menuAnchor !== null}
          onClick={event => {
            setMenuAnchor(event.currentTarget)
          }}
          data-testid="email-view-more-button"
        >
          <Icon icon={MoreVerticalIcon} />
        </IconButton>
      </Tooltip>
      <EmailActionsMenu
        anchor={menuAnchor === null ? null : { element: menuAnchor }}
        onClose={() => {
          setMenuAnchor(null)
        }}
        emails={[email]}
        copies={copies}
        mailboxId={mailboxId}
        onAction={onAction}
        replies={replies.actions}
        detail={email}
        data-testid="email-view-menu"
      />
    </Box>
  )
}
