import fs from 'node:fs'
import path from 'node:path'

import { JSDOM, type DOMWindow } from 'jsdom'

// A .spec.ts runs in Node, where jsdom loads: each test opens index.html in
// a page of its own, its inline scripts run as in a browser
const INDEX_HTML = fs
  .readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8')
  .replaceAll('<%= assetPrefix %>', '')

interface BootPage {
  window: DOMWindow
  /** Runs the timers the inline scripts started */
  runTimers: () => void
}

/** Loads index.html with its inline scripts, before the bundle arrives */
function loadIndexHtml({
  storedLanguage = null,
  browserLanguages = ['en-US'],
  url = 'https://mail.example.com/'
}: {
  storedLanguage?: string | null
  browserLanguages?: string[]
  url?: string
} = {}): BootPage {
  const timers: (() => void)[] = []
  const { window } = new JSDOM(INDEX_HTML, {
    runScripts: 'dangerously',
    url,
    beforeParse(beforeWindow) {
      if (storedLanguage !== null) {
        beforeWindow.localStorage.setItem('lang', storedLanguage)
      }
      Object.defineProperty(beforeWindow.navigator, 'languages', {
        value: browserLanguages
      })
      beforeWindow.matchMedia = (): MediaQueryList =>
        new beforeWindow.EventTarget() as MediaQueryList // SAFETY: matches is read as falsy
      beforeWindow.setTimeout = ((callback: () => void): number => {
        timers.push(callback)
        return timers.length
      }) as typeof beforeWindow.setTimeout // SAFETY: test double of the timer
    }
  })
  return {
    window,
    runTimers: () => timers.splice(0).forEach(callback => callback())
  }
}

function bootStatus(window: DOMWindow): HTMLElement | null {
  return window.document.querySelector('#root [role="status"]')
}

function bootStatusText(window: DOMWindow): string | undefined {
  return bootStatus(window)?.textContent.trim()
}

describe('index.html boot shell', () => {
  it('shows a status text and a spinner before the bundle is loaded', () => {
    const { window } = loadIndexHtml()

    const status = bootStatus(window)
    expect(status?.getAttribute('aria-live')).toBe('polite')
    expect(status?.textContent.trim()).toBe('Loading... Please wait!')
    expect(
      status?.querySelector('.boot-spinner')?.getAttribute('aria-hidden')
    ).toBe('true')
  })

  it('speaks the language chosen in this browser', () => {
    const { window } = loadIndexHtml({ storedLanguage: 'fr' })

    const text = window.document.getElementById('boot-text')
    expect(text?.textContent).toBe('Chargement... Veuillez patienter !')
    expect(text?.getAttribute('lang')).toBe('fr')
  })

  it('falls back on the language of the browser, then on English', () => {
    expect(
      bootStatusText(loadIndexHtml({ browserLanguages: ['de-DE'] }).window)
    ).toBe('Lädt... Bitte warten!')
    expect(
      bootStatusText(loadIndexHtml({ browserLanguages: ['ar', 'ja'] }).window)
    ).toBe('Loading... Please wait!')
  })

  it('asks to check the connection when the bundle is slow', () => {
    const { window, runTimers } = loadIndexHtml({ storedLanguage: 'es' })

    runTimers()

    expect(bootStatusText(window)).toBe(
      'Todavía cargando. Compruebe su conexión.'
    )
  })
})

describe('index.html fallback page', () => {
  /** Shows the fallback page, as a promise rejected before React renders */
  function showFallback(window: DOMWindow): HTMLButtonElement {
    window.dispatchEvent(new window.Event('unhandledrejection'))
    const button =
      window.document.querySelector<HTMLButtonElement>('.fallback-btn')
    if (button === null) throw new Error('.fallback-btn not found')
    return button
  }

  it('reloads the current path without its query nor its hash', () => {
    const { window } = loadIndexHtml({
      url: 'https://mail.example.com/inbox#reading'
    })

    showFallback(window).click()

    // jsdom only follows a navigation within the document: dropping the hash
    expect(window.location.href).toBe('https://mail.example.com/inbox')
  })

  it('stays on the origin of the app when the path starts with "//"', () => {
    const { window } = loadIndexHtml({
      url: 'https://mail.example.com//evil.example/x#reading'
    })

    showFallback(window).click()

    expect(window.location.href).toBe(
      'https://mail.example.com//evil.example/x'
    )
  })
})
