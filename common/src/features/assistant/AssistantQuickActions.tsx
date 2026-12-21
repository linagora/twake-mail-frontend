import { Button, Stack } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import type { SearchFilter } from '@common/features/search/searchFilter'
import { useI18n } from '@common/i18n/useI18n'

import { quickActionsFor } from './quickActions'

export interface AssistantQuickActionsProps {
  /** The search the actions fit */
  filter: SearchFilter
  /** The card offers them: the search found emails and nothing waits for Allow */
  isOffered: boolean
  /** The assistant is working: the buttons wait */
  isBusy: boolean
  /** The prompt the assistant gets, and the label the user sees as theirs */
  onPick: (prompt: string, label: string) => void
}

/**
 * The quick actions of the card, one outlined button each. A click sends the
 * prompt of the action; the conversation shows its label as what the user
 * said.
 *
 * Used by: SearchAssistantCard
 */
export function AssistantQuickActions({
  filter,
  isOffered,
  isBusy,
  onPick
}: AssistantQuickActionsProps): ReactElement | null {
  const { t } = useI18n()
  const actions = isOffered ? quickActionsFor(filter) : []
  if (actions.length === 0) return null
  return (
    <Stack direction="row" spacing={1} useFlexGap className="u-flex-wrap">
      {actions.map(id => (
        <Button
          key={id}
          size="small"
          variant="outlined"
          disabled={isBusy}
          onClick={() => {
            onPick(
              t(`assistant.quickActions.${id}.prompt`),
              t(`assistant.quickActions.${id}.label`)
            )
          }}
        >
          {t(`assistant.quickActions.${id}.label`)}
        </Button>
      ))}
    </Stack>
  )
}
