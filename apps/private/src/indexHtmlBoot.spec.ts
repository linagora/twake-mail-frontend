import fs from 'node:fs'
import path from 'node:path'

import { JSDOM, type DOMWindow } from 'jsdom'

// A .spec.ts runs in Node, where jsdom loads: each test opens index.html in
// a page of its own, its inline scripts run as in a browser
const INDEX_HTML = fs
  .readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8')
  .replaceAll('<%= assetPrefix %>', '')
const FAVICON_SVG = fs.readFileSync(
  path.resolve(__dirname, '../../../public/favicon.svg'),
  'utf8'
)

const SLOW_AFTER_MS = 8000
const SPLASH_MAX_MS = 20000
/** The key index.html reads; indexHtml.spec checks twake-oidc uses it */
const PENDING_LOGIN_KEY = 'redirectState'

interface BootPage {
  window: DOMWindow
  /** Runs the timers the inline scripts started, up to `elapsedMs` */
  runTimers: (elapsedMs?: number) => void
}

/** Loads index.html with its inline scripts, before the bundle arrives */
function loadIndexHtml({
  url = 'https://mail.example.com/',
  storedLanguage = null,
  storedTheme = null,
  pendingLogin = null,
  browserLanguages = ['en-US']
}: {
  url?: string
  storedLanguage?: string | null
  storedTheme?: string | null
  /** What @linagora/twake-oidc keeps of a login during the SSO round trip */
  pendingLogin?: string | null
  browserLanguages?: string[]
} = {}): BootPage {
  const timers: { callback: () => void; delay: number }[] = []
  const { window } = new JSDOM(INDEX_HTML, {
    runScripts: 'dangerously',
    url,
    beforeParse(beforeWindow) {
      if (storedLanguage !== null) {
        beforeWindow.localStorage.setItem('lang', storedLanguage)
      }
      if (pendingLogin !== null) {
        beforeWindow.sessionStorage.setItem(PENDING_LOGIN_KEY, pendingLogin)
      }
      if (storedTheme !== null) {
        beforeWindow.localStorage.setItem(
          'twake-mail.preferences.theme',
          storedTheme
        )
      }
      Object.defineProperty(beforeWindow.navigator, 'languages', {
        value: browserLanguages
      })
      beforeWindow.matchMedia = (): MediaQueryList =>
        new beforeWindow.EventTarget() as MediaQueryList // SAFETY: matches is read as falsy
      beforeWindow.setTimeout = ((
        callback: () => void,
        delay: number
      ): number => {
        timers.push({ callback, delay })
        return timers.length
      }) as typeof beforeWindow.setTimeout // SAFETY: test double of the timer
    }
  })
  return {
    window,
    runTimers: (elapsedMs = Infinity) => {
      timers
        .filter(timer => timer.delay <= elapsedMs)
        .forEach(timer => {
          timer.callback()
        })
    }
  }
}

function bootStatus(window: DOMWindow): HTMLElement | null {
  return window.document.querySelector('#root [role="status"]')
}

function bootStatusText(window: DOMWindow): string | undefined {
  return bootStatus(window)?.textContent.trim()
}

function splash(window: DOMWindow): HTMLElement | null {
  return window.document.getElementById('splash')
}

