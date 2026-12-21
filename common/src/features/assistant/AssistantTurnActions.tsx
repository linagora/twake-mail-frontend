import { Button } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { useI18n } from '@common/i18n/useI18n'

export interface AssistantTurnActionsProps {
  /** An action waits for the user: Allow and Refuse */
  isAsking: boolean
  /** The last call failed and can be sent again: Retry */
  canRetry: boolean
  isBusy: boolean
  onDecide: (decision: 'approve' | 'refuse') => void
  onRetry: () => void
}

/**
 * The buttons that answer the assistant: Allow / Refuse for an action to
 * approve, Retry for a failed call. They go in the line of buttons of the
 * card, in place of the quick actions.
 *
 * Used by: SearchAssistantCard
 */
export function AssistantTurnActions({
  isAsking,
  canRetry,
  isBusy,
  onDecide,
  onRetry
}: AssistantTurnActionsProps): ReactElement | null {
  const { t } = useI18n()
  if (!isAsking && !canRetry) return null
  return (
    <>
      {isAsking ? (
        <>
          <Button
            size="small"
            variant="contained"
            disabled={isBusy}
            onClick={() => {
              onDecide('approve')
            }}
            data-testid="assistant-allow"
          >
            {t('assistant.allow')}
          </Button>
          <Button
            size="small"
            variant="outlined"
            disabled={isBusy}
            onClick={() => {
              onDecide('refuse')
            }}
            data-testid="assistant-refuse"
          >
            {t('assistant.refuse')}
          </Button>
        </>
      ) : null}
      {canRetry ? (
        <Button
          size="small"
          variant="outlined"
          disabled={isBusy}
          onClick={onRetry}
          data-testid="assistant-retry"
        >
          {t('assistant.retry')}
        </Button>
      ) : null}
    </>
  )
}
