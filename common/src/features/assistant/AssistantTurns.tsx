import { Alert } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import { AssistantMessage } from '@/ds/AssistantMessage/AssistantMessage'
import { useI18n, type I18nApi } from '@common/i18n/useI18n'

import type { AssistantError } from './harnessApi'
import { AssistantTurnActions } from './AssistantTurnActions'
import type { ChatItem } from './conversation'
import type { AssistantConversation } from './useAssistantConversation'

interface Turn {
  isUser: boolean
  items: ChatItem[]
}

/** What the user wrote, or answered by refusing */
function isUser(item: ChatItem): boolean {
  return item.kind === 'user' || item.kind === 'refused'
}

/**
 * Consecutive items of the same author, one turn (one caption) each. A
 * failure speaks as the assistant: it gets a turn when the user spoke last.
 */
function toTurns(items: readonly ChatItem[], hasFailure: boolean): Turn[] {
  const turns: Turn[] = []
  for (const item of items) {
    const last = turns.at(-1)
    const target = last?.isUser === isUser(item) ? last : undefined
    if (target === undefined)
      turns.push({ isUser: isUser(item), items: [item] })
    else target.items.push(item)
  }
  if (hasFailure && turns.at(-1)?.isUser !== false) {
    turns.push({ isUser: false, items: [] })
  }
  return turns
}

/** The lines of a turn, and the failure that ended it as an alert */
function linesOf(
  turn: Turn,
  error: AssistantError | null,
  t: I18nApi['t']
): ReactNode[] {
  const lines: ReactNode[] = turn.items.map(item =>
    item.kind === 'refused' ? t('assistant.refused') : item.text
  )
  if (error !== null) {
    lines.push(<Alert severity="error">{t(`assistant.error.${error}`)}</Alert>)
  }
  return lines
}

function speakerOf(
  turn: Turn,
  t: I18nApi['t']
): { author: 'user' | 'assistant'; label: string } {
  return turn.isUser
    ? { author: 'user', label: t('assistant.you') }
    : { author: 'assistant', label: t('assistant.name') }
}

export interface AssistantTurnsProps {
  chat: AssistantConversation
  onDecide: (decision: 'approve' | 'refuse') => void
}

/**
 * The conversation: a turn per author, the failure and the buttons in the
 * last assistant turn.
 *
 * Used by: SearchAssistantCard
 */
export function AssistantTurns({
  chat,
  onDecide
}: AssistantTurnsProps): ReactElement {
  const { t } = useI18n()
  const turns = toTurns(chat.items, chat.error !== null)
  const isAsking = chat.pending !== null && !chat.canRetry

  return (
    <>
      {turns.map((turn, index) => {
        const isLastAssistant = index === turns.length - 1 && !turn.isUser
        const lines = linesOf(turn, isLastAssistant ? chat.error : null, t)
        return (
          <AssistantMessage
            // The list only grows: a turn keeps its place
            key={index}
            {...speakerOf(turn, t)}
            actions={
              <AssistantTurnActions
                isAsking={isLastAssistant && isAsking}
                canRetry={isLastAssistant && chat.canRetry}
                isBusy={chat.isBusy}
                onDecide={onDecide}
                onRetry={chat.retry}
              />
            }
          >
            {lines}
          </AssistantMessage>
        )
      })}
    </>
  )
}
