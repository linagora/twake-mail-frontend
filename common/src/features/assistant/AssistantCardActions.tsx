import type { ReactElement, RefObject } from 'react'

import type { SearchFilter } from '@common/features/search/searchFilter'

import { AssistantQuickActions } from './AssistantQuickActions'
import { AssistantTurnActions } from './AssistantTurnActions'
import type { AssistantConversation } from './useAssistantConversation'

export interface AssistantCardActionsProps {
  chat: AssistantConversation
  /** A call waits for Allow or Refuse */
  isAsking: boolean
  /** Allow, Refuse or Retry show instead of the quick actions */
  isAnswering: boolean
  filter: SearchFilter
  hasResults: boolean
  /** The reply field, not there while the first question has no answer */
  inputRef: RefObject<HTMLInputElement | null>
  toggleRef: RefObject<HTMLButtonElement | null>
}

/**
 * The line of buttons of the card: Allow, Refuse or Retry while the
 * conversation waits for them, else the quick actions.
 *
 * Used by: SearchAssistantCard
 */
export function AssistantCardActions({
  chat,
  isAsking,
  isAnswering,
  filter,
  hasResults,
  inputRef,
  toggleRef
}: AssistantCardActionsProps): ReactElement {
  // A button that goes away or is disabled drops the focus: the reply field
  // gets it, where the user goes on writing, or the toggle of the card while
  // there is no field yet (the first question failed)
  const keepFocus = (): void => {
    const target = inputRef.current ?? toggleRef.current
    target?.focus()
  }

  if (isAnswering) {
    return (
      <AssistantTurnActions
        isAsking={isAsking}
        canRetry={chat.canRetry}
        isBusy={chat.isBusy}
        onDecide={decision => {
          keepFocus()
          chat.decide(decision)
        }}
        onRetry={() => {
          // A conversation that starts again takes the reply field away
          if (chat.error === 'expired') toggleRef.current?.focus()
          else keepFocus()
          chat.retry()
        }}
      />
    )
  }
  return (
    <AssistantQuickActions
      filter={filter}
      isOffered={hasResults}
      isBusy={chat.isBusy}
      onPick={(prompt, label) => {
        keepFocus()
        chat.ask(prompt, label)
      }}
    />
  )
}
