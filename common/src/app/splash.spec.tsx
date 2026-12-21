import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'

import { isSplashShown, paintSplash } from '@common/testing/paintSplash'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { dismissSplash, SPLASH_FADE_MS, useDismissSplash } from './splash'

function mockReducedMotion(isReduced: boolean): void {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: query === '(prefers-reduced-motion: reduce)' && isReduced
    }) as MediaQueryList // SAFETY: matches is the only property read
}

function Screen(): ReactElement {
  const [isReady, setIsReady] = useState(false)
  useDismissSplash(isReady)
  return (
    <button
      type="button"
      onClick={() => {
        setIsReady(true)
      }}
    >
      Ready
    </button>
  )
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
    jest.advanceTimersByTime(SPLASH_FADE_MS - 1)
    expect(splash).toBeInTheDocument()
    jest.advanceTimersByTime(1)
    expect(splash).not.toBeInTheDocument()
  })

  it('removes it at once when the user asks for less motion', () => {
    mockReducedMotion(true)
    const splash = paintSplash()

    dismissSplash()

    expect(splash).not.toBeInTheDocument()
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

  it('keeps the splash until the screen is ready, then removes it', async () => {
    const splash = paintSplash()
    renderWithProviders(<Screen />)

    expect(isSplashShown()).toBe(true)

    await userEvent.click(screen.getByRole('button', { name: 'Ready' }))
    expect(splash).not.toBeInTheDocument()
  })
})
