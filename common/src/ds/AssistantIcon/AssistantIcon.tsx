// Upstream to twake-ui: yes. The star of the assistant of the Twake apps
// (Twake Chat, the Assistant app of the Workplace), as Twake Chat draws it:
// the coloured star of the icon set, replaced by the lottie animation of the
// star once that is ready, played once while the mouse is over the button
// that holds it. Ported from `src/ds/AssistantIcon` of twake-space-chat; the
// animation is `anim-scribe.json` there too.
import { AssistantColor, Icon } from '@linagora/twake-icons'
import { Box } from '@linagora/twake-mui'
import { useEffect, useRef, useState, type ReactElement } from 'react'

// The star of the set fills its box (18 px of 20), the first frame of the
// animation leaves margins (14.5 px of 20): measured in a browser at 20 px,
// so the still star is drawn smaller for both to look alike
const STILL_RATIO = 0.8

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/** Asked at each pointer entry: the setting may change while the page is open */
function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia(REDUCED_MOTION).matches
  )
}

function isMouse(event: Event): boolean {
  return (event as PointerEvent).pointerType === 'mouse'
}

/**
 * Draws the animation in `node`, still on its first frame, and plays it when
 * the mouse enters the button, link or menu item that holds the icon. Gives
 * back what stops it all (null when `isGone` says the icon left meanwhile).
 */
async function drawAnimation(
  node: HTMLElement,
  isGone: () => boolean,
  onDrawn: () => void
): Promise<(() => void) | null> {
  // The player and the animation are two lazy chunks: the light player has no
  // expressions, so it needs no `eval` (CSP); the animation is bundled data,
  // so it needs no request and follows the path and hashes of the build
  const [{ default: lottie }, { default: animationData }] = await Promise.all([
    import('lottie-web/build/player/lottie_light'),
    import('./anim-scribe.json')
  ])
  if (isGone()) return null
  const animation = lottie.loadAnimation({
    container: node,
    renderer: 'svg',
    loop: false,
    autoplay: false,
    animationData
  })
  animation.addEventListener('DOMLoaded', () => {
    onDrawn()
    animation.goToAndStop(0, true)
  })
  const target = node.closest('button, a, [role="menuitem"]') ?? node
  const replay = (event: Event): void => {
    if (isMouse(event) && !prefersReducedMotion()) {
      animation.goToAndPlay(0, true)
    }
  }
  const rest = (): void => {
    animation.goToAndStop(0, true)
  }
  target.addEventListener('pointerenter', replay)
  target.addEventListener('pointerleave', rest)
  return () => {
    target.removeEventListener('pointerenter', replay)
    target.removeEventListener('pointerleave', rest)
    animation.destroy()
  }
}

export interface AssistantIconProps {
  /** Side of the icon, in px */
  size?: number
}

/**
 * The icon of the assistant: the still coloured star until the animation is
 * drawn (the same star as its first frame, so nothing changes colour), then
 * the animation, which plays once when the mouse enters the button around it
 * and does not for a finger, a pen or under reduced motion. When the player
 * or the animation cannot load, the still star stays, with no error.
 *
 * Used by: AssistantPanel
 */
export function AssistantIcon({ size = 24 }: AssistantIconProps): ReactElement {
  const box = useRef<HTMLSpanElement>(null)
  const [isDrawn, setDrawn] = useState(false)

  // Synchronises with the player, which draws in the box outside of React
  useEffect(() => {
    const node = box.current
    if (node === null) return
    let isGone = false
    let stop: (() => void) | null = null
    drawAnimation(
      node,
      () => isGone,
      () => {
        setDrawn(true)
      }
    )
      .then(destroy => {
        stop = destroy
      })
      .catch(() => {
        // The still star stays: an icon is not worth an error
      })
    return () => {
      isGone = true
      stop?.()
    }
  }, [])

  return (
    <Box
      component="span"
      ref={box}
      aria-hidden
      data-testid="assistant-icon"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        width: size,
        height: size
      }}
    >
      {isDrawn ? null : (
        <Icon icon={AssistantColor} size={size * STILL_RATIO} />
      )}
    </Box>
  )
}
