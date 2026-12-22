// Upstream to twake-ui: yes. A list and the item opened from it, one at a
// time or side by side depending on the room, is the master-detail pattern
// of every Twake app (mails, contacts, files); twake-mui has none.
import { Box, GlobalStyles, useMediaQuery } from '@linagora/twake-mui'
import type { CSSObject, Theme } from '@linagora/twake-mui'
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactElement,
  type ReactNode
} from 'react'

import {
  SCREEN_QUERIES,
  useSlideBreakpoint,
  useScreenSize
} from '@/ds/useScreenSize/useScreenSize'
import {
  clearViewTransitionDirection,
  REDUCED_MOTION_QUERY,
  VIEW_TRANSITION_DIRECTION_ATTRIBUTE,
  VIEW_TRANSITION_DURATION_MS
} from '@/ds/ViewTransition/viewTransition'

import { SplitListPane, type ListResizing } from './SplitListPane'

/**
 * `view-transition-name` of what changes when an item opens or closes: the
 * only pane of a one-at-a-time layout, the item pane beside the list
 */
const PANE_TRANSITION = 'list-detail-pane'
const ITEM_TRANSITION = 'list-detail-item'
const SINGLE_PANE_SX = { viewTransitionName: PANE_TRANSITION } as const
const ITEM_PANE_SX = { viewTransitionName: ITEM_TRANSITION } as const

const EASING = 'cubic-bezier(0.2, 0, 0, 1)'
const forward = `:root[${VIEW_TRANSITION_DIRECTION_ATTRIBUTE}="forward"]`
const backward = `:root[${VIEW_TRANSITION_DIRECTION_ATTRIBUTE}="backward"]`
const slide = (keyframes: string): string =>
  `${VIEW_TRANSITION_DURATION_MS}ms ${EASING} both ${keyframes}`
// Fade through: the old view goes, then the new one comes, never both
const FADE_OUT_MS = 90
const fadeOut = (keyframes: string): string =>
  `${FADE_OUT_MS}ms linear both ${keyframes}`
const fadeIn = (keyframes: string): string =>
  `${VIEW_TRANSITION_DURATION_MS - FADE_OUT_MS}ms ${EASING} ${FADE_OUT_MS}ms both ${keyframes}`

/**
 * The view transitions of a navigation run with `prepareViewTransition`:
 * - one view at a time below `slideBreakpoint` (900 px: phones, small
 *   tablets; 600 px under `WithoutTablets`): the item shows at once, and
 *   going back slides it down off the screen, over the list;
 * - otherwise (the item pane beside the list from 900 px, the item replacing
 *   the whole width on desktops): a lighter effect, the old view fading
 *   out, then the new one fading in with a short slide;
 * - a history traversal (back button of the browser) does not move;
 * - the rest of the page (top bar, sidebar) does not move, and nothing does
 *   with reduced motion; the pseudo-elements let the pointer through, the
 *   page under them is already the new one.
 */
