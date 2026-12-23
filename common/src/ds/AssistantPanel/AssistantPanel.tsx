// Upstream to twake-ui: yes. A foldable card, in the flow of the page, that
// holds the conversation with an assistant: a header that is the toggle, the
// lines of the conversation in a scroller of bounded height, a hidden polite
// live region that announces the latest thing said, one line of buttons and
// a footer (the reply field). twake-mui has no such panel.
import { Icon, Bottom, Right } from '@linagora/twake-icons'
import { Box, ButtonBase, Typography } from '@linagora/twake-mui'
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject
} from 'react'

import { AssistantIcon } from '@/ds/AssistantIcon/AssistantIcon'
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

/** Height of the answer until the user says something: 3 lines whole on a phone */
const FIXED_ANSWER_HEIGHT = '5.5rem'

// Until the user has sent something the answer area has one height, whatever
// it holds (loading, 3 lines, 15 lines, an error): the results under the card
// do not move. After that it may grow, up to a bound, and scrolls inside.
const ANSWER_SX = {
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
  minHeight: FIXED_ANSWER_HEIGHT,
  maxHeight: { xs: '8rem', md: '14rem' },
  overflowY: 'auto',
  px: 0.5,
  overflowWrap: 'anywhere'
} as const

// One line of constant height that scrolls sideways when it is too narrow
// (no scrollbar, which would add height). The padding is the room of the
// focus ring of a button (3 px + 2 px offset, ds/FocusIndicator) that the
// scrolling box would clip; the equal negative margin gives it back, so the
// row takes the same place in the card.
const ACTIONS_SX = {
  display: 'flex',
  flexWrap: 'nowrap',
  alignItems: 'center',
  gap: 1,
  height: 52,
  p: '6px',
  m: '-6px',
  scrollPaddingInline: '6px',
  overflowX: 'auto',
  overflowY: 'hidden',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
  '& > *': { flexShrink: 0, whiteSpace: 'nowrap' }
} as const

/** The height of the field of `AssistantField`, kept before it shows */
const FOOTER_HEIGHT = 40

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
  /** Reaches the toggle, to give it the focus back */
  toggleRef?: Ref<HTMLButtonElement>
  /** The conversation, shown outside of any live region */
  children?: ReactNode
  /** One line of buttons under the conversation (quick actions, Allow…) */
  actions?: ReactNode
  /** Keeps the room of the line of buttons while it has none to show */
  hasActionsRoom?: boolean
  /** What closes the card, under the buttons (the reply field) */
  footer?: ReactNode
  /** Keeps the room of the footer while it is not shown */
  hasFooterRoom?: boolean
  /** The answer has a fixed height (the user has not sent anything yet) */
  isHeightFixed?: boolean
  'data-testid'?: string
  toggleTestId?: string
}

/**
 * The scroller of the conversation: brings the start of the last line into
 * view when a line is added, and makes it a tab stop while it overflows.
 */
function useScroller(
  scrollKey: number | undefined,
  announcement: string | undefined,
  isExpanded: boolean,
  isHeightFixed: boolean,
  label: string
): {
  contentRef: RefObject<HTMLDivElement | null>
  /** What makes the scroller a named tab stop, none while it all shows */
  tabStopProps: { role?: 'group'; 'aria-label'?: string; tabIndex?: 0 }
} {
  const contentRef = useRef<HTMLDivElement>(null)
  const [isScrollable, setScrollable] = useState(false)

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

  // The keyboard reaches a scroller that overflows, in every browser (Safari
  // does not make it a tab stop by itself); one that does not, takes none
  useEffect(() => {
    const content = contentRef.current
    if (content === null) return
    const measure = (): void => {
      setScrollable(content.scrollHeight > content.clientHeight)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    // A narrower window wraps the lines again; the box of a fixed height does
    // not change when its text does, so the lines are observed too
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    for (const line of content.children) observer.observe(line)
    return () => {
      observer.disconnect()
    }
    // What says the lines changed, not `children`: they are new on every
    // keystroke in the reply field, and each run here forces a layout
  }, [scrollKey, announcement, isExpanded, isHeightFixed])

  return {
    contentRef,
    tabStopProps: isScrollable
      ? { role: 'group', 'aria-label': label, tabIndex: 0 }
      : {}
  }
}

/**
 * The card of an assistant above the content it speaks about. Its header is
 * a button (`aria-expanded`) that folds what is under it. The live region
 * is mounted even while folded and empty (a live region only announces what
 * changes in an element that was already there): it holds the latest thing
 * said, so that the buttons and the older lines are never read again. The
 * answer area is a tab stop only while it overflows (it holds no control, and
 * Safari does not focus a scroller by itself); the card never takes the focus
 * when it shows. No animation, so nothing to calm under
 * `prefers-reduced-motion`.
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
  hasActionsRoom = false,
  footer,
  hasFooterRoom = false,
  isHeightFixed = false,
  'data-testid': testId,
  toggleTestId,
  toggleRef
}: AssistantPanelProps): ReactElement {
  const { contentRef, tabStopProps } = useScroller(
    scrollKey,
    announcement,
    isExpanded,
    isHeightFixed,
    label
  )

  return (
    <Box
      component="section"
      aria-label={label}
      sx={CARD_SX}
      data-testid={testId}
    >
      <ButtonBase
        ref={toggleRef}
        onClick={onToggle}
        aria-expanded={isExpanded}
        sx={TOGGLE_SX}
        data-testid={toggleTestId}
      >
        <AssistantIcon size={20} />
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
          <Box
            ref={contentRef}
            {...tabStopProps}
            sx={{
              ...ANSWER_SX,
              ...(isHeightFixed ? { height: FIXED_ANSWER_HEIGHT } : {})
            }}
          >
            {children}
          </Box>
          {actions || hasActionsRoom ? (
            <Box sx={ACTIONS_SX}>{actions}</Box>
          ) : null}
          {footer || hasFooterRoom ? (
            <Box sx={{ minHeight: FOOTER_HEIGHT }}>{footer}</Box>
          ) : null}
        </>
      ) : null}
    </Box>
  )
}
