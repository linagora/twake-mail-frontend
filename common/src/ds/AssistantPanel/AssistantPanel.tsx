// Upstream to twake-ui: yes. A foldable card, in the flow of the page, that
// holds the conversation with an assistant: a header that is the toggle, the
// lines of the conversation in a scroller of bounded height, a hidden polite
// live region that announces the latest thing said, and a footer of
// buttons and fields. twake-mui has no such panel.
import { Icon, Assistant, Bottom, Right } from '@linagora/twake-icons'
import { Box, ButtonBase, Typography } from '@linagora/twake-mui'
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'

import { VISUALLY_HIDDEN } from '@/ds/MessageAlert/visuallyHidden'

const CARD_SX = {
  flexShrink: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 0.5,
  mx: { xs: 1, md: 2 },
  my: 1,
  p: 1,
  borderRadius: '16px',
  border: 1,
  borderColor: 'divider',
  bgcolor: 'background.paper',
  color: 'text.primary'
} as const

const TOGGLE_SX = {
  alignSelf: 'stretch',
  justifyContent: 'flex-start',
  gap: 1,
  minHeight: 32,
  px: 0.5,
  borderRadius: '8px',
  color: 'text.primary'
} as const

// The room of the answer is kept while it loads, so that the results under
// the card do not move when it arrives; a longer answer scrolls inside.
const CONTENT_SX = {
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
  minHeight: { xs: '3.5rem', md: '4.5rem' },
  maxHeight: { xs: '6rem', md: '12rem' },
  overflowY: 'auto',
  px: 0.5,
  overflowWrap: 'anywhere'
} as const

// The room of the quick actions and of the reply field, kept for the same
// reason: they come with the first answer.
const ACTIONS_SX = {
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
  minHeight: '5.5rem',
  px: 0.5
} as const

export interface AssistantPanelProps {
  /** Name of the region ("Assistant") */
  label: string
  /** Name of the toggle, which is its visible text too */
  toggleLabel: string
  isExpanded: boolean
  onToggle: () => void
  /** The latest thing said, announced politely and nothing else; none when empty */
  announcement?: string
  /**
   * Changes when a line is added: the scroller then shows the start of the
   * last line, where the new answer begins
   */
  scrollKey?: number
  /** The conversation, shown outside of any live region */
  children?: ReactNode
  /** Quick actions and the reply field, under the conversation */
  actions?: ReactNode
  'data-testid'?: string
  toggleTestId?: string
}

/**
 * The card of an assistant above the content it speaks about. Its header is
 * a button (`aria-expanded`) that folds what is under it. The live region
 * is mounted even while folded and empty (a live region only announces what
 * changes in an element that was already there): it holds the latest thing
 * said, so that the buttons and the older lines are never read again. The
 * browsers let the keyboard scroll the conversation (it holds no control of
 * its own); the card never takes the focus when it shows. No
 * animation, so nothing to calm under `prefers-reduced-motion`.
 *
 * Used by: SearchAssistantCard
 */
export function AssistantPanel({
  label,
  toggleLabel,
  isExpanded,
  onToggle,
  announcement,
  scrollKey,
  children,
  actions,
  'data-testid': testId,
  toggleTestId
}: AssistantPanelProps): ReactElement {
  const contentRef = useRef<HTMLDivElement>(null)

  // Scrolls the scroller itself, not the page (`scrollIntoView` would move
  // the results the user is reading); a jump, so no motion to calm
  useEffect(() => {
    const content = contentRef.current
    if (content === null) return
    const last = content.lastElementChild
    if (last === null) return
    content.scrollTop +=
      last.getBoundingClientRect().top - content.getBoundingClientRect().top
  }, [scrollKey, isExpanded])

  return (
    <Box
      component="section"
      aria-label={label}
      sx={CARD_SX}
      data-testid={testId}
    >
      <ButtonBase
        onClick={onToggle}
        aria-expanded={isExpanded}
        sx={TOGGLE_SX}
        data-testid={toggleTestId}
      >
        <Icon icon={Assistant} size={20} />
        <Typography component="span" variant="subtitle2">
          {toggleLabel}
        </Typography>
        <Icon icon={isExpanded ? Bottom : Right} size={16} />
      </ButtonBase>
      <Box role="status" sx={VISUALLY_HIDDEN}>
        {announcement}
      </Box>
      {isExpanded ? (
        <>
          <Box ref={contentRef} sx={CONTENT_SX}>
            {children}
          </Box>
          <Box sx={ACTIONS_SX}>{actions}</Box>
        </>
      ) : null}
    </Box>
  )
}
