import { Box } from '@linagora/twake-mui'
import type { EmailAddress } from '@linagora/jmap-client-ts'
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { EmailSubject } from '@/ds/EmailSubject/EmailSubject'
import { EmailSubjectBar } from '@/ds/EmailSubject/EmailSubjectBar'
import { GradientAvatar } from '@/ds/GradientAvatar/GradientAvatar'
import { MessageHeader } from '@/ds/MessageHeader/MessageHeader'
import { WarningAvatarBadge } from '@/ds/WarningAvatarBadge/WarningAvatarBadge'
import { InlineGroup } from '@/ds/InlineGroup/InlineGroup'
import { ReadingPane, useIsReadingInset } from '@/ds/ReadingPane/ReadingPane'
import { MessageText } from '@/ds/MessageText/MessageText'
import { PointerShortcut } from '@/ds/PointerShortcut/PointerShortcut'
import { prepareViewTransition } from '@/ds/ViewTransition/viewTransition'
import { useDocumentTitle } from '@common/app/DocumentTitleProvider'
import type { EmailActionId } from '@common/features/emailActions/emailActionItems'
import { useShowsSenderPriority } from '@common/features/settings/serverSettings'
import { useThreadPreference } from '@common/features/settings/threadPreference'
import { useSpaceScrollRef } from '@common/features/teamMailboxEmbed/SpaceScrollContext'
import { ConversationView } from '@common/features/thread/ConversationView'
import { isOpenedFromList } from '@common/features/thread/conversationTarget'
import type { EmailListLocationState } from '@common/features/thread/EmailList'
import {
  formatFullDate,
  formatHeaderDate
} from '@common/features/thread/formatListDate'
import { EmailActionRequiredTag } from '@common/features/ai/EmailActionRequiredTag'
import { EmailLabels } from '@common/features/labels/EmailLabels'
import { useI18n, type TranslationKey } from '@common/i18n/useI18n'

import { AddressLine } from './AddressLine'
import { addressAvatar, onBehalfSender } from './addresses'
import { isMarkedImportant } from './importance'
import { ImportantMark } from './ImportantMark'
import { EmailMessageBody } from './EmailMessageBody'
import { EmailViewActions } from './EmailViewActions'
import { ReadingErrorView } from './ReadingErrorView'
import { ReadingLoadingView } from './ReadingLoadingView'
import { ReadingNotFoundView } from './ReadingNotFoundView'
import { ReadingToolbar } from './ReadingToolbar'
import { ReplyActions } from './ReplyActions'
import { RestrictedDistributionBanner } from './RestrictedDistributionBanner'
import { SenderLine } from './SenderLine'
import { parseSmimeStatus, SMIME_STATUS_HEADER } from './smimeStatus'
import { hasDangerWarning } from './twpWarnings'
import { TwpWarningBanners, useVisibleTwpWarnings } from './TwpWarningBanners'
import type { EmailDetail } from './queries'
import { useEmail } from './useEmail'
import {
  useEmailViewShortcuts,
  type EmailViewNavigation
} from './useEmailViewShortcuts'
import { useMarkAsReadOnOpen } from './useMarkAsReadOnOpen'
import { useReadReceiptRequest } from './useReadReceiptRequest'
import { useUnsubscribe } from './useUnsubscribe'

interface EmailContentProps {
  email: EmailDetail
  /** The folder it is open from, null from search results */
  mailboxId: string | null
  onBack: () => void
  navigation: EmailViewNavigation
}

const RECIPIENT_LINES: readonly {
  label: TranslationKey
  field: 'to' | 'cc' | 'bcc'
  testId: string
}[] = [
  { label: 'email.to', field: 'to', testId: 'email-view-to' },
  { label: 'email.cc', field: 'cc', testId: 'email-view-cc' },
  { label: 'email.bcc', field: 'bcc', testId: 'email-view-bcc' }
]

/**
 * As tmail-flutter: the avatar of the sender opens its card too, for the
 * mouse only (the keyboard and screen readers have the name)
 */
