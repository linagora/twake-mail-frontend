import { Icon, Attachment } from '@linagora/twake-icons'
import { Skeleton, Typography } from '@linagora/twake-mui'
import type { EmailAddress } from '@linagora/jmap-client-ts'
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject
} from 'react'

import { GradientAvatar } from '@/ds/GradientAvatar/GradientAvatar'
import { MessageHeader } from '@/ds/MessageHeader/MessageHeader'
import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { MessageThreadItem } from '@/ds/MessageThread/MessageThreadItem'
import { Indent } from '@/ds/Indent/Indent'
import { InlineGroup } from '@/ds/InlineGroup/InlineGroup'
import { MessageText } from '@/ds/MessageText/MessageText'
import { StatusDot } from '@/ds/StatusDot/StatusDot'
import { WarningAvatarBadge } from '@/ds/WarningAvatarBadge/WarningAvatarBadge'
import { AddressLine } from '@common/features/email/AddressLine'
import {
  addressAvatar,
  formatAddressName,
  onBehalfSender
} from '@common/features/email/addresses'
import { BodyLoadErrorBanner } from '@common/features/email/BodyLoadErrorBanner'
import { EmailMessageBody } from '@common/features/email/EmailMessageBody'
import { EmailViewActions } from '@common/features/email/EmailViewActions'
import { isMarkedImportant } from '@common/features/email/importance'
import { ImportantMark } from '@common/features/email/ImportantMark'
import { DRAFT, hasKeyword, SEEN } from '@common/features/email/keywords'
import { messageMailboxId } from '@common/features/email/messageMailbox'
import type { EmailDetail } from '@common/features/email/queries'
import { SenderLine } from '@common/features/email/SenderLine'
import {
  parseSmimeStatus,
  SMIME_STATUS_HEADER
} from '@common/features/email/smimeStatus'
import {
  TwpWarningBanners,
  useVisibleTwpWarnings
} from '@common/features/email/TwpWarningBanners'
import { RestrictedDistributionBanner } from '@common/features/email/RestrictedDistributionBanner'
import { hasDangerWarning } from '@common/features/email/twpWarnings'
import { useEmail } from '@common/features/email/useEmail'
import { useReadReceiptRequest } from '@common/features/email/useReadReceiptRequest'
import { useUnsubscribe } from '@common/features/email/useUnsubscribe'
import type { EmailActionId } from '@common/features/emailActions/emailActionItems'
import { EmailActionRequiredTag } from '@common/features/ai/EmailActionRequiredTag'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useShowsSenderPriority } from '@common/features/settings/serverSettings'
import { useI18n, type TranslationKey } from '@common/i18n/useI18n'

import { CollapsedMessageActions } from './CollapsedMessageActions'
import { ConversationDraftActions } from './ConversationDraftActions'
import {
  formatFullDate,
  formatHeaderDate,
  formatListDate
} from './formatListDate'
import type { EmailListItemData } from './queries'
import { useRevealOnOpen } from './useRevealOnOpen'

function DetailAvatar({ detail }: { detail: EmailDetail }): ReactElement {
  const { t } = useI18n()
  const isDangerous = hasDangerWarning(useVisibleTwpWarnings(detail))
  return isDangerous ? (
    <WarningAvatarBadge
      component="span"
      size="s"
      label={t('email.twpWarning.dangerousMessage')}
      data-testid="conversation-message-danger-badge"
    />
  ) : (
    <SenderAvatar sender={detail.from?.[0] ?? null} />
  )
}

/** The avatar of the sender, as in the list */
function SenderAvatar({
  sender
}: {
  sender: EmailAddress | null
}): ReactElement {
  // tmail-flutter: 44 px on phones, 32 px elsewhere
  const isPhone = useScreenSize() === 'mobile'
  return <GradientAvatar {...addressAvatar(sender)} size={isPhone ? 44 : 32} />
}

