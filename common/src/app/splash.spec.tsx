import { render } from '@testing-library/react'
import type { ReactElement } from 'react'

import { isSplashShown, paintSplash } from '@common/testing/paintSplash'

import { dismissSplash, SPLASH_FADE_MS, useDismissSplash } from './splash'

function mockReducedMotion(isReduced: boolean): void {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: query === '(prefers-reduced-motion: reduce)' && isReduced
    }) as MediaQueryList // SAFETY: matches is the only property read
}

function Screen({ isReady }: { isReady: boolean }): ReactElement {
  useDismissSplash(isReady)
  return <p>Screen</p>
}

describe('dismissSplash', () => {
  afterEach(() => {
    jest.useRealTimers()
    Reflect.deleteProperty(window, 'matchMedia')
    document.getElementById('splash')?.remove()
  })

  it('fades the splash out, then removes it', () => {
    jest.useFakeTimers()
    mockReducedMotion(false)
    const splash = paintSplash()

    dismissSplash()

    expect(splash).toHaveClass('splash-leaving')
    jest.advanceTimersByTime(SPLASH_FADE_MS)
    expect(isSplashShown()).toBe(false)
  })

  it('removes it at once when the user asks for less motion', () => {
    mockReducedMotion(true)
    paintSplash()

    dismissSplash()

    expect(isSplashShown()).toBe(false)
  })

  it('tells that the app is no longer busy as soon as it starts leaving', () => {
    jest.useFakeTimers()
    mockReducedMotion(false)
    const root = document.createElement('div')
    root.id = 'root'
    root.setAttribute('aria-busy', 'true')
    document.body.append(root)
    paintSplash()

    dismissSplash()

    expect(root.hasAttribute('aria-busy')).toBe(false)
    root.remove()
  })

  it('does nothing on a page without a splash', () => {
    expect(() => {
      dismissSplash()
    }).not.toThrow()
  })
})

describe('useDismissSplash', () => {
  afterEach(() => {
    document.getElementById('splash')?.remove()
  })

  it('keeps the splash until the screen is ready, then removes it', () => {
    paintSplash()
    const { rerender } = render(<Screen isReady={false} />)

    expect(isSplashShown()).toBe(true)

    rerender(<Screen isReady />)
    expect(isSplashShown()).toBe(false)
  })
})
