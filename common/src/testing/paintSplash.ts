import { SPLASH_ID } from '@common/app/splash'

/** The splash `public/index.html` paints, for the screens that end it */
export function paintSplash(): HTMLElement {
  const splash = document.createElement('div')
  splash.id = SPLASH_ID
  document.body.append(splash)
  return splash
}

/** Still covering the page: neither gone nor fading out */
export function isSplashShown(): boolean {
  const splash = document.getElementById(SPLASH_ID)
  return splash !== null && !splash.classList.contains('splash-leaving')
}
