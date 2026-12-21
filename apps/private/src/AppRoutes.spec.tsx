import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { makeEmail, makeFakeJmapServer } from '@common/testing/fakeJmapServer'
import {
  makeFakeBasicAuthService,
  makeFakeOidcAuthService
} from '@common/testing/makeFakeAuthService'
import { isSplashShown, paintSplash } from '@common/testing/paintSplash'
import { renderWithProviders } from '@common/testing/renderWithProviders'
import { listEmailsOneByOne } from '@common/testing/emailsOneByOne'

import { AppRoutes } from './AppRoutes'

const ANONYMOUS = { status: 'anonymous' } as const

describe('AppRoutes', () => {
  listEmailsOneByOne()

  it('opens the inbox of a signed-in user', async () => {
    renderWithProviders(<AppRoutes />, { route: '/' })

    // The first render of the whole app in this file is cold (styles, routes,
    // session, folders and list): 0.2 s alone, 0.8 s on a loaded machine, and
    // over the default 1 s on a busy CI runner
    expect(
      await screen.findByTestId('mailbox-page', {}, { timeout: 3000 })
    ).toHaveAttribute('data-mailbox-id', 'mailbox-inbox')
    expect(screen.getByTestId('twake-bar')).toBeInTheDocument()
    expect(screen.getByTestId('sidebar')).toBeInTheDocument()
  })

  it('opens the inbox instead of a mailbox of another account', async () => {
    renderWithProviders(<AppRoutes />, {
      route: '/mailbox/not-mine'
    })

    await waitFor(() => {
      expect(screen.getByTestId('mailbox-page')).toHaveAttribute(
        'data-mailbox-id',
        'mailbox-inbox'
      )
    })
  })

  it('opens an email of a mailbox', async () => {
    renderWithProviders(<AppRoutes />, {
      route: '/mailbox/mailbox-inbox/email/e1',
      jmapServer: makeFakeJmapServer({
        emails: [makeEmail({ id: 'e1', subject: 'Hello Alice' })]
      })
    })

    expect(await screen.findByTestId('email-view-subject')).toHaveTextContent(
      'Hello Alice'
    )
  })

  it('opens a mailto link in a composer, over the inbox', async () => {
    renderWithProviders(<AppRoutes />, {
      route:
        '/mailto?uri=mailto%3Ashared-recipient%40example.com%3Fsubject%3DHello%26body%3DWorld'
    })

    const subject = await screen.findByRole('textbox', { name: 'Subject' })
    expect(subject).toHaveValue('Hello')
    expect(
      await screen.findByRole('textbox', { name: 'Message body' })
    ).toHaveTextContent('World')
    // Given its recipients, it opens them folded
    expect(
      screen.getByTestId('composer-recipients-summary')
    ).toHaveAccessibleName(/shared-recipient@example\.com/)
    expect(await screen.findByTestId('mailbox-page')).toHaveAttribute(
      'data-mailbox-id',
      'mailbox-inbox'
    )
  })

  it('sends a signed-out user to the login form in basic mode', () => {
    renderWithProviders(<AppRoutes />, {
      route: '/mailbox/m1',
      authService: makeFakeBasicAuthService(ANONYMOUS)
    })

    expect(screen.queryByTestId('login-form')).toBeInTheDocument()
    expect(screen.queryByTestId('mailbox-page')).toBe(null)
  })

  it('opens the inbox of whoever signs in after a sign-out, not the last address', async () => {
    const authService = makeFakeBasicAuthService()
    renderWithProviders(<AppRoutes />, {
      route: '/search?q=secret-term',
      authService
    })
    expect(
      await screen.findByRole('combobox', { name: 'Search emails' })
    ).toHaveValue('secret-term')

    act(() => authService.clearLocalSession('signed-out'))
    expect(await screen.findByTestId('login-form')).toBeInTheDocument()
    act(() =>
      authService.store.setState({
        status: 'authenticated',
        user: { email: 'bob@example.com', name: 'Bob', workplaceFqdn: null }
      })
    )

    expect(await screen.findByTestId('mailbox-page')).toHaveAttribute(
      'data-mailbox-id',
      'mailbox-inbox'
    )
    expect(screen.getByRole('combobox', { name: 'Search emails' })).toHaveValue(
      ''
    )
  })

  it('comes back to the same address after a lost session', async () => {
    const authService = makeFakeBasicAuthService()
    renderWithProviders(<AppRoutes />, {
      route: '/mailbox/mailbox-sent',
      authService
    })
    await screen.findByTestId('mailbox-page')

    act(() => authService.clearLocalSession())
    expect(await screen.findByTestId('login-form')).toBeInTheDocument()
    act(() =>
      authService.store.setState({
        status: 'authenticated',
        user: {
          email: 'alice@example.com',
          name: 'Alice',
          workplaceFqdn: null
        }
      })
    )

    await waitFor(() => {
      expect(screen.getByTestId('mailbox-page')).toHaveAttribute(
        'data-mailbox-id',
        'mailbox-sent'
      )
    })
  })

  it('sends a signed-out user to the SSO in OIDC mode', () => {
    const authService = makeFakeOidcAuthService(ANONYMOUS)
    renderWithProviders(<AppRoutes />, {
      route: '/mailbox/m1?page=2',
      authService
    })

    expect(authService.startLogin).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('full-page-loader')).toBeInTheDocument()
  })

  it('lets the user retry when the SSO is unreachable', async () => {
    const authService = makeFakeOidcAuthService(ANONYMOUS)
    authService.startLogin = jest.fn(() =>
      Promise.resolve({ ok: false as const, error: 'timeout' })
    )
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    paintSplash()
    renderWithProviders(<AppRoutes />, { authService })

    const retryButton = await screen.findByTestId('sso-error-action')
    expect(isSplashShown()).toBe(false)
    // The whole page: its main landmark, under a level-1 title
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { level: 1 })
    )
    await userEvent.click(retryButton)

    expect(authService.startLogin).toHaveBeenCalledTimes(2)
  })

  it.each(['/callback', '/login-callback.html'])(
    'lands on the page asked for once the SSO calls back on %s',
    async path => {
      const authService = makeFakeOidcAuthService(ANONYMOUS)
      authService.handleCallback = jest.fn(() => {
        authService.store.setState({
          status: 'authenticated',
          user: { email: 'alice@example.com', name: null, workplaceFqdn: null }
        })
        return Promise.resolve({
          ok: true as const,
          value: { returnTo: '/mailbox/mailbox-sent' }
        })
      })
      renderWithProviders(<AppRoutes />, {
        route: `${path}?code=abc&state=xyz`,
        authService
      })

      expect(
        await screen.findByRole('treeitem', { current: 'page' })
      ).toHaveAttribute('data-mailbox-id', 'mailbox-sent')
      expect(screen.getByTestId('mailbox-page')).toHaveAttribute(
        'data-mailbox-id',
        'mailbox-sent'
      )
      expect(authService.handleCallback).toHaveBeenCalledTimes(1)
    }
  )

  it('goes back to the app once the SSO has logged the user out', async () => {
    const authService = makeFakeOidcAuthService(ANONYMOUS)
    renderWithProviders(<AppRoutes />, {
      route: '/logout-callback.html',
      authService
    })

    await waitFor(() => {
      expect(authService.startLogin).toHaveBeenCalledTimes(1)
    })
  })

  it('offers to reconnect when the callback fails', async () => {
    const authService = makeFakeOidcAuthService(ANONYMOUS)
    authService.handleCallback = jest.fn(() =>
      Promise.resolve({
        ok: false as const,
        error: 'token-exchange-failed' as const
      })
    )
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    paintSplash()
    renderWithProviders(<AppRoutes />, {
      route: '/callback?code=abc',
      authService
    })

    expect(
      await screen.findByTestId('callback-error-action')
    ).toHaveTextContent('Reconnect')
    expect(isSplashShown()).toBe(false)
    // The whole page: its main landmark, under a level-1 title
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { level: 1 })
    )
  })

  describe('on smaller screens', () => {
    afterEach(resetViewport)

    function renderEmail(): void {
      renderWithProviders(<AppRoutes />, {
        route: '/mailbox/mailbox-inbox/email/e1',
        jmapServer: makeFakeJmapServer({
          emails: [
            makeEmail({ id: 'e1', subject: 'Hello Alice' }),
            makeEmail({ id: 'e2', subject: 'Lunch' })
          ]
        })
      })
    }

    it('shows the email instead of the list on a phone', async () => {
      mockViewport({ width: 390, touch: true })
      renderEmail()

      expect(await screen.findByTestId('email-view-subject')).toHaveTextContent(
        'Hello Alice'
      )
      expect(screen.queryByTestId('email-list')).toBe(null)
      // Reading fills the screen: no floating button over it
      expect(screen.queryByTestId('compose-email-button')).toBe(null)
    })

    it('shows the list beside the email on a large tablet', async () => {
      mockViewport({ width: 1024 })
      renderEmail()

      expect(await screen.findByTestId('email-view-subject')).toHaveTextContent(
        'Hello Alice'
      )
      expect(
        await screen.findByRole('table', { name: 'Messages' })
      ).toBeInTheDocument()
      expect(screen.getByTestId('compose-email-button')).toBeInTheDocument()
    })

    it('fills the room beside the list until an email is open', async () => {
      mockViewport({ width: 1024 })
      renderWithProviders(<AppRoutes />, {
        route: '/mailbox/mailbox-inbox',
        jmapServer: makeFakeJmapServer({
          emails: [makeEmail({ id: 'e1', subject: 'Hello Alice' })]
        })
      })

      expect(await screen.findByTestId('email-view-empty')).toHaveTextContent(
        'No email selected'
      )
    })
  })
})
