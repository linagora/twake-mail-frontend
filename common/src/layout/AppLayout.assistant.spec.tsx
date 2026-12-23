import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { Route } from 'react-router'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { resolveConfig } from '@common/config/config'
import type { AuthService } from '@common/features/auth/types'
import {
  makeFakeBasicAuthService,
  makeFakeOidcAuthService
} from '@common/testing/makeFakeAuthService'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { AppLayout } from './AppLayout'

function renderLayout(
  authService: AuthService,
  assistantApiUrl?: string
): ReturnType<typeof renderWithProviders> {
  const result = resolveConfig(
    {
      SERVER_URL: 'https://jmap.example.com',
      AUTH_MODE: authService.mode,
      SSO_BASE_URL: 'https://sso.example.com',
      WEB_OIDC_CLIENT_ID: 'twake-mail',
      ...(assistantApiUrl === undefined
        ? {}
        : { ASSISTANT_API_URL: assistantApiUrl })
    },
    'https://mail.example.com'
  )
  if (!result.ok) throw new Error('Invalid configuration')
  const config = result.value
  const ui: ReactElement = <AppLayout />
  return renderWithProviders(ui, {
    path: '/',
    authService,
    config,
    withJmapSession: true,
    childRoutes: <Route index element={<p>Routed content</p>} />
  })
}

describe.each([
  ['desktop', 1440, 'search-row'],
  ['phone', 480, 'top-bar']
])('the search field on a %s with an assistant', (_name, width, areaTestId) => {
  beforeEach(() => mockViewport({ width }))
  afterEach(resetViewport)

  it('is the plain search field, with no assistant button beside it, when the deployment has an assistant and the user signed in with OIDC', async () => {
    renderLayout(makeFakeOidcAuthService(), 'https://assistant.example.com')

    const area = await screen.findByTestId(areaTestId)
    expect(within(area).getByTestId('search-input')).toBeVisible()
    expect(within(area).queryByTestId('assistant-button')).toBe(null)
    expect(
      within(area).queryByRole('button', { name: 'Ask the assistant' })
    ).toBe(null)
  })

  it('does not swap the search for an assistant field when it is used', async () => {
    renderLayout(makeFakeOidcAuthService(), 'https://assistant.example.com')

    await userEvent.click(await screen.findByTestId('search-input'))

    expect(screen.getByTestId('search-input')).toBeVisible()
    expect(screen.queryByTestId('assistant-input')).toBe(null)
    expect(screen.queryByTestId('assistant-button')).toBe(null)
  })

  it('is the same without an assistant', async () => {
    renderLayout(makeFakeOidcAuthService())

    expect(await screen.findByTestId('search-input')).toBeVisible()
    expect(screen.queryByTestId('assistant-button')).toBe(null)
  })

  it('is the same with HTTP Basic authentication', async () => {
    renderLayout(makeFakeBasicAuthService(), 'https://assistant.example.com')

    expect(await screen.findByTestId('search-input')).toBeVisible()
    expect(screen.queryByTestId('assistant-button')).toBe(null)
  })
})