function SenderAvatar({
  sender,
  onClick
}: {
  sender: EmailAddress | null
  onClick: () => void
}): ReactElement {
  const avatar = <GradientAvatar {...addressAvatar(sender)} />
  return sender === null ? (
    avatar
  ) : (
    <PointerShortcut onClick={onClick} data-testid="email-view-sender-avatar">
      {avatar}
    </PointerShortcut>
  )
}

function EmailContent({
  email,
  mailboxId,
  onBack,
  navigation
}: EmailContentProps): ReactElement {
  const { t, lang } = useI18n()
  const { canUnsubscribe, unsubscribe } = useUnsubscribe()
  const isInset = useIsReadingInset()
  const spaceScrollRef = useSpaceScrollRef()
  useMarkAsReadOnOpen(email)
  useReadReceiptRequest(email)
  const showsImportant = useShowsSenderPriority() && isMarkedImportant(email)
  const sender = email.from?.[0] ?? null
  const isDangerous = hasDangerWarning(useVisibleTwpWarnings(email))
  useDocumentTitle(email.subject ?? '')
  const subjectRef = useRef<HTMLHeadingElement>(null)
  const senderCardRef = useRef<HTMLButtonElement>(null)
  const [isRecipientsOpen, setIsRecipientsOpen] = useState(false)
  // Written by someone for the address it is from (a team mailbox, a
  // delegate)
  const sentBy = onBehalfSender(email)
  const recipientLines = RECIPIENT_LINES.map(line => ({
    ...line,
    addresses: email[line.field]
  })).filter(line => (line.addresses ?? []).length > 0)
  // As tmail-flutter: a chevron shows the addresses of several recipients
  const hasSeveralRecipients =
    recipientLines.reduce(
      (count, line) => count + (line.addresses?.length ?? 0),
      0
    ) > 1

  // The list the email replaces is gone: the focus moves to the subject,
  // where a screen reader starts reading the email
  useEffect(() => {
    subjectRef.current?.focus()
  }, [])

  // As tmail-flutter: an email marked unread is closed
  const handleAction = (id: EmailActionId): void => {
    if (id === 'mark-as-unread') onBack()
  }

  // The card gives the focus back to the name, as when the name opened it
  const handleAvatarClick = (): void => {
    senderCardRef.current?.focus()
    senderCardRef.current?.click()
  }

  // The banner goes away with its buttons: the focus goes back to the email
  const handleRemoteContentShown = (): void => {
    subjectRef.current?.focus()
  }

  return (
    <ReadingPane
      toolbar={<ReadingToolbar onBack={onBack} navigation={navigation} />}
      replyBar={<ReplyActions email={email} />}
      scrollRef={spaceScrollRef}
      data-testid="email-view"
    >
      <EmailSubjectBar
        end={
          <InlineGroup gap={1.5}>
            <EmailActionRequiredTag
              emails={[email]}
              mailboxId={mailboxId ?? null}
              size="small"
            />
            <EmailLabels
              emails={[email]}
              mailboxId={mailboxId ?? null}
              size="small"
              className=""
            />
          </InlineGroup>
        }
      >
        <EmailSubject ref={subjectRef} data-testid="email-view-subject">
          {email.subject ?? ''}
        </EmailSubject>
      </EmailSubjectBar>
      {/* As tmail-flutter: 16 px under the subject, 16 more over the header */}
      <Box
        className={
          isInset ? 'u-ph-half u-pt-1 u-flex-auto' : 'u-ph-1 u-pt-1 u-flex-auto'
        }
      >
        {showsImportant ? <ImportantMark showLabel /> : null}
        <MessageHeader
          avatar={
            isDangerous ? (
              <WarningAvatarBadge
                label={t('email.twpWarning.dangerousMessage')}
                data-testid="email-view-danger-badge"
              />
            ) : (
              <SenderAvatar sender={sender} onClick={handleAvatarClick} />
            )
          }
          identity={
            <>
              <SenderLine
                sender={sender}
                cardButtonRef={senderCardRef}
                isHeading
                smimeStatus={parseSmimeStatus(email[SMIME_STATUS_HEADER])}
                onUnsubscribe={
                  canUnsubscribe(email)
                    ? () => {
                        void unsubscribe(email, mailboxId)
                      }
                    : null
                }
                data-testid="email-view-from"
              >
                <MessageText variant="meta" data-testid="email-view-date">
                  <time
                    dateTime={email.receivedAt}
                    title={formatFullDate(email.receivedAt, lang)}
                  >
                    {formatHeaderDate(email.receivedAt, lang)}
                  </time>
                </MessageText>
              </SenderLine>
              <AddressLine
                label="email.sentBy"
                addresses={sentBy === null ? null : [sentBy]}
                isOpen
                data-testid="email-view-sender"
              />
              <InlineGroup gap={0.5}>
                {recipientLines.map(({ label, addresses, testId }, index) => (
                  <AddressLine
                    key={testId}
                    label={label}
                    addresses={addresses}
                    isOpen={isRecipientsOpen}
                    onToggle={
                      hasSeveralRecipients &&
                      index === recipientLines.length - 1
                        ? () => {
                            setIsRecipientsOpen(current => !current)
                          }
                        : null
                    }
                    data-testid={testId}
                  />
                ))}
              </InlineGroup>
            </>
          }
          actions={
            <EmailViewActions
              email={email}
              mailboxId={mailboxId}
              onAction={handleAction}
            />
          }
        />
        <RestrictedDistributionBanner email={email} />
        <TwpWarningBanners email={email} mailboxId={mailboxId} />
        <EmailMessageBody
          email={email}
          onRemoteContentShown={handleRemoteContentShown}
          retryFocusTarget={subjectRef}
        />
      </Box>
    </ReadingPane>
  )
}

