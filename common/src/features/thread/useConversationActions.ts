import {
  Archive,
  Email,
  EmailOpen,
  Spam,
  Star,
  StarOutline,
  Trash
} from '@linagora/twake-icons'

import { NotSpam } from '@/ds/FlutterIcons/FlutterIcons'
import { FLAGGED, hasKeyword, SEEN } from '@common/features/email/keywords'
import {
  availableEmailActions,
  emailActionItem
} from '@common/features/emailActions/emailActionItems'
import {
  useEmailActions,
  type EmailActionName
} from '@common/features/emailActions/useEmailActions'
import {
  deletesForever,
  useRemoveEmails
} from '@common/features/emailActions/useRemoveEmails'
import { useRunEmailAction } from '@common/features/emailActions/useRunEmailAction'
import { useLabelsAvailable } from '@common/features/labels/queries'
import type { MailboxSummary } from '@common/features/mailbox/queries'
import type { ShortcutBindings } from '@common/features/shortcuts/ShortcutsProvider'
import { useI18n } from '@common/i18n/useI18n'

import type { ConversationMenuItem } from './ConversationMenu'
import type { EmailListItemData } from './queries'

export interface ConversationActionsOptions {
  /** The messages the conversation shows: its side */
  emails: readonly EmailListItemData[]
  /**
   * The messages a move takes: those of the folder (useEmailActions);
   * out of a folder, all but those the user sent and the drafts
   */
  movedEmails: readonly EmailListItemData[]
  /** The folder it is open from, null out of a folder */
  mailboxId: string | null
  /** That folder, null out of a folder or before the folders load */
  mailbox: MailboxSummary | null
  mailboxes: readonly MailboxSummary[]
  /** Some of its messages are in a team mailbox: no Archive nor Spam */
  isTeam: boolean
  /**
   * Back to the list once moved, not again when its messages leave the
   * folder
   */
  onLeave: () => void
  /** The same, unless its messages leaving the folder already took it back */
  onLeaveUnlessGone: () => void
  onBack: () => void
  /** Collapses every message (marked unread, they are left to read again) */
  onCollapseAll: () => void
}

export interface ConversationActions {
  /** The items of the "More" menu of the conversation */
  menuItems: ConversationMenuItem[]
  /** The same actions, by their single-key shortcuts */
  shortcuts: ShortcutBindings
}

/**
 * The actions on an open conversation, for its menu and its shortcuts, so
 * that both act on the same messages: read, star and labels on every
 * message of its side (tmail-flutter ADR 0068); the moves (archive, trash,
 * move, spam) on `movedEmails`, those of the folder (`inStartFolder`), out
 * of a folder without the sent ones and the drafts (`withoutSentAndDrafts`).
 * With the toasts, undo and retry of the email actions.
 */