function ExpandedAvatar({
  emailId,
  sender
}: {
  emailId: string
  sender: EmailAddress | null
}): ReactElement {
  const query = useEmail(emailId)
  return query.data ? (
    <DetailAvatar detail={query.data} />
  ) : (
    <SenderAvatar sender={sender} />
  )
}

interface ExpandedBodyProps {
  detail: EmailDetail
  /** The folder the conversation is open from, null from search results */
  openedMailboxId: string | null
  onAction: (id: EmailActionId) => void
  onRemoteContentShown: () => void
  /** The header of the message: takes the focus after a retried body */
  headerRef: RefObject<HTMLElement | null>
}

const RECIPIENT_LINES: readonly {
  label: TranslationKey
  field: 'to' | 'cc' | 'bcc'
  testId: string
}[] = [
  { label: 'email.to', field: 'to', testId: 'conversation-message-to' },
  { label: 'email.cc', field: 'cc', testId: 'conversation-message-cc' },
  { label: 'email.bcc', field: 'bcc', testId: 'conversation-message-bcc' }
]

/**
 * Where the recipients of an expanded message go, as tmail-flutter: in the
 * column of the name (the avatar, 32 px, and 16 px; on a phone 44 and 16,
 * less the 4 px the body has more than the header), under the 28 px line of
 * the name rather than the avatar (11 px up), under the line of the date on
 * a phone
 */
function useRecipientsPlace(): { indent: number; pullUp: number } {
  return useScreenSize() === 'mobile'
    ? { indent: 56, pullUp: 0 }
    : { indent: 48, pullUp: 11 }
}

interface ExpandedSenderProps {
  emailId: string
  sender: EmailAddress | null
  openedMailboxId: string | null
  /** The date: after the sender, under it on a phone */
  date: ReactNode
}

/**
 * As tmail-flutter, the first line of an expanded message, out of its
 * toggle: the name and address of the sender as the button of its card,
 * "Unsubscribe" once the message is loaded, then the date. Read in the
 * toggle already, the name and date are hidden from assistive technologies
 * here but for the button.
 */
function ExpandedSender({
  emailId,
  sender,
  openedMailboxId,
  date
}: ExpandedSenderProps): ReactElement {
  const query = useEmail(emailId)
  const { canUnsubscribe, unsubscribe } = useUnsubscribe()
  const { data: mailboxes = [] } = useMailboxes()
  const isPhone = useScreenSize() === 'mobile'
  const detail = query.data ?? null
  const shownDate = <span aria-hidden="true">{date}</span>
  return (
    <>
      <SenderLine
        sender={detail?.from?.[0] ?? sender}
        smimeStatus={parseSmimeStatus(detail?.[SMIME_STATUS_HEADER])}
        onUnsubscribe={
          detail !== null && canUnsubscribe(detail)
            ? () => {
                void unsubscribe(
                  detail,
                  messageMailboxId(detail, openedMailboxId, mailboxes)
                )
              }
            : null
        }
        data-testid="conversation-message-sender"
      >
        {isPhone ? null : shownDate}
      </SenderLine>
      {/* tmail-flutter: 5 px above and below the date (a line of 14), under
          the 28 px line of the name */}
      {isPhone ? (
        <Indent size={0} pullUp={-3}>
          {shownDate}
        </Indent>
      ) : null}
    </>
  )
}

/**
 * The recipients of an expanded message, under its header and in the
 * surface of its hover, once the message is loaded. As tmail-flutter: the
 * names on one line, the addresses once the chevron is open
 */