export interface EmailViewProps {
  emailId: string
  /** The list the back button returns to: a mailbox, search results */
  backPath: string
  /** The folder the email is open from; absent from search results */
  mailboxId?: string
}

/**
 * An opened email: headers, attachments and body, or its whole
 * conversation when the "Thread" setting is on. Replaces the list, as in
 * tmail-flutter on desktop; the back button returns to the list.
 */
export function EmailView({
  emailId,
  backPath,
  mailboxId
}: EmailViewProps): ReactElement {
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const query = useEmail(emailId)
  const threadPreference = useThreadPreference()
  // The conversation stays once the email opened was deleted from it
  const [lastThreadId, setLastThreadId] = useState<string | null>(null)
  const loadedThreadId = query.data?.threadId ?? null
  if (loadedThreadId !== null && loadedThreadId !== lastThreadId) {
    setLastThreadId(loadedThreadId)
  }
  const threadId = loadedThreadId ?? lastThreadId
  // Until the conversation shows, the keys act on the email opened
  const [isConversationShown, setIsConversationShown] = useState(false)
  const navigation = useEmailViewShortcuts({
    emailId,
    email: query.data,
    mailboxId: mailboxId ?? null,
    backPath,
    // A conversation leaves once none of its messages is in the folder
    leavesWhenMoved: !threadPreference.isEnabled,
    isConversation: isConversationShown
  })

  const handleBack = (): void => {
    void navigate(backPath, {
      state: { focusEmailId: emailId } satisfies EmailListLocationState,
      viewTransition: prepareViewTransition('backward')
    })
  }

  if (query.isPending) return <ReadingLoadingView onBack={handleBack} />

  if (query.isError) {
    const handleRetry = (): void => {
      void query.refetch()
    }
    return (
      <ReadingErrorView
        onBack={handleBack}
        onRetry={handleRetry}
        navigation={navigation}
      />
    )
  }

  // With the "Thread" setting, the email is shown in its conversation
  if (threadPreference.isEnabled && threadId !== null) {
    return (
      <ConversationView
        key={threadId}
        threadId={threadId}
        emailId={emailId}
        mailboxId={mailboxId ?? null}
        fromList={isOpenedFromList(location.state)}
        onBack={handleBack}
        navigation={navigation}
        onShortcutsShown={setIsConversationShown}
      />
    )
  }

  if (query.data === null) {
    return (
      <ReadingNotFoundView title={t('email.notFound')} onBack={handleBack} />
    )
  }

  // A new email starts with its own choices (remote content)
  return (
    <EmailContent
      key={query.data.id}
      email={query.data}
      mailboxId={mailboxId ?? null}
      onBack={handleBack}
      navigation={navigation}
    />
  )
}
