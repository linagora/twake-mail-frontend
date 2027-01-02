import {
  Icon,
  Moveto,
  Reply,
  Star,
  StarOutline,
  Trash
} from '@linagora/twake-icons'
import { IconButton, Tooltip } from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'

import { FAVORITE_COLOR } from '@/ds/IconAction/IconAction'
import { MoreVerticalIcon } from '@/ds/ListIcons/ListIcons'
import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { FLAGGED, hasKeyword } from '@common/features/email/keywords'
import { messageMailboxId } from '@common/features/email/messageMailbox'
import {
  availableEmailActions,
  type EmailActionId
} from '@common/features/emailActions/emailActionItems'
import { EmailActionsMenu } from '@common/features/emailActions/EmailActionsMenu'
import type { TargetEmail } from '@common/features/emailActions/planEmailChanges'
import { useRunEmailAction } from '@common/features/emailActions/useRunEmailAction'
import { useComposer } from '@common/features/composer/ComposerProvider'
import { useLabelsAvailable } from '@common/features/labels/queries'
import { useIsRestrictedEmail } from '@common/features/labels/restrictedDistribution'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useI18n } from '@common/i18n/useI18n'

import type { EmailListItemData } from './queries'

export interface CollapsedMessageActionsProps {
  email: EmailListItemData
  /** The folder the conversation is open from, null from search results */
  openedMailboxId: string | null
  /** After an action of the message changed it */
  onAction: (id: EmailActionId) => void
  /** Names the group, e.g. with the sender and date of the message */
  label: string
  /**
   * The message is expanded and loading: the actions of an expanded one;
   * else "Reply" alone, as tmail-flutter's collapsed messages
   */
  isExpanded?: boolean
  /** What the actions take: the message and its copies, the message by default */
  copies?: readonly TargetEmail[]
}

/**
 * The actions of a message of a conversation that is not expanded, in its
 * row: "Reply" alone, as tmail-flutter's (and the actions of an expanded
 * message while it loads). The message is not loaded
 * in full: what a list row knows of it is enough for them, so the actions
 * that need all of it (Print, Download as EML, Unsubscribe) wait for it to be
 * expanded.
 */
export function CollapsedMessageActions({
  email,
  openedMailboxId,
  onAction,
  label,
  isExpanded = false,
  copies = [email]
}: CollapsedMessageActionsProps): ReactElement {
  const { t } = useI18n()
  // As tmail-flutter: move, star and delete on an expanded message of a
  // desktop, "More" on any expanded message
  const screenSize = useScreenSize()
  const showsShortcuts = isExpanded && screenSize === 'desktop'
  // The buttons of an expanded message: phones keep larger touch targets
  const buttonSize = screenSize === 'mobile' ? 'medium' : 'small'
  const { data: mailboxes = [] } = useMailboxes()
  const canLabel = useLabelsAvailable()
  const isRestricted = useIsRestrictedEmail()
  const runAction = useRunEmailAction()
  const { openComposer } = useComposer()
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null)
  const mailboxId = messageMailboxId(email, openedMailboxId, mailboxes)
  const mailbox =
    mailboxes.find(candidate => candidate.id === mailboxId) ?? null
  const items = availableEmailActions([email], mailbox, mailboxes, {
    canLabel,
    extras: ['edit-as-new'],
    isRestricted
  })
  const move = items.find(item => item.id === 'move')
  const deletion = items.find(
    item => item.id === 'move-to-trash' || item.id === 'delete-permanently'
  )
  const isStarred = hasKeyword(email, FLAGGED)
  // A toggle keeps its name: aria-pressed carries the state
  const starLabel = t('email.starred')
  const moreLabel = t('emailActions.menu.more')
  const replyLabel = t('emailActions.reply.reply')

  const handleRun = (id: EmailActionId): void => {
    void runAction(id, copies, mailboxId).then(done => {
      if (done) onAction(id)
    })
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="u-flex u-flex-items-center"
      data-testid="conversation-message-row-actions"
    >
      <Tooltip title={replyLabel} disableInteractive>
        <IconButton
          size={buttonSize}
          aria-label={replyLabel}
          onClick={() => {
            openComposer({ reply: { emailId: email.id, action: 'reply' } })
          }}
          data-testid="email-view-action-reply"
        >
          <Icon icon={Reply} />
        </IconButton>
      </Tooltip>
      {!showsShortcuts || move === undefined ? null : (
        <Tooltip title={t(move.label)} disableInteractive>
          <IconButton
            size={buttonSize}
            aria-label={t(move.label)}
            onClick={() => {
              handleRun(move.id)
            }}
            data-testid="email-view-action-move"
          >
            <Icon icon={Moveto} />
          </IconButton>
        </Tooltip>
      )}
      {showsShortcuts ? (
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
      ) : null}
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
      {isExpanded ? (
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
      ) : null}
      <EmailActionsMenu
        anchor={menuAnchor === null ? null : { element: menuAnchor }}
        onClose={() => {
          setMenuAnchor(null)
        }}
        emails={[email]}
        copies={copies}
        mailboxId={mailboxId}
        onAction={onAction}
        data-testid="email-view-menu"
      />
    </div>
  )
}
