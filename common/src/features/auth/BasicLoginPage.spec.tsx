import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'

import { makeFakeBasicAuthService } from '@common/testing/makeFakeAuthService'
import { isSplashShown, paintSplash } from '@common/testing/paintSplash'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { BasicLoginPage } from './BasicLoginPage'

function renderLoginPage(
  service = makeFakeBasicAuthService({ status: 'anonymous' })
): ReturnType<typeof renderWithProviders> {
  return renderWithProviders(<BasicLoginPage />, {
    route: { pathname: '/login', state: { returnTo: '/mailbox/42' } },
    path: '/login',
    authService: service,
    routes: <Route path="/mailbox/:mailboxId" element={<p>Mailbox page</p>} />
  })
}

describe('BasicLoginPage', () => {
  it('shows the email and password fields', () => {
    renderLoginPage()

    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeVisible()
    expect(screen.getByLabelText(/Email/)).toBe(
      screen.getByTestId('login-username-input')
    )
    expect(screen.getByLabelText(/Password/)).toBe(
      screen.getByTestId('login-password-input')
    )
    expect(screen.getByTestId('login-password-input')).toHaveAttribute(
      'type',
      'password'
    )
  })

  it('shows and masks the password again with the toggle', async () => {
    renderLoginPage()
    const toggle = screen.getByTestId('login-password-toggle')
    const passwordInput = screen.getByTestId('login-password-input')

    expect(toggle).toHaveAccessibleName('Show password')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(toggle)

    expect(passwordInput).toHaveAttribute('type', 'text')
    expect(toggle).toHaveAccessibleName('Hide password')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(toggle)

    expect(passwordInput).toHaveAttribute('type', 'password')
    expect(toggle).toHaveAccessibleName('Show password')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
  })

  it('links to the privacy policy in a new tab', () => {
    renderLoginPage()

    const link = screen.getByRole('link', {
      name: 'Privacy policy (opens in a new tab)'
    })
    expect(link).toHaveAttribute(
      'href',
      'https://github.com/linagora/tmail-flutter/blob/master/privacy.md'
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('asks for the missing fields without calling the server', async () => {
    const service = makeFakeBasicAuthService({ status: 'anonymous' })
    renderLoginPage(service)

    await userEvent.click(screen.getByTestId('login-submit-button'))

    expect(screen.queryByText('Email is required')).toBeInTheDocument()
    expect(screen.queryByText('Password is required')).toBeInTheDocument()
    expect(service.login).not.toHaveBeenCalled()
  })

  it('moves the focus to the empty email, described by its error', async () => {
    renderLoginPage()

    await userEvent.click(screen.getByTestId('login-submit-button'))

    const email = screen.getByTestId('login-username-input')
    expect(email).toHaveFocus()
    expect(email).toHaveAccessibleDescription('Email is required')
  })

  it('describes the empty email by its error when it gets the focus', async () => {
    renderLoginPage()
    const email = screen.getByTestId('login-username-input')
    let describedByOnFocus: string | null = null
    email.addEventListener('focus', () => {
      describedByOnFocus = email.getAttribute('aria-describedby')
    })

    await userEvent.click(screen.getByTestId('login-submit-button'))

    expect(describedByOnFocus).not.toBe(null)
  })

  it('moves the focus to the empty password when the email is typed', async () => {
    renderLoginPage()

    await userEvent.type(
      screen.getByTestId('login-username-input'),
      'alice@example.com'
    )
    await userEvent.click(screen.getByTestId('login-submit-button'))

    const password = screen.getByTestId('login-password-input')
    expect(password).toHaveFocus()
    expect(password).toHaveAccessibleDescription('Password is required')
  })

  it('signs in and goes back to the page asked for', async () => {
    const service = makeFakeBasicAuthService({ status: 'anonymous' })
    service.login = jest.fn(() => {
      service.store.setState({
        status: 'authenticated',
        user: { email: 'alice@example.com', name: null, workplaceFqdn: null }
      })
      return Promise.resolve({ ok: true as const })
    })
    renderLoginPage(service)

    await userEvent.type(
      screen.getByTestId('login-username-input'),
      'alice@example.com'
    )
    await userEvent.type(screen.getByTestId('login-password-input'), 'secret')
    await userEvent.click(screen.getByTestId('login-submit-button'))

    expect(service.login).toHaveBeenCalledWith('alice@example.com', 'secret')
    expect(await screen.findByText('Mailbox page')).toBeVisible()
  })

  it('shows an error when the server refuses the credentials', async () => {
    const service = makeFakeBasicAuthService({ status: 'anonymous' })
    service.login = jest.fn(() =>
      Promise.resolve({
        ok: false as const,
        error: 'invalid-credentials' as const
      })
    )
    renderLoginPage(service)

    await userEvent.type(
      screen.getByTestId('login-username-input'),
      'alice@example.com'
    )
    await userEvent.type(screen.getByTestId('login-password-input'), 'wrong')
    await userEvent.click(screen.getByTestId('login-submit-button'))

    expect(await screen.findByTestId('login-error')).toHaveTextContent(
      'Bad credentials'
    )
    expect(screen.getByTestId('login-submit-button')).toBeEnabled()
    expect(screen.queryByText('Mailbox page')).toBe(null)
  })

  it('puts the focus back on the password after a refused sign-in', async () => {
    const service = makeFakeBasicAuthService({ status: 'anonymous' })
    service.login = jest.fn(() =>
      Promise.resolve({
        ok: false as const,
        error: 'invalid-credentials' as const
      })
    )
    renderLoginPage(service)

    await userEvent.type(
      screen.getByTestId('login-username-input'),
      'alice@example.com'
    )
    await userEvent.type(screen.getByTestId('login-password-input'), 'wrong')
    await userEvent.click(screen.getByTestId('login-submit-button'))

    await screen.findByTestId('login-error')
    expect(screen.getByTestId('login-password-input')).toHaveFocus()
  })

  it('shows a connection error when the server is unreachable', async () => {
    const service = makeFakeBasicAuthService({ status: 'anonymous' })
    service.login = jest.fn(() =>
      Promise.resolve({ ok: false as const, error: 'network-error' as const })
    )
    renderLoginPage(service)

    await userEvent.type(screen.getByTestId('login-username-input'), 'alice')
    await userEvent.type(screen.getByTestId('login-password-input'), 'secret')
    await userEvent.click(screen.getByTestId('login-submit-button'))

    expect(await screen.findByTestId('login-error')).toHaveTextContent(
      'Connection error'
    )
  })

  it('waits for the session of another tab before showing the form', () => {
    const service = makeFakeBasicAuthService({ status: 'restoring' })
    renderLoginPage(service)

    expect(screen.getByTestId('full-page-loader')).toBeInTheDocument()
    expect(screen.queryByTestId('login-submit-button')).toBe(null)
  })

  it('keeps the splash of the page until it shows the form', () => {
    const service = makeFakeBasicAuthService({ status: 'restoring' })
    paintSplash()
    renderLoginPage(service)

    expect(isSplashShown()).toBe(true)

    act(() => {
      service.store.setState({ status: 'anonymous' })
    })
    expect(screen.getByTestId('login-submit-button')).toBeVisible()
    expect(isSplashShown()).toBe(false)
  })
})