export function useConversationActions({
  emails,
  movedEmails,
  mailboxId,
  mailbox,
  mailboxes,
  isTeam,
  onLeave,
  onLeaveUnlessGone,
  onBack,
  onCollapseAll
}: ConversationActionsOptions): ConversationActions {
  const { t } = useI18n()
  const { run } = useEmailActions()
  const runAction = useRunEmailAction()
  const removeEmails = useRemoveEmails()
  const canLabel = useLabelsAvailable()
  const isRead = emails.every(email => hasKeyword(email, SEEN))
  // Starred when one of its messages is, as its row in the list: `s` and
  // the menu then take the star off all of them
  const isStarred = emails.some(email => hasKeyword(email, FLAGGED))

  const runOnAll = (action: EmailActionName): void => {
    void run({ action, emails, mailboxId: null })
  }

  // Marked unread, it collapses, as in tmail-flutter: the messages are left
  // to read again
  const markAsUnread = (): void => {
    onCollapseAll()
    runOnAll('markAsUnread')
  }
  const handleToggleRead = (): void => {
    if (isRead) {
      markAsUnread()
    } else {
      runOnAll('markAsRead')
    }
  }
  const handleToggleStar = (): void => {
    runOnAll(isStarred ? 'unstar' : 'star')
  }

  // The conversation leaves the folder: back to the list
  const handleMove = (action: EmailActionName) => (): void => {
    void run({ action, emails: movedEmails, mailboxId })
    onLeave()
  }
  // Once a folder is picked: the picker closed without one, it stays
  const handleMoveTo = (): void => {
    void runAction('move', movedEmails, mailboxId).then(isMoved => {
      if (isMoved) onLeaveUnlessGone()
    })
  }
  const handleLabels = (): void => {
    void runAction('label-as', emails, null)
  }
  // Once deleted, the conversation is gone: ConversationView goes back
  const handleDeleteForever = (): void => {
    void removeEmails(emails, mailboxId)
  }

  // In the folder it is shown from, as the menus of a message: out of Spam
  // there, deleted forever in Trash, Spam and Drafts (with a confirmation),
  // to Spam from neither Spam nor Drafts. Team mailboxes have neither
  // Archive nor Spam: a shared email does not go to the personal folders of
  // a member. Their Trash is the one of their team mailbox (useEmailActions).
  // Move and labels when the rights of the folders allow them
  const role = mailbox?.role ?? null
  const isSpam = role === 'junk'
  const allowed = availableEmailActions(movedEmails, mailbox, mailboxes, {
    canLabel
  }).map(item => item.id)
  const archive: ConversationMenuItem | null = isTeam
    ? null
    : {
        id: 'archive',
        label: t('thread.archive'),
        icon: Archive,
        onSelect: handleMove('archive'),
        'data-testid': 'conversation-archive'
      }
  const trash: ConversationMenuItem = deletesForever(mailbox)
    ? {
        id: 'delete-permanently',
        label: t('thread.deletePermanently'),
        icon: Trash,
        onSelect: handleDeleteForever,
        'data-testid': 'conversation-delete-permanently'
      }
    : {
        id: 'moveToTrash',
        label: t('thread.moveToTrash'),
        icon: Trash,
        onSelect: handleMove('moveToTrash'),
        'data-testid': 'conversation-move-to-trash'
      }
  const toggleRead: ConversationMenuItem = {
    id: 'toggle-seen',
    label: t(isRead ? 'email.markAsUnread' : 'email.markAsRead'),
    icon: isRead ? Email : EmailOpen,
    onSelect: handleToggleRead,
    'data-testid': 'conversation-toggle-seen'
  }
  const toggleStar: ConversationMenuItem = {
    id: 'toggle-star',
    label: t(isStarred ? 'email.unstar' : 'email.star'),
    icon: isStarred ? Star : StarOutline,
    onSelect: handleToggleStar,
    'data-testid': 'conversation-toggle-star'
  }

  const menuItems: ConversationMenuItem[] = [
    toggleRead,
    toggleStar,
    ...(isSpam
      ? [
          {
            id: 'not-spam',
            label: t('thread.notSpam'),
            icon: NotSpam,
            onSelect: handleMove('markAsNotSpam'),
            'data-testid': 'conversation-not-spam'
          }
        ]
      : []),
    ...(archive === null ? [] : [archive]),
    trash,
    ...(allowed.includes('move')
      ? [
          {
            id: 'move',
            label: t('thread.moveTo'),
            icon: emailActionItem('move').icon,
            onSelect: handleMoveTo,
            'data-testid': 'conversation-move'
          }
        ]
      : []),
    ...(allowed.includes('label-as')
      ? [
          {
            id: 'label-as',
            label: t('labels.labelAs'),
            icon: emailActionItem('label-as').icon,
            onSelect: handleLabels,
            'data-testid': 'conversation-label-as'
          }
        ]
      : []),
    ...(isTeam || isSpam || role === 'drafts'
      ? []
      : [
          {
            id: 'markAsSpam',
            label: t('thread.markAsSpam'),
            icon: Spam,
            onSelect: handleMove('markAsSpam'),
            'data-testid': 'conversation-mark-as-spam'
          }
        ])
  ]

  // As the shortcuts of an open email, on the conversation; `u`, as
  // tmail-flutter, closes it once marked unread
  const shortcuts: ShortcutBindings = {
    ...(archive === null ? {} : { e: archive.onSelect }),
    '#': trash.onSelect,
    s: handleToggleStar,
    q: () => {
      runOnAll('markAsRead')
    },
    u: () => {
      markAsUnread()
      onBack()
    }
  }

  return { menuItems, shortcuts }
}