function transitionStyles(theme: Theme, slideBreakpoint: number): CSSObject {
  return {
    '@keyframes list-detail-out-down': {
      to: { transform: 'translateY(100%)' }
    },
    '@keyframes list-detail-fade-out': { to: { opacity: 0 } },
    '@keyframes list-detail-fade-in-end': {
      from: { transform: 'translateX(24px)', opacity: 0 }
    },
    '@keyframes list-detail-fade-in-start': {
      from: { transform: 'translateX(-24px)', opacity: 0 }
    },
    '::view-transition': { pointerEvents: 'none' },
    '::view-transition-old(root), ::view-transition-new(root)': {
      animation: 'none'
    },
    // A transition without a direction (history traversal) does not move
    [`:root:not([${VIEW_TRANSITION_DIRECTION_ATTRIBUTE}])::view-transition-group(*), :root:not([${VIEW_TRANSITION_DIRECTION_ATTRIBUTE}])::view-transition-old(*), :root:not([${VIEW_TRANSITION_DIRECTION_ATTRIBUTE}])::view-transition-new(*)`]:
      { animation: 'none' },
    [`::view-transition-group(${PANE_TRANSITION}), ::view-transition-group(${ITEM_TRANSITION})`]:
      {
        animationDuration: `${VIEW_TRANSITION_DURATION_MS}ms`,
        // What slides stays within its pane
        overflow: 'clip'
      },
    // The panes are transparent: opaque pictures, or the one sliding over the
    // other would mix with it
    [`::view-transition-old(${PANE_TRANSITION}), ::view-transition-new(${PANE_TRANSITION}), ::view-transition-old(${ITEM_TRANSITION}), ::view-transition-new(${ITEM_TRANSITION})`]:
      { backgroundColor: theme.vars.palette.background.paper },
    // The pane leaving on top when going back
    [`${backward}::view-transition-old(${PANE_TRANSITION})`]: { zIndex: 1 },
    [`@media (max-width:${slideBreakpoint - 0.05}px)`]: {
      [`::view-transition-old(${PANE_TRANSITION}), ::view-transition-new(${PANE_TRANSITION})`]:
        { animation: 'none' },
      // Going back, the list stays where it lands (its group does not move
      // from the item's rectangle to its own) and the item, held by the
      // bottom it shares with the list, starts where it was and goes down
      [`${backward}::view-transition-group(${PANE_TRANSITION})`]: {
        animation: 'none',
        overflow: 'visible'
      },
      [`${backward}::view-transition-old(${PANE_TRANSITION})`]: {
        insetBlockStart: 'auto',
        insetBlockEnd: 0,
        animation: slide('list-detail-out-down')
      }
    },
    [`@media (min-width:${slideBreakpoint}px)`]: {
      [`::view-transition-old(${PANE_TRANSITION}), ::view-transition-old(${ITEM_TRANSITION})`]:
        { animation: fadeOut('list-detail-fade-out') },
      [`${forward}::view-transition-new(${PANE_TRANSITION}), ${forward}::view-transition-new(${ITEM_TRANSITION})`]:
        { animation: fadeIn('list-detail-fade-in-end') },
      [`${backward}::view-transition-new(${PANE_TRANSITION}), ${backward}::view-transition-new(${ITEM_TRANSITION})`]:
        { animation: fadeIn('list-detail-fade-in-start') }
    },
    [`@media ${REDUCED_MOTION_QUERY}`]: {
      '::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*)':
        { animation: 'none !important' }
    }
  }
}

const SplitOnDesktopContext = createContext(false)

/**
 * When `isEnabled`, the lists inside keep the open item beside them on
 * desktops too (1200 px and more), as on a large tablet
 */
export function SplitOnDesktop({
  isEnabled,
  children
}: {
  isEnabled: boolean
  children: ReactNode
}): ReactElement {
  return (
    <SplitOnDesktopContext.Provider value={isEnabled}>
      {children}
    </SplitOnDesktopContext.Provider>
  )
}

const ListResizingContext = createContext<ListResizing | null>(null)

/**
 * The lists inside, beside an open item, get a separator the user drags (or
 * moves with the arrow keys) to set their width, between
 * `MIN_SPLIT_LIST_WIDTH` and the room `MIN_SPLIT_ITEM_WIDTH` leaves. Without
 * it, the list is `SPLIT_LIST_WIDTH` wide.
 */
export function ResizableList({
  width,
  label,
  onResize,
  children
}: ListResizing & { children: ReactNode }): ReactElement {
  const resizing = useMemo(
    () => ({ width, label, onResize }),
    [width, label, onResize]
  )
  return (
    <ListResizingContext.Provider value={resizing}>
      {children}
    </ListResizingContext.Provider>
  )
}

/** Width of an element, following its changes (0 until measured) */
function useElementWidth(element: HTMLElement | null): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    if (element === null) return undefined
    const measure = (): void => {
      setWidth(element.clientWidth)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => {
        window.removeEventListener('resize', measure)
      }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [element])
  return width
}

/** Whether a list and the item opened from it are shown side by side */
export function useIsSplitLayout(): boolean {
  const screenSize = useScreenSize()
  const isSplitOnDesktop = useContext(SplitOnDesktopContext)
  // A desktop under `WithoutTablets` starts at 600 px: too narrow for both
  const isBelowDesktop = useMediaQuery(SCREEN_QUERIES.belowDesktop, {
    noSsr: true
  })
  return (
    screenSize === 'tabletLarge' ||
    (isSplitOnDesktop && screenSize === 'desktop' && !isBelowDesktop)
  )
}

