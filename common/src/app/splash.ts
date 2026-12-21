import { useEffect } from 'react'

/** The splash `public/index.html` paints over the page until the app is ready */
export const SPLASH_ID = 'splash'

/** The `transition` of `.splash` in `public/index.html` */
export const SPLASH_FADE_MS = 200

/**
 * Fades the splash out into the page under it, at once when the user asks
 * for less motion. Nothing on a page without one (the facade of a team
 * mailbox, the intents page) or once it is gone.
 */
export function dismissSplash(): void {
  const splash = document.getElementById(SPLASH_ID)
  if (splash === null) return
  // Set by `public/index.html` while the splash covers the app
  document.getElementById('root')?.removeAttribute('aria-busy')
  const isMotionReduced =
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (isMotionReduced) {
    splash.remove()
    return
  }
  splash.classList.add('splash-leaving')
  setTimeout(() => {
    splash.remove()
  }, SPLASH_FADE_MS)
}

/**
 * Ends the splash once `isReady`: the mail screens with their folders, and
 * every screen that is no loading view (errors, login form), which the
 * splash must never hide
 */
export function useDismissSplash(isReady = true): void {
  useEffect(() => {
    if (isReady) dismissSplash()
  }, [isReady])
}
