import { Typography } from '@linagora/twake-mui'
import { useRef, type ReactElement } from 'react'

import { AssistantField } from '@/ds/AssistantField/AssistantField'
import { AssistantPanel } from '@/ds/AssistantPanel/AssistantPanel'
import {
  isEmptySearch,
  type SearchFilter
} from '@common/features/search/searchFilter'
import { useTeamMailboxScope } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { AssistantCardActions } from './AssistantCardActions'
import { AssistantTurns } from './AssistantTurns'
import { assistantCollapsedPreference } from './collapsedPreference'
import { useAssistantApiUrl } from './useAssistantApiUrl'
import {
  useAssistantConversation,
  type AssistantConversation
} from './useAssistantConversation'

/**
 * What the live region says: "Working…" while the assistant works, else the
 * latest answer (with the request that follows it); nothing for a failure,
 * which is an alert of its own
 */
function announcementOf(
  chat: AssistantConversation,
  working: string,
  isCollapsed: boolean
): string {
  // A folded card hides its answer: it does not say it either
  if (isCollapsed) return ''
  if (chat.isBusy) return working
  if (chat.error !== null) return ''
  const [latest, before] = chat.items.slice(-2).reverse()
  if (latest === undefined || latest.kind === 'user') return ''
  if (latest.kind === 'refused') return ''
  return latest.kind === 'request' && before
    ? `${before.text} ${latest.text}`
    : latest.text
}

interface AssistantCardProps {
  apiUrl: string
  filter: SearchFilter
  hasResults: boolean
}

/** What the card shows, read from the conversation */
function cardStateOf(chat: AssistantConversation): {
  hasAnswered: boolean
  isWaitingForFirstAnswer: boolean
  hasSent: boolean
  isAsking: boolean
  /** Allow, Refuse or Retry take the place of the quick actions */
  isAnswering: boolean
} {
  const hasAnswered = chat.items.length > 0
  const isAsking = chat.pending !== null && !chat.canRetry
  return {
    hasAnswered,
    isWaitingForFirstAnswer: chat.isBusy && !hasAnswered && chat.error === null,
    hasSent: chat.items.some(
      item => item.kind === 'user' || item.kind === 'refused'
    ),
    isAsking,
    isAnswering: isAsking || chat.canRetry
  }
}

/** The card itself, for a search the assistant may speak about */
function AssistantCard({
  apiUrl,
  filter,
  hasResults
}: AssistantCardProps): ReactElement | null {
  const { t } = useI18n()
  const isCollapsed = assistantCollapsedPreference.useValue()
  const chat = useAssistantConversation(apiUrl, filter, !isCollapsed)
  const inputRef = useRef<HTMLInputElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  // The account has no assistant: no card, no sign of one
  if (chat.error === 'forbidden') return null

  const {
    hasAnswered,
    isWaitingForFirstAnswer,
    hasSent,
    isAsking,
    isAnswering
  } = cardStateOf(chat)

  return (
    <AssistantPanel
      label={t('assistant.name')}
      toggleLabel={t('assistant.name')}
      isExpanded={!isCollapsed}
      toggleRef={toggleRef}
      onToggle={() => {
        // A folded card sends nothing: not even the question that waits
        if (!isCollapsed) chat.cancelQuestion()
        assistantCollapsedPreference.write(!isCollapsed)
      }}
      announcement={announcementOf(chat, t('assistant.working'), isCollapsed)}
      scrollKey={chat.items.length}
      isHeightFixed={!hasSent}
      hasActionsRoom={hasResults || isAnswering}
      hasFooterRoom
      data-testid="assistant-card"
      toggleTestId="assistant-card-toggle"
      actions={
        // An element, even one that shows nothing, takes the room of the line
        isAnswering || hasAnswered ? (
          <AssistantCardActions
            chat={chat}
            isAsking={isAsking}
            isAnswering={isAnswering}
            filter={filter}
            hasResults={hasResults}
            inputRef={inputRef}
            toggleRef={toggleRef}
          />
        ) : null
      }
      footer={
        hasAnswered ? (
          <AssistantField
            inputRef={inputRef}
            value={chat.draft}
            onValueChange={chat.setDraft}
            label={t('assistant.reply')}
            placeholder={t('assistant.replyPlaceholder')}
            busyLabel={t('assistant.working')}
            isBusy={chat.isBusy}
            onSubmit={chat.reply}
            testIds={{ input: 'assistant-input' }}
          />
        ) : null
      }
    >
      <AssistantTurns chat={chat} />
      {isWaitingForFirstAnswer ? (
        <Typography variant="body2" color="text.secondary">
          {t('assistant.working')}
        </Typography>
      ) : null}
    </AssistantPanel>
  )
}

export interface SearchAssistantCardProps {
  filter: SearchFilter
  /** The search found at least one email: the quick actions then make sense */
  hasResults: boolean
}

/**
 * The assistant of Twake Harness above the results of a search: its answer
 * about the search, quick actions that fit it, a reply field, and Allow and
 * Refuse for an action that waits for the user. The results never wait for
 * it. No card without an assistant, for an empty search, or in a delegated
 * or team mailbox, whose emails are not the ones the Harness reads.
 *
 * Used by: SearchResults
 */
export function SearchAssistantCard({
  filter,
  hasResults
}: SearchAssistantCardProps): ReactElement | null {
  const apiUrl = useAssistantApiUrl()
  const { view } = useJmapSession()
  const teamScope = useTeamMailboxScope()
  if (
    apiUrl === null ||
    isEmptySearch(filter) ||
    view.kind !== 'own' ||
    teamScope !== null
  ) {
    return null
  }
  return (
    <AssistantCard apiUrl={apiUrl} filter={filter} hasResults={hasResults} />
  )
}
