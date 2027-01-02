import {
  Archive,
  Email,
  EmailOpen,
  Spam,
  Star,
  StarOutline,
  Trash
} from '@linagora/twake-icons'
import { Box } from '@linagora/twake-mui'
import { useQuery } from '@tanstack/react-query'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement
} from 'react'

import { NotSpam } from '@/ds/FlutterIcons/FlutterIcons'
import { EmailSubject } from '@/ds/EmailSubject/EmailSubject'
import { EmailSubjectBar } from '@/ds/EmailSubject/EmailSubjectBar'
import { MessageThread } from '@/ds/MessageThread/MessageThread'
import { MessageThreadGap } from '@/ds/MessageThread/MessageThreadGap'
import { SecondaryText } from '@/ds/SecondaryText/SecondaryText'
import { ReadingPane } from '@/ds/ReadingPane/ReadingPane'
import { useDocumentTitle } from '@common/app/DocumentTitleProvider'
import { formatAddressName } from '@common/features/email/addresses'
import { ReadingErrorView } from '@common/features/email/ReadingErrorView'
import { ReadingLoadingView } from '@common/features/email/ReadingLoadingView'
import { ReadingNotFoundView } from '@common/features/email/ReadingNotFoundView'
import { ReadingToolbar } from '@common/features/email/ReadingToolbar'
import type { EmailViewNavigation } from '@common/features/email/useEmailViewShortcuts'
import { FLAGGED, hasKeyword, SEEN } from '@common/features/email/keywords'
import {
  findMailboxIdByRole,
  findTeamHomeId
} from '@common/features/mailbox/mailboxTree'
import type { MailboxSummary } from '@common/features/mailbox/queries'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import type { EmailActionId } from '@common/features/emailActions/emailActionItems'
import {
  useEmailActions,
  type EmailActionName
} from '@common/features/emailActions/useEmailActions'
import {
  deletesForever,
  useRemoveEmails
} from '@common/features/emailActions/useRemoveEmails'
import { EmailLabels } from '@common/features/labels/EmailLabels'
import { useSpaceScrollRef } from '@common/features/teamMailboxEmbed/SpaceScrollContext'
import { useTeamMailboxRoot } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import { hasTeamFolder } from '@common/features/teamMailboxEmbed/teamMailbox'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { ConversationMenu, type ConversationMenuItem } from './ConversationMenu'
import { ConversationMessage } from './ConversationMessage'
import { ConversationReplyBar } from './ConversationReplyBar'
import { pickTargetMessageId } from './conversationTarget'
import {
  conversationSlots,
  initiallyExpanded,
  initiallyShown,
  revealedOfGap
} from './conversationWindow'
import { conversationQueryOptions, type EmailListItemData } from './queries'
import {
  getFolderSides,
  getTeamMailboxIds,
  isOwnSentCopy,
  isReceivedFromOthers,
  oneCopyPerMessage,
  onSide,
  sideOfEmail,
  withCopies,
  withoutSentAndDrafts,
  withoutTeamCopies
} from './threadSummary'

const NO_NAVIGATION: EmailViewNavigation = {
  openPrevious: null,
  openNext: null
}

interface ConversationContentProps {
  /** The messages shown: one copy of a mail delivered several times */
  emails: EmailListItemData[]
  /** The messages and all their copies: what the actions take */
  copies: EmailListItemData[]
  /**
   * The messages a move of the conversation takes: its messages of the
   * folder (useEmailActions); out of a folder, all but those the user sent
   * and the drafts, which stay in Sent and Drafts
   */
  movedEmails: EmailListItemData[]
  openedId: string
  /**
   * All the messages the server gave, before filtering: one shown later
   * (once the folders load) was already there, it did not arrive since
   */
  loadedIds: readonly string[]
  /** The folder it is open from, null from search results */
  mailboxId: string | null
  /** That folder, null from search results or before the folders load */
  mailbox: MailboxSummary | null
  /** Opened from the row of a list, not from a result or a link */
  fromList: boolean
  /** The Sent mailbox and the address of the user: their own are not news */
  sentId: string | null
  ownAddress: string
  /** Some of its messages are in a team mailbox: no Archive nor Spam */
  isTeam: boolean
  onBack: () => void
  navigation?: EmailViewNavigation
}