function splashStyle(window: DOMWindow): CSSStyleDeclaration {
  const shown = splash(window)
  if (shown === null) throw new Error('No splash')
  return window.getComputedStyle(shown)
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

describe('index.html splash', () => {
  it('covers the page with the icon of Twake Mail on the background of the page', () => {
    const { window } = loadIndexHtml()

    const shown = splash(window)
    expect(shown?.parentElement).toBe(window.document.body)
    // Drawn with the page, not fetched after it: the icon of favicon.svg
    const icon = shown?.querySelector('svg.splash-icon')
    expect(icon?.getAttribute('aria-hidden')).toBe('true')
    expect(icon?.innerHTML.replace(/\s+/g, ' ')).toBe(
      new JSDOM(FAVICON_SVG).window.document
        .querySelector('svg')
        ?.innerHTML.replace(/\s+/g, ' ')
    )
    expect(splashStyle(window).position).toBe('fixed')
    expect(splashStyle(window).backgroundColor).toBe('rgb(243, 246, 249)')
  })

  it('takes the background of the dark colour scheme', () => {
    const { window } = loadIndexHtml({ storedTheme: 'dark' })

    expect(splashStyle(window).backgroundColor).toBe('rgb(44, 48, 57)')
  })

  it.each([
    ['the facade of a team mailbox', '/embed/team-mailboxes/team-1'],
    ['the intents page', '/intents?intent=abc'],
    ['the login callback of the intents page', '/intents/callback?code=abc']
  ])('leaves %s to the boot shell', (_, pathname) => {
    const { window } = loadIndexHtml({
      url: `https://mail.example.com${pathname}`
    })

    expect(splash(window)).toBe(null)
    expect(bootStatusText(window)).toBe('Loading... Please wait!')
    expect(
      window.document.getElementById('root')?.hasAttribute('aria-busy')
    ).toBe(false)
  })

  describe('on a login callback', () => {
    const pendingFor = (returnTo: string): string =>
      JSON.stringify({ code_verifier: 'verifier', state: 's', returnTo })

    it.each([
      ['of the facade', '/callback', '/embed/team-mailboxes/team-1'],
      ['of the intents page', '/intents/callback', '/intents?intent=abc']
    ])('leaves the one %s to the boot shell', (_, pathname, returnTo) => {
      const { window } = loadIndexHtml({
        url: `https://mail.example.com${pathname}?code=c&state=s`,
        pendingLogin: pendingFor(returnTo)
      })

      expect(splash(window)).toBe(null)
      expect(bootStatusText(window)).toBe('Loading... Please wait!')
    })

    it.each([
      ['of the webmail', pendingFor('/mailbox/inbox')],
      ['without a pending login', null],
      ['whose pending login is unreadable', '{not json'],
      ['whose pending login has no return path', '{"state":"s"}']
    ])('shows the splash on the one %s', (_, pendingLogin) => {
      const { window } = loadIndexHtml({
        url: 'https://mail.example.com/callback?code=c&state=s',
        pendingLogin
      })

      expect(splash(window)).not.toBe(null)
    })

    it('shows the splash outside a callback, a login of the facade pending', () => {
      const { window } = loadIndexHtml({
        pendingLogin: pendingFor('/embed/team-mailboxes/team-1')
      })

      expect(splash(window)).not.toBe(null)
    })
  })

  it('asks to check the connection under the icon when the page is slow', () => {
    const { window, runTimers } = loadIndexHtml({ storedLanguage: 'fr' })
    const text = window.document.getElementById('splash-text')
    expect(text?.getAttribute('role')).toBe('status')
    expect(text?.classList.contains('splash-text-slow')).toBe(false)

    runTimers(SLOW_AFTER_MS)

    expect(text?.textContent).toBe(
      'Chargement toujours en cours. Vérifiez votre connexion.'
    )
    expect(text?.classList.contains('splash-text-slow')).toBe(true)
    expect(text?.parentElement).toBe(splash(window))
  })

  it('leaves after a while, should the app never end it', () => {
    const { window, runTimers } = loadIndexHtml()

    runTimers(SPLASH_MAX_MS - 1)
    expect(splash(window)).not.toBe(null)

    runTimers(SPLASH_MAX_MS)
    expect(splash(window)).toBe(null)
    expect(window.document.documentElement.hasAttribute('data-splash')).toBe(
      false
    )
    expect(
      window.document.getElementById('root')?.hasAttribute('aria-busy')
    ).toBe(false)
  })

  it('tells that the app under it is still loading', () => {
    const { window } = loadIndexHtml()

    expect(
      window.document.getElementById('root')?.getAttribute('aria-busy')
    ).toBe('true')
  })

  it('shows in the frame of Twake Workplace too', () => {
    const { window: workplace } = new JSDOM('<iframe></iframe>', {
      runScripts: 'dangerously',
      url: 'https://workplace.example.com/'
    })
    const frame = workplace.document.querySelector('iframe')?.contentWindow
    if (!frame) throw new Error('No frame')
    frame.matchMedia = (): MediaQueryList =>
      ({ matches: false }) as MediaQueryList // SAFETY: matches is the only property read

    frame.document.open()
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- jsdom loads no srcdoc: the only way to run the page in a frame
    frame.document.write(INDEX_HTML)
    frame.document.close()

    expect(frame.self === frame.top).toBe(false)
    expect(frame.document.getElementById('splash')).not.toBe(null)
    expect(frame.document.documentElement.hasAttribute('data-splash')).toBe(
      true
    )
    workplace.close()
  })

  it('leaves the "updated" screen in sight when the bundle fails to load', () => {
    const { window } = loadIndexHtml()

    window.dispatchEvent(
      new window.ErrorEvent('error', {
        message: "Unexpected token '<'",
        filename: 'https://mail.example.com/static/js/index.js'
      })
    )

    expect(window.document.querySelector('.fallback-container')).not.toBe(null)
    expect(splash(window)).toBe(null)
  })
})