function ExpandedRecipients({
  emailId
}: {
  emailId: string
}): ReactElement | null {
  const { data: detail } = useEmail(emailId)
  const { indent, pullUp } = useRecipientsPlace()
  const [isRecipientsOpen, setIsRecipientsOpen] = useState(false)
  if (detail === null || detail === undefined) return null
  // Written by someone for the address it is from (a team mailbox, a
  // delegate)
  const sentBy = onBehalfSender(detail)
  const recipientLines = RECIPIENT_LINES.map(line => ({
    ...line,
    addresses: detail[line.field]
  })).filter(line => (line.addresses ?? []).length > 0)
  // As tmail-flutter: a chevron shows the addresses of several recipients
  const hasSeveralRecipients =
    recipientLines.reduce(
      (count, line) => count + (line.addresses?.length ?? 0),
      0
    ) > 1
  return (
    <Indent size={indent} pullUp={pullUp}>
      <AddressLine
        label="email.sentBy"
        addresses={sentBy === null ? null : [sentBy]}
        isOpen
        data-testid="conversation-message-sender-header"
      />
      <InlineGroup gap={0.5}>
        {recipientLines.map(({ label, addresses, testId }, index) => (
          <AddressLine
            key={testId}
            label={label}
            addresses={addresses}
            isOpen={isRecipientsOpen}
            onToggle={
              hasSeveralRecipients && index === recipientLines.length - 1
                ? () => {
                    setIsRecipientsOpen(current => !current)
                  }
                : null
            }
            data-testid={testId}
          />
        ))}
      </InlineGroup>
    </Indent>
  )
}

/**
 * The content of an expanded message, its recipients being under its header
 * (`ExpandedRecipients`): the body, as the single email view has it; the
 * answers are in the bar at the bottom of the conversation, and its actions
 * beside its header. Its labels are not repeated here: as tmail-flutter (only the
 * `EmailSubjectWidget` of the first email of the thread detail shows them),
 * they are on the line of the subject of the conversation, once (issue #668)
 */
function ExpandedBody({
  detail,
  openedMailboxId,
  onAction,
  onRemoteContentShown,
  headerRef
}: ExpandedBodyProps): ReactElement {
  useReadReceiptRequest(detail)
  const { data: mailboxes = [] } = useMailboxes()
  const mailboxId = messageMailboxId(detail, openedMailboxId, mailboxes)
  // A draft is not read but written: the composer edits it
  const isDraft = hasKeyword(detail, DRAFT)
  return (
    <>
      <EmailActionRequiredTag
        emails={[detail]}
        mailboxId={mailboxId}
        className="u-mt-half"
      />
      <RestrictedDistributionBanner email={detail} />
      <TwpWarningBanners email={detail} mailboxId={mailboxId} />
      <EmailMessageBody
        email={detail}
        onRemoteContentShown={onRemoteContentShown}
        retryFocusTarget={headerRef}
      />
      {isDraft ? (
        <ConversationDraftActions
          draft={detail}
          mailboxId={mailboxId}
          onAction={onAction}
        />
      ) : null}
    </>
  )
}

interface MessageContentProps {
  emailId: string
  openedMailboxId: string | null
  onAction: (id: EmailActionId) => void
  onRemoteContentShown: () => void
  /** The header of the message: takes the focus after a retried message */
  headerRef: RefObject<HTMLElement | null>
}

function MessageContent({
  emailId,
  openedMailboxId,
  onAction,
  onRemoteContentShown,
  headerRef
}: MessageContentProps): ReactElement | null {
  const query = useEmail(emailId)
  const isPhone = useScreenSize() === 'mobile'
  // Never an empty message that would pass for the real one (tf#3487)
  const errorBanner = (
    <BodyLoadErrorBanner
      onRetry={() => {
        void query.refetch()
      }}
      focusTarget={headerRef}
    />
  )
  if (query.isPending) {
    // A retry starts over without data: the banner stays meanwhile, and
    // the focus on its Retry button when it fails again
    if (query.errorUpdateCount > 0) return errorBanner
    // About the height of a short message (the line of its recipients,
    // under the name, and a short text), so that the ones below the one
    // the conversation opened on do not move when it loads; on a phone the
    // recipients are under the date rather than pulled up beside the avatar
    return <Skeleton variant="rounded" height={isPhone ? 85 : 70} />
  }
  if (query.isError) return errorBanner
  if (query.data === null) return null
  return (
    <ExpandedBody
      key={query.data.id}
      detail={query.data}
      openedMailboxId={openedMailboxId}
      onAction={onAction}
      onRemoteContentShown={onRemoteContentShown}
      headerRef={headerRef}
    />
  )
}