function ConversationContent({
  emails,
  copies,
  movedEmails,
  openedId,
  loadedIds,
  mailboxId,
  mailbox,
  fromList,
  sentId,
  ownAddress,
  isTeam,
  onBack,
  navigation = NO_NAVIGATION
}: ConversationContentProps): ReactElement {
  const { t } = useI18n()
  const spaceScrollRef = useSpaceScrollRef()
  const [expanded, setExpanded] = useState(() =>
    initiallyExpanded(emails, openedId)
  )
  // The messages there when it opened, shown or not: the others arrived since
  const [initialIds] = useState(
    () => new Set([...loadedIds, ...emails.map(email => email.id)])
  )
  // The message the conversation opens on: scrolled to, focused
  const [targetId] = useState(() =>
    pickTargetMessageId(emails, openedId, fromList)
  )
  // The messages shown: those of the window it opened with, those shown
  // since from its gaps, and those arrived since; a long conversation does
  // not mount them all (#1446)
  const [shownIds, setShownIds] = useState(() =>
    initiallyShown(emails, [...expanded, targetId])
  )
  // The messages already there that the window was laid over; one shown
  // later (the folders loaded after a failure, a message moved back) lays
  // it over again, instead of mounting them all
  const [windowedIds, setWindowedIds] = useState(
    () => new Set(emails.map(email => email.id))
  )
  if (
    emails.some(email => initialIds.has(email.id) && !windowedIds.has(email.id))
  ) {
    setWindowedIds(new Set([...windowedIds, ...emails.map(email => email.id)]))
    setShownIds(current => new Set([...current, ...initiallyShown(emails, [])]))
  }
  // The first message a gap showed, focused once mounted
  const [revealedId, setRevealedId] = useState<string | null>(null)
  const isShown = (emailId: string): boolean =>
    shownIds.has(emailId) || !initialIds.has(emailId)
  const handleReveal = (ids: readonly string[]) => (): void => {
    const revealed = revealedOfGap(ids)
    setShownIds(current => new Set([...current, ...revealed]))
    setRevealedId(revealed[0] ?? null)
  }
  // Read with the header of the target: the subject and the count, not the labels
  const headerId = useId()
  const subjectId = `${headerId}-subject`
  const countId = `${headerId}-count`
  const subjectRef = useRef<HTMLHeadingElement>(null)
  const { run } = useEmailActions()
  const removeEmails = useRemoveEmails()
  const subject = emails[emails.length - 1]?.subject ?? ''
  const isSingle = emails.length === 1
  useDocumentTitle(subject)
  // Announced: the messages received since, not the replies the user sent
  const arrived = emails.filter(
    email =>
      !initialIds.has(email.id) &&
      isReceivedFromOthers(email, sentId, ownAddress)
  )
  const lastArrived = arrived[arrived.length - 1] ?? null
  const isRead = copies.every(email => hasKeyword(email, SEEN))
  const isStarred = copies.every(email => hasKeyword(email, FLAGGED))

  // The unread messages are expanded, hence read: in one request. The ref
  // keeps the effect, run twice in development, from sending it twice
  const hasMarkedRef = useRef(false)
  useEffect(() => {
    if (hasMarkedRef.current) return
    hasMarkedRef.current = true
    const unread = withCopies(
      emails.filter(email => expanded.has(email.id)),
      copies
    ).filter(email => !hasKeyword(email, SEEN))
    if (unread.length > 0) {
      void run({
        action: 'markAsRead',
        emails: unread,
        mailboxId: null,
        silent: true
      })
    }
    // Once, when the conversation opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Once none of its messages is left in the folder (moved by the actions of
  // a message, or by another client), back to the list; a message moved to
  // a folder of the same side stays in the conversation, one moved to
  // another side (Trash, Spam) leaves it
  const isInMailbox =
    mailboxId === null || copies.some(email => mailboxId in email.mailboxIds)
  const wasInMailboxRef = useRef(isInMailbox)
  useEffect(() => {
    if (isInMailbox) {
      wasInMailboxRef.current = true
    } else if (wasInMailboxRef.current) {
      wasInMailboxRef.current = false
      onBack()
    }
  }, [isInMailbox, onBack])

  const handleToggle = (emailId: string): void => {
    const email = emails.find(candidate => candidate.id === emailId)
    // Expanding an unread message reads it, and its copies
    const unread =
      email === undefined || expanded.has(emailId)
        ? []
        : withCopies([email], copies).filter(copy => !hasKeyword(copy, SEEN))
    if (unread.length > 0) {
      void run({
        action: 'markAsRead',
        emails: unread,
        mailboxId: null,
        silent: true
      })
    }
    setExpanded(current => {
      const next = new Set(current)
      if (next.has(emailId)) {
        next.delete(emailId)
      } else {
        next.add(emailId)
      }
      return next
    })
  }

  const handleFocusSubject = (): void => {
    subjectRef.current?.focus()
  }

  // A message marked unread collapses, as the conversation does; a message
  // deleted forever leaves it, the focus goes back to the subject
  const handleMessageAction = (emailId: string, id: EmailActionId): void => {
    if (id === 'mark-as-unread') {
      setExpanded(current => {
        const next = new Set(current)
        next.delete(emailId)
        return next
      })
    }
    if (id === 'delete-permanently') handleFocusSubject()
  }

  // The actions apply to every message the conversation shows, its side
  // (tmail-flutter ADR 0068), and their copies, with the toasts, undo and
  // retry of the email actions
  const runOnAll = (action: EmailActionName): void => {
    void run({ action, emails: copies, mailboxId: null })
  }

  // Marked unread, it collapses, as in tmail-flutter: the messages are left
  // to read again
  const handleToggleRead = (): void => {
    if (isRead) setExpanded(new Set())
    runOnAll(isRead ? 'markAsUnread' : 'markAsRead')
  }

  const handleToggleStar = (): void => {
    runOnAll(isStarred ? 'unstar' : 'star')
  }

  // The conversation leaves the folder: back to the list
  const handleMove = (action: EmailActionName) => (): void => {
    // Leaves once, not again when the messages leave the folder
    wasInMailboxRef.current = false
    void run({ action, emails: movedEmails, mailboxId })
    onBack()
  }

  // In the folder it is shown from, as the menus of a message: out of Spam
  // there, deleted forever in Trash, Spam and Drafts (with a confirmation),
  // to Spam from neither Spam nor Drafts. Team mailboxes have neither
  // Archive nor Spam: a shared email does not go to the personal folders of
  // a member. Their Trash is the one of their team mailbox (useEmailActions)
  const role = mailbox?.role ?? null
  const isSpam = role === 'junk'
  const handleDeleteForever = (): void => {
    // Once deleted, the conversation is gone: ConversationView goes back
    void removeEmails(copies, mailboxId)
  }
  const moves: ConversationMenuItem[] = [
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
    ...(isTeam
      ? []
      : [
          {
            id: 'archive',
            label: t('thread.archive'),
            icon: Archive,
            onSelect: handleMove('archive'),
            'data-testid': 'conversation-archive'
          }
        ]),
    deletesForever(mailbox)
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
        },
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

  const readLabel = t(isRead ? 'email.markAsUnread' : 'email.markAsRead')
  const starLabel = t(isStarred ? 'email.unstar' : 'email.star')
  const menuItems: ConversationMenuItem[] = [
    {
      id: 'toggle-seen',
      label: readLabel,
      icon: isRead ? Email : EmailOpen,
      onSelect: handleToggleRead,
      'data-testid': 'conversation-toggle-seen'
    },
    {
      id: 'toggle-star',
      label: starLabel,
      icon: isStarred ? Star : StarOutline,
      onSelect: handleToggleStar,
      'data-testid': 'conversation-toggle-star'
    },
    ...moves
  ]
  const lastSender = lastArrived?.from?.[0] ?? null

  return (
    <ReadingPane
      // Stays in view over a long conversation
      toolbar={
        <ReadingToolbar
          onBack={onBack}
          navigation={navigation}
          label={t('thread.actions')}
          data-testid="conversation-toolbar"
        >
          <ConversationMenu items={menuItems} />
        </ReadingToolbar>
      }
      replyBar={<ConversationReplyBar emails={emails} />}
      scrollRef={spaceScrollRef}
      data-testid="conversation-view"
    >
      <EmailSubjectBar
        // The labels of the conversation, shown once: not again in its
        // expanded messages, as tmail-flutter (issue #668)
        end={
          <EmailLabels
            emails={copies}
            mailboxId={null}
            size="small"
            className=""
          />
        }
        data-testid="conversation-header"
      >
        <EmailSubject
          ref={subjectRef}
          id={subjectId}
          data-testid="conversation-subject"
        >
          {subject}
        </EmailSubject>
        <SecondaryText
          variant="body2"
          component="p"
          id={countId}
          className="u-visuallyhidden"
          data-testid="conversation-count"
        >
          {t('thread.messageCount', { smart_count: emails.length })}
        </SecondaryText>
      </EmailSubjectBar>
      <MessageThread label={t('thread.messages')} data-testid="conversation">
        {conversationSlots(emails, isShown).map(slot =>
          slot.kind === 'gap' ? (
            <MessageThreadGap
              key={`gap-${slot.key}`}
              label={t('thread.moreMessages', { smart_count: slot.ids.length })}
              onReveal={handleReveal(slot.ids)}
              data-testid="conversation-more-messages"
            />
          ) : (
            <ConversationMessage
              key={slot.email.id}
              email={slot.email}
              copies={withCopies([slot.email], copies)}
              // Alone, a message stays expanded, even marked unread
              isExpanded={isSingle || expanded.has(slot.email.id)}
              onToggle={handleToggle}
              isCollapsible={!isSingle}
              openedMailboxId={mailboxId}
              onAction={handleMessageAction}
              onRemoteContentShown={handleFocusSubject}
              isTarget={slot.email.id === targetId}
              isFocusedOnMount={slot.email.id === revealedId}
              describedById={`${subjectId} ${countId}`}
              revealedHeading={
                slot.email.id === emails[0]?.id ? subjectRef : null
              }
            />
          )
        )}
      </MessageThread>
      {/* Always mounted: a live region only announces changes */}
      <Box
        role="status"
        className="u-visuallyhidden"
        data-testid="conversation-announcement"
      >
        {lastArrived === null ? null : (
          <span key={lastArrived.id}>
            {t('thread.newMessage', {
              name: lastSender === null ? '' : formatAddressName(lastSender)
            })}
          </span>
        )}
      </Box>
    </ReadingPane>
  )
}

export interface ConversationViewProps {
  /** The email opened: the conversation is its thread */
  threadId: string
  emailId: string
  /** The folder it is open from; absent from search results */
  mailboxId?: string | null
  /**
   * Opened from the row of a list: it opens on the first unread message,
   * otherwise the latest. Otherwise (search result, link) on `emailId`.
   */
  fromList?: boolean
  onBack: () => void
  /** The previous and next email of the folder, for the toolbar */
  navigation?: EmailViewNavigation
}

/**
 * An email shown with its whole conversation, when the "Thread" setting is
 * on (`Thread/get`, then the `Email/get` of its emails), the oldest first.
 * Its first unread messages (a few), the last one and the one opened are
 * expanded (and the unread ones marked read, in one request), the others
 * collapsed. A long one shows its first message and its last ones, the
 * others behind "N more messages" (conversationWindow); a reply
 * arriving while it is open joins it collapsed (push) and is announced.
 * It opens scrolled to, and focused on, the header of the message to read;
 * on the first message, the subject stays in view above it.
 */
export function ConversationView({
  threadId,
  emailId,
  mailboxId = null,
  fromList = false,
  onBack,
  navigation = NO_NAVIGATION
}: ConversationViewProps): ReactElement {
  const { t } = useI18n()
  const client = useJmapClient()
  const { accountId, mailAddress } = useJmapSession()
  const query = useQuery(
    conversationQueryOptions(client, accountId, threadId, emailId)
  )
  const mailboxes = useMailboxes()
  const mailboxList = mailboxes.data ?? []
  const teamRoot = useTeamMailboxRoot()
  const sentId = findMailboxIdByRole(mailboxList, 'sent')
  const sides = useMemo(
    () => getFolderSides(mailboxes.data ?? []),
    [mailboxes.data]
  )
  // Out of a folder (a search result, a link), the side is the one of the
  // opened message when it opened, so moving it to Trash does not switch the
  // conversation to its Trash side
  const openedEmailSide = sideOfEmail(
    query.data?.emails.find(email => email.id === emailId),
    sides
  )
  const [openedSide, setOpenedSide] = useState<{
    emailId: string
    side: string | null
  } | null>(null)
  if (
    query.data !== undefined &&
    mailboxes.data !== undefined &&
    openedSide?.emailId !== emailId
  ) {
    setOpenedSide({ emailId, side: openedEmailSide })
  }
  const side =
    mailboxId === null
      ? openedSide?.emailId === emailId
        ? openedSide.side
        : openedEmailSide
      : (sides.sideOf.get(mailboxId) ?? null)
  // Failed once, the folders are not waited for again: each component
  // reading them asks again, and the conversation would go back to loading
  const hasNoFolders =
    mailboxes.data === undefined && mailboxes.errorUpdateCount > 0
  const copies = useMemo(() => {
    const loaded = query.data?.emails ?? []
    // Without the folders, the sides are unknown: the opened message alone
    if (hasNoFolders) return loaded.filter(email => email.id === emailId)
    // Bound to a team mailbox (facade, switcher), its messages only: never
    // a personal reply of the same conversation
    const all =
      teamRoot === null
        ? loaded
        : loaded.filter(email =>
            hasTeamFolder(email.mailboxIds, mailboxes.data ?? [], teamRoot)
          )
    return onSide(
      withoutTeamCopies(all, emailId, getTeamMailboxIds(mailboxes.data ?? [])),
      side,
      sides
    ).filter(
      email =>
        email.id === emailId || !isOwnSentCopy(email, sentId, mailAddress)
    )
  }, [
    query.data,
    hasNoFolders,
    emailId,
    mailboxes.data,
    teamRoot,
    side,
    sides,
    sentId,
    mailAddress
  ])
  // A copy shown stays shown once read: its expansion and the target hold
  // its id
  const [shownIds, setShownIds] = useState<ReadonlySet<string>>(() => new Set())
  const emails = useMemo(
    () => oneCopyPerMessage(copies, new Set([emailId, ...shownIds])),
    [copies, emailId, shownIds]
  )
  if (emails.some(email => !shownIds.has(email.id))) {
    setShownIds(new Set([...shownIds, ...emails.map(email => email.id)]))
  }

  const loadedIds = useMemo(
    () => (query.data?.emails ?? []).map(email => email.id),
    [query.data]
  )

  // Its last message deleted, the conversation is gone: back to the list
  const hasEmails = emails.length > 0
  const hadEmailsRef = useRef(false)
  useEffect(() => {
    if (hasEmails) {
      hadEmailsRef.current = true
    } else if (hadEmailsRef.current) {
      hadEmailsRef.current = false
      onBack()
    }
  }, [hasEmails, onBack])

  // The folders tell the sides apart: the conversation waits for them, and
  // shows the opened message alone if they fail to load
  if (query.isPending || (mailboxes.data === undefined && !hasNoFolders)) {
    return <ReadingLoadingView onBack={onBack} />
  }
  if (query.isError) {
    const handleRetry = (): void => {
      void query.refetch()
    }
    return (
      <ReadingErrorView
        onBack={onBack}
        onRetry={handleRetry}
        navigation={navigation}
      />
    )
  }
  // The way back to the list stays, as while it loads
  if (emails.length === 0) {
    return <ReadingNotFoundView title={t('thread.empty')} onBack={onBack} />
  }
  return (
    <ConversationContent
      emails={emails}
      copies={copies}
      movedEmails={
        mailboxId === null
          ? withoutSentAndDrafts(copies, emailId, mailboxList)
          : copies
      }
      openedId={emailId}
      loadedIds={loadedIds}
      mailboxId={mailboxId}
      mailbox={
        mailboxList.find(candidate => candidate.id === mailboxId) ?? null
      }
      fromList={fromList}
      sentId={sentId}
      ownAddress={mailAddress}
      isTeam={emails.some(email => findTeamHomeId(mailboxList, email) !== null)}
      onBack={onBack}
      navigation={navigation}
    />
  )
}
