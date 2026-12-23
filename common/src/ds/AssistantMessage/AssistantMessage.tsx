// Upstream to twake-ui: yes. A turn of a conversation with an assistant: the
// user's on the right in a tinted bubble and in secondary text, the
// assistant's on the left in body text, each under a caption that names who
// speaks, so that nothing relies on the colour or the side alone. Several
// lines (answer, request, failure) share one turn.
import { Box, Typography } from '@linagora/twake-mui'
import { Children, type ReactElement, type ReactNode } from 'react'

const ITEM_SX = { display: 'flex', flexDirection: 'column', gap: 0.5 } as const

const BUBBLE_SX = {
  px: 1.5,
  py: 1,
  borderRadius: '12px',
  bgcolor: 'action.hover',
  maxWidth: '85%'
} as const

/** Line breaks of an answer are kept, long words wrap */
const TEXT_SX = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } as const

export interface AssistantMessageProps {
  author: 'user' | 'assistant'
  /** Who speaks ("You", "Assistant"): the caption and the name of the group */
  label: string
  /** The lines of the turn: each child is one line, e.g. a text */
  children: ReactNode
  /** No visible caption: the group keeps its name, and something else says who speaks */
  hasHiddenCaption?: boolean
}

/**
 * One turn of the conversation: a named group (`role="group"`) holding a
 * caption and its lines. The caption is hidden from screen
 * readers, the group's name says it.
 *
 * Used by: AssistantTurns
 */
export function AssistantMessage({
  author,
  label,
  children,
  hasHiddenCaption = false
}: AssistantMessageProps): ReactElement {
  const isUser = author === 'user'
  const lines = Children.toArray(children)
  return (
    <Box
      role="group"
      aria-label={label}
      sx={{ ...ITEM_SX, alignItems: isUser ? 'flex-end' : 'flex-start' }}
    >
      {hasHiddenCaption ? null : (
        <Typography variant="caption" color="text.secondary" aria-hidden="true">
          {label}
        </Typography>
      )}
      <Box sx={isUser ? BUBBLE_SX : undefined}>
        {lines.map((line, index) => (
          <Typography
            key={index}
            component="div"
            variant="body2"
            color={isUser ? 'text.secondary' : 'text.primary'}
            sx={TEXT_SX}
          >
            {line}
          </Typography>
        ))}
      </Box>
    </Box>
  )
}