interface MessageActionsProps {
  email: EmailListItemData
  copies: readonly EmailListItemData[]
  isExpanded: boolean
  openedMailboxId: string | null
  onAction: (id: EmailActionId) => void
  label: string
}

function ExpandedMessageActions({
  email,
  copies,
  openedMailboxId,
  onAction,
  label
}: Omit<MessageActionsProps, 'isExpanded'>): ReactElement {
  const { data: mailboxes = [] } = useMailboxes()
  const query = useEmail(email.id)
  // The row's own actions until the message is loaded: the same buttons
  if (query.data === null || query.data === undefined) {
    return (
      <CollapsedMessageActions
        email={email}
        copies={copies}
        openedMailboxId={openedMailboxId}
        onAction={onAction}
        label={label}
        isExpanded
      />
    )
  }
  return (
    <EmailViewActions
      email={query.data}
      copies={copies}
      mailboxId={messageMailboxId(query.data, openedMailboxId, mailboxes)}
      onAction={onAction}
      variant="message"
      label={label}
    />
  )
}

/**
 * The actions beside the header of a message: the ones of the open email
 * (with Print, Download as EML, Unsubscribe in "More") once it is
 * expanded, else the ones a list row knows enough to run
 */
function MessageActions({
  isExpanded,
  ...props
}: MessageActionsProps): ReactElement {
  return isExpanded ? (
    <ExpandedMessageActions {...props} />
  ) : (
    <CollapsedMessageActions {...props} />
  )
}

export interface ConversationMessageProps {
  email: EmailListItemData
  /** The message and its copies: what its actions take */
  copies: readonly EmailListItemData[]
  isExpanded: boolean
  onToggle: (emailId: string) => void
  /** False: the only message of its conversation, which stays expanded */
  isCollapsible?: boolean
  /** The folder the conversation is open from, null from search results */
  openedMailboxId: string | null
  /** After an action of the message changed it */
  onAction: (emailId: string, id: EmailActionId) => void
  /** Where the focus goes once the remote content banner went away */
  onRemoteContentShown: () => void
  /** The message the conversation opened on: scrolled to and focused */
  isTarget?: boolean
  /** Its header takes the focus once mounted (the first a gap shows) */
  isFocusedOnMount?: boolean
  /** Id of the subject and count of the conversation, read with the target */
  describedById?: string
  /** Kept in view instead of the header when it opens (first message) */
  revealedHeading?: RefObject<HTMLElement | null> | null
}

/**
 * A message of a conversation. Collapsed: sender, date and one line of
 * preview, Semi Bold and marked when unread. Expanded: the message itself, with
 * the actions of the single email view. Marked unread, it collapses and its
 * header keeps the focus.
 */