export interface ListDetailLayoutProps {
  list: ReactNode
  /** The item opened from the list, null when none is */
  detail: ReactNode
  /** Beside the list when no item is open, on screens showing both */
  placeholder: ReactNode
}

function isFocusLost(): boolean {
  const active = document.activeElement
  return active === null || active === document.body || !active.isConnected
}

/**
 * A list and the item opened from it.
 *
 * - From 900 to 1199 px, side by side, as tmail-flutter does on large
 *   tablets: the list keeps its width, its scroll and its focus while items
 *   open beside it, and a placeholder fills the room when none is open.
 *   Under `ResizableList`, a separator between them sets the width of the
 *   list.
 *   Closing the item gives the focus back to where it was in the list.
 *   Desktops do the same under `SplitOnDesktop`.
 * - Otherwise one at a time, the item replacing the list: phones, small
 *   tablets, and desktops, where the list has the whole width.
 *
 * Only what is shown is rendered: nothing hidden can take the focus.
 * Navigations run as view transitions (`prepareViewTransition`) slide
 * between the list and the item, see `transitionStyles`.
 */
export function ListDetailLayout({
  list,
  detail,
  placeholder
}: ListDetailLayoutProps): ReactElement {
  const screenSize = useScreenSize()
  const slideBreakpoint = useSlideBreakpoint()
  const isSplit = useIsSplitLayout()
  // On desktops the pane is the scrolling area of the item: the view
  // transition snapshots a pane that does not move with the scroll, which it
  // would otherwise slide over the bars above it. Below, the page scrolls
  // (the sticky bars stick to it). A scrolling pane is positioned: its
  // absolute content (the text of a warning kept for screen readers) would
  // otherwise be placed by the main content, stretch it, and scroll the
  // whole page past the end of the item (#1371)
  const singlePaneClassName =
    screenSize === 'desktop'
      ? 'u-flex u-flex-column u-h-100 u-ov-auto u-pos-relative'
      : 'u-flex u-flex-column u-h-100'
  const hasDetail = detail !== null && detail !== undefined
  const lastListFocusRef = useRef<HTMLElement | null>(null)
  const hadDetailRef = useRef(hasDetail)
  const resizing = useContext(ListResizingContext)
  const [room, setRoom] = useState<HTMLElement | null>(null)
  const roomWidth = useElementWidth(room)

  useEffect(() => {
    const hadDetail = hadDetailRef.current
    hadDetailRef.current = hasDetail
    const target = lastListFocusRef.current
    if (
      isSplit &&
      hadDetail &&
      !hasDetail &&
      isFocusLost() &&
      target?.isConnected
    ) {
      target.focus()
    }
  }, [isSplit, hasDetail])

  // The back and forward buttons of the browser: no slide, mobile browsers
  // animate their own back gesture
  useEffect(() => {
    const handlePopState = (): void => {
      clearViewTransitionDirection()
    }
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const handleListFocus = (event: FocusEvent<HTMLElement>): void => {
    lastListFocusRef.current = event.target
  }

  const styles = (
    <GlobalStyles
      styles={(theme: Theme) => transitionStyles(theme, slideBreakpoint)}
    />
  )

  if (!isSplit) {
    // The same flex column as the parent of the layout: the list and the
    // item lay out as if they were its children
    return (
      <Box className={singlePaneClassName} sx={SINGLE_PANE_SX}>
        {styles}
        {hasDetail ? detail : list}
      </Box>
    )
  }

  return (
    <Box className="u-flex u-h-100" ref={setRoom}>
      {styles}
      <SplitListPane
        resizing={resizing}
        roomWidth={roomWidth}
        onFocus={handleListFocus}
      >
        {list}
      </SplitListPane>
      <Box
        className="u-flex-auto u-h-100 u-ov-auto u-pos-relative"
        sx={ITEM_PANE_SX}
      >
        {hasDetail ? detail : placeholder}
      </Box>
    </Box>
  )
}
