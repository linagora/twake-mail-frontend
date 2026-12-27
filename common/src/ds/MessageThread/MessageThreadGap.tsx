// Upstream to twake-ui: yes, with `MessageThread`.
import { Box, Button } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { MESSAGE_TOGGLE_ATTRIBUTE } from './MessageThread'

const ITEM_SX = {
  borderTop: 1,
  borderColor: 'divider',
  '&:first-of-type': { borderTop: 0 }
} as const

const BUTTON_SX = { justifyContent: 'center', width: '100%', py: 1 } as const

export interface MessageThreadGapProps {
  /** What it shows, e.g. "12 more messages" */
  label: string
  /** Shows (some of) the messages it stands for */
  onReveal: () => void
  'data-testid'?: string
}

/**
 * Messages of a `MessageThread` not shown, in a row: one button, in the
 * list between the messages around it, showing them. The arrows move the
 * focus to it as to the toggle of a message.
 */
export function MessageThreadGap({
  label,
  onReveal,
  'data-testid': testId
}: MessageThreadGapProps): ReactElement {
  const toggleProps = { [MESSAGE_TOGGLE_ATTRIBUTE]: '' }
  return (
    <Box component="li" sx={ITEM_SX}>
      <Button
        variant="text"
        onClick={onReveal}
        sx={BUTTON_SX}
        {...toggleProps}
        data-testid={testId}
      >
        {label}
      </Button>
    </Box>
  )
}
