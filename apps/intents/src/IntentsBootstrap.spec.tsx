import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { AppServicesProps } from '@common/app/AppServices'
import { completeConfig } from '@common/config/completeConfig'
import {
  resolveConfig,
  type AppConfig,
  type RuntimeConfigSource
} from '@common/config/config'

import type { IntentsPage } from './IntentsApp'
import { IntentsBootstrap } from './IntentsBootstrap'

jest.mock('@common/app/AppServices', () => ({
  AppServices: ({ auth, notesAtLoad, children }: AppServicesProps) => (
    <div
      data-testid="services"
      data-redirect-uri={auth.redirectUri}
      data-framed={auth.framed}
      data-notes={notesAtLoad}
    >
      {children}
    </div>
  )
}))
jest.mock('./IntentsApp', () => ({
  IntentsApp: ({ page }: { page: IntentsPage }) => (
    <div data-testid="app">
      intent {page.intentId ?? 'none'}
      {page.callbackUrl === null ? '' : ' after the SSO'}
    </div>
  )
}))
jest.mock('@common/config/completeConfig')

const completeConfigMock = jest.mocked(completeConfig)

const OIDC = {
  SERVER_URL: 'https://jmap.example.com',
  SSO_BASE_URL: 'https://sso.example.com',
  WEB_OIDC_CLIENT_ID: 'twake-mail'
}

function makeConfig(env: RuntimeConfigSource = OIDC): AppConfig {
  const result = resolveConfig(env, 'https://mail.example.com')
  if (!result.ok) throw new Error(result.errors.join(', '))
  return result.value
}

function renderAt(path: string, config: AppConfig = makeConfig()): void {
  window.history.replaceState(null, '', path)
  completeConfigMock.mockResolvedValue({ ok: true, value: config })
  render(<IntentsBootstrap config={config} />)
}

/** The login twake-oidc leaves pending during the SSO round trip */
function leavePendingLogin(returnTo: string): void {
  window.sessionStorage.setItem(
    'redirectState',
    JSON.stringify({
      code_verifier: 'verifier',
      state: 'state',
      returnTo,
      silent: true
    })
  )
}

describe('IntentsBootstrap', () => {
  afterEach(() => {
    window.sessionStorage.clear()
    window.history.replaceState(null, '', '/')
  })

  it('shows a progress indicator, then the intent of the address', async () => {
    renderAt('/intents?intent=intent-1')

    expect(screen.getByTestId('full-page-loader')).toBeInTheDocument()
    expect(await screen.findByTestId('app')).toHaveTextContent(
      'intent intent-1'
    )
    expect(screen.queryByTestId('full-page-loader')).toBe(null)
  })

  it('signs in with its own callback, and shows no release notes', async () => {
    renderAt('/intents?intent=intent-1')

    const services = await screen.findByTestId('services')
    expect(services).toHaveAttribute(
      'data-redirect-uri',
      'https://mail.example.com/intents/callback'
    )
    expect(services).toHaveAttribute('data-framed', 'false')
    expect(services).toHaveAttribute('data-notes', 'false')
  })

  it('starts in the basic mode too, without a redirect URI', async () => {
    renderAt(
      '/intents?intent=intent-1',
      makeConfig({ SERVER_URL: 'https://jmap.example.com', AUTH_MODE: 'basic' })
    )

    expect(await screen.findByTestId('services')).not.toHaveAttribute(
      'data-redirect-uri'
    )
  })

  it('comes back from the SSO to the intent of the login', async () => {
    leavePendingLogin('/intents?intent=intent-1')
    renderAt('/intents/callback?code=c&state=state')

    expect(await screen.findByTestId('app')).toHaveTextContent(
      'intent intent-1 after the SSO'
    )
  })

  it('serves no intent when the login of its callback was for another page', async () => {
    leavePendingLogin('/mailbox/inbox')
    renderAt('/intents/callback?code=c&state=state')

    expect(await screen.findByTestId('app')).toHaveTextContent(
      'intent none after the SSO'
    )
  })

  it('serves no intent on another path under /intents', async () => {
    renderAt('/intents/settings?intent=intent-1')

    expect(await screen.findByTestId('app')).toHaveTextContent('intent none')
  })

  it('offers a retry when the SSO cannot be reached, then starts', async () => {
    const config = makeConfig()
    window.history.replaceState(null, '', '/intents?intent=intent-1')
    completeConfigMock
      .mockResolvedValueOnce({ ok: false, error: 'sso-unreachable' })
      .mockResolvedValueOnce({ ok: true, value: config })
    render(<IntentsBootstrap config={config} />)

    expect(await screen.findByTestId('sso-unreachable')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByTestId('app')).toHaveTextContent(
      'intent intent-1'
    )
  })
})