export function ConversationMessage({
  email,
  copies,
  isExpanded,
  onToggle,
  isCollapsible = true,
  openedMailboxId,
  onAction,
  onRemoteContentShown,
  isTarget = false,
  isFocusedOnMount = false,
  describedById = '',
  revealedHeading = null
}: ConversationMessageProps): ReactElement {
  const { t, lang } = useI18n()
  const toggleRef = useRef<HTMLButtonElement>(null)
  useRevealOnOpen(toggleRef, isTarget, describedById, revealedHeading)
  useEffect(() => {
    if (isFocusedOnMount) toggleRef.current?.focus()
    // Once, when it mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const sender = email.from?.[0] ?? null
  // Unread while one of its copies is, the one shown being read or not
  const isUnread = copies.some(copy => !hasKeyword(copy, SEEN))
  const isDraft = hasKeyword(email, DRAFT)
  const showsImportant = useShowsSenderPriority() && isMarkedImportant(email)
  const headerDate = formatHeaderDate(email.receivedAt, lang)

  const handleAction = (id: EmailActionId): void => {
    onAction(email.id, id)
    // The actions went away with the message: its header keeps the focus
    if (id === 'mark-as-unread') toggleRef.current?.focus()
  }

  const header = (
    <MessageHeader
      component="span"
      avatar={
        isExpanded ? (
          <ExpandedAvatar emailId={email.id} sender={sender} />
        ) : (
          <SenderAvatar sender={sender} />
        )
      }
      identity={
        <>
          <InlineGroup
            component="span"
            gap={1}
            data-testid="conversation-message-from"
          >
            {isUnread ? (
              <StatusDot
                label={t('email.unread')}
                data-testid="conversation-message-unread"
              />
            ) : null}
            {showsImportant ? <ImportantMark /> : null}
            {isDraft ? (
              <Typography
                component="span"
                color="error"
                data-testid="conversation-message-draft"
              >
                {t('thread.draft.marker')}
              </Typography>
            ) : null}
            {isExpanded ? (
              // Read as the name of the toggle; shown after it, as the button
              // of the card of the sender, then the date
              <span className="u-visuallyhidden">
                {`${sender ? formatAddressName(sender) : ''} ${headerDate}`}
              </span>
            ) : (
              <>
                <MessageText variant="compactName" isStrong={isUnread}>
                  {sender ? formatAddressName(sender) : ''}
                </MessageText>
                {email.hasAttachment ? (
                  <Icon
                    icon={Attachment}
                    size={16}
                    aria-label={t('email.attachment')}
                  />
                ) : null}
                <MessageText variant="meta">
                  <time
                    dateTime={email.receivedAt}
                    title={formatFullDate(email.receivedAt, lang)}
                  >
                    {formatListDate(email.receivedAt, lang)}
                  </time>
                </MessageText>
              </>
            )}
          </InlineGroup>
          {isExpanded ? null : (
            <MessageText
              variant="compact"
              isStrong={isUnread}
              noWrap
              className="u-db"
              data-testid="conversation-message-preview"
            >
              {email.preview}
            </MessageText>
          )}
        </>
      }
    />
  )

  const headerEnd = isExpanded ? (
    <ExpandedSender
      emailId={email.id}
      sender={sender}
      openedMailboxId={openedMailboxId}
      date={
        <MessageText variant="meta">
          <time
            dateTime={email.receivedAt}
            title={formatFullDate(email.receivedAt, lang)}
          >
            {headerDate}
          </time>
        </MessageText>
      }
    />
  ) : null

  const actionsLabel = t('thread.messageActions', {
    name: sender === null ? '' : formatAddressName(sender),
    date: formatFullDate(email.receivedAt, lang)
  })

  return (
    <MessageThreadItem
      isExpanded={isExpanded}
      onToggle={() => {
        onToggle(email.id)
      }}
      isCollapsible={isCollapsible}
      header={header}
      headerEnd={headerEnd}
      headerBelow={
        isExpanded ? <ExpandedRecipients emailId={email.id} /> : null
      }
      actions={
        isDraft ? null : (
          <MessageActions
            email={email}
            copies={copies}
            isExpanded={isExpanded}
            openedMailboxId={openedMailboxId}
            onAction={handleAction}
            label={actionsLabel}
          />
        )
      }
      data-testid="conversation-message"
      toggleTestId="conversation-message-toggle"
      toggleRef={toggleRef}
    >
      <MessageContent
        emailId={email.id}
        openedMailboxId={openedMailboxId}
        onAction={handleAction}
        onRemoteContentShown={onRemoteContentShown}
        headerRef={toggleRef}
      />
    </MessageThreadItem>
  )
}
