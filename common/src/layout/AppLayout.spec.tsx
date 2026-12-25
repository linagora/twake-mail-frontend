import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import type { AuthService } from '@common/features/auth/types'
import {
  makeFakeJmapServer,
  makeIdentity
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeLabels
} from '@common/testing/fakeLinagora'
import { makeFakeBasicAuthService } from '@common/testing/makeFakeAuthService'
import { isSplashShown, paintSplash } from '@common/testing/paintSplash'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { AppLayout } from './AppLayout'

function renderLayout(
  authService: AuthService = makeFakeBasicAuthService()
): ReturnType<typeof renderWithProviders> {
  return renderWithProviders(<AppLayout />, {
    path: '/',
    authService,
    withJmapSession: true,
    childRoutes: <Route index element={<p>Routed content</p>} />
  })
}

describe('AppLayout', () => {
  afterEach(resetViewport)

  it('shows the top bar, the sidebar and the routed content', async () => {
    renderLayout()

    expect(await screen.findByRole('img', { name: 'Twake Mail' })).toBeVisible()
    expect(screen.getByTestId('search-input')).toHaveAttribute(
      'placeholder',
      'Search emails'
    )
    expect(screen.getByTestId('compose-email-button')).toHaveTextContent(
      'Compose'
    )
    expect(await screen.findByRole('tree', { name: 'Mailboxes' })).toBe(
      screen.getByTestId('mailbox-tree')
    )
    expect(
      within(screen.getByTestId('main-content')).getByText('Routed content')
    ).toBeVisible()
  })

  it('gives the place of the folders and the labels to the folder search, until back', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeLabels(server, [
      { id: 'work', displayName: 'Work', keyword: 'work', color: null }
    ])
    renderWithProviders(<AppLayout />, {
      path: '/',
      jmapServer: server,
      withJmapSession: true,
      childRoutes: <Route index element={<p>Routed content</p>} />
    })
    expect(await screen.findByTestId('labels-section')).toBeVisible()

    await userEvent.click(screen.getByTestId('mailbox-search-button'))
    expect(
      screen.getByRole('search', { name: 'Search for folders' })
    ).toBeVisible()
    expect(screen.queryByTestId('labels-section')).toBe(null)

    await userEvent.click(screen.getByTestId('mailbox-search-back-button'))
    expect(screen.getByTestId('labels-section')).toBeVisible()
  })

  it('puts the logotype and the account menu in the platform bar, and the search in the page', async () => {
    mockViewport({ width: 1440 })
    renderLayout()

    const row = await screen.findByTestId('search-row')
    const bar = screen.getByTestId('twake-bar')

    expect(screen.queryByTestId('top-bar')).toBe(null)
    expect(bar).not.toContainElement(row)
    expect(screen.getByRole('main')).toContainElement(row)
    expect(within(row).getByTestId('search-input')).toBeVisible()
    expect(within(bar).getByRole('img', { name: 'Twake Mail' })).toBeVisible()
    // As tmail-flutter: the settings behind the initial of the user
    await userEvent.click(within(bar).getByTestId('account-menu-button'))
    expect(
      screen.getByRole('menuitem', { name: 'Manage account' })
    ).toBeVisible()
  })

  describe('account menu', () => {
    function renderWithIdentities(
      identities: ReturnType<typeof makeIdentity>[]
    ): ReturnType<typeof renderWithProviders> {
      return renderWithProviders(<AppLayout />, {
        path: '/',
        withJmapSession: true,
        jmapServer: makeFakeJmapServer({ identities }),
        childRoutes: <Route index element={<p>Routed content</p>} />
      })
    }

    it('shows the name of the identity of the own address above it', async () => {
      renderWithIdentities([
        makeIdentity({
          id: 'support',
          name: 'Support',
          email: 'support@example.com'
        }),
        makeIdentity({ id: 'own', name: 'Zoé Martin' })
      ])

      const button = await screen.findByTestId('account-menu-button')
      await waitFor(() => {
        expect(button).toHaveTextContent('Z')
      })
      await userEvent.click(button)

      expect(screen.getByText('Zoé Martin')).toBeVisible()
      expect(screen.getByText('alice@example.com')).toBeVisible()
      expect(screen.queryByText('Support')).toBe(null)
    })

    it('shows the address alone when the own identity has no name', async () => {
      renderWithIdentities([makeIdentity({ id: 'own', name: '' })])

      const button = await screen.findByTestId('account-menu-button')
      await userEvent.click(button)

      expect(button).toHaveTextContent('A')
      expect(screen.getByText('alice@example.com')).toBeVisible()
      expect(screen.queryByText('Alice Martin')).toBe(null)
    })
  })

  it('keeps the search in the top bar below the desktop size', async () => {
    mockViewport({ width: 820, touch: true })
    renderLayout()

    expect(await screen.findByTestId('search-input')).toBeVisible()
    expect(screen.queryByTestId('search-row')).toBe(null)
    expect(
      within(screen.getByTestId('top-bar')).getByTestId('search-input')
    ).toBeVisible()
  })

  describe('help button', () => {
    function renderWithSupport(
      support: Record<string, string> | null
    ): ReturnType<typeof renderWithProviders> {
      return renderWithProviders(<AppLayout />, {
        path: '/',
        withJmapSession: true,
        jmapServer: makeFakeJmapServer(
          support === null
            ? {}
            : {
                capabilities: {
                  'com:linagora:params:jmap:contact:support': support
                }
              }
        ),
        childRoutes: <Route index element={<p>Routed content</p>} />
      })
    }

    it('is absent without the contact support capability', async () => {
      renderWithSupport(null)

      await screen.findByTestId('twake-bar')
      expect(
        screen.queryByRole('button', { name: 'Get help or report a bug' })
      ).toBe(null)
    })

    it('writes to the support address from the composer', async () => {
      renderWithSupport({ supportMailAddress: 'support@example.com' })

      await userEvent.click(
        await screen.findByRole('button', { name: 'Get help or report a bug' })
      )

      expect(
        await screen.findByRole('dialog', { name: 'New message' })
      ).toBeVisible()
    })

    it('links to the support page in a new tab', async () => {
      renderWithSupport({ httpLink: 'https://support.example.com/help' })

      const link = await screen.findByRole('link', {
        name: 'Get help or report a bug'
      })

      expect(link).toHaveAttribute('href', 'https://support.example.com/help')
      expect(link).toHaveAttribute('target', '_blank')
    })
  })

  it('opens the composer from "New message" and with the c key', async () => {
    // A screen with room for two windows of the dock
    const initialWidth = window.innerWidth
    window.innerWidth = 1700
    try {
      renderLayout()

      await userEvent.click(await screen.findByTestId('compose-email-button'))
      expect(
        await screen.findByRole('dialog', { name: 'New message' })
      ).toBeVisible()

      await userEvent.click(screen.getByTestId('main-content'))
      await userEvent.keyboard('c')
      await waitFor(() => {
        expect(
          screen.getAllByRole('dialog', { name: 'New message' })
        ).toHaveLength(2)
      })
    } finally {
      window.innerWidth = initialWidth
    }
  })

  it('logs out from the bar when there is no platform to ask', async () => {
    const authService = makeFakeBasicAuthService()
    renderLayout(authService)

    const bar = await screen.findByTestId('twake-bar')
    expect(bar).toHaveAttribute('data-status', 'public')
    await userEvent.click(within(bar).getByTestId('account-menu-button'))
    await userEvent.click(screen.getByTestId('logout-button'))

    await waitFor(() => {
      expect(authService.logout).toHaveBeenCalledTimes(1)
    })
  })

  it('focuses the search with the / key', async () => {
    renderLayout()

    await userEvent.click(await screen.findByTestId('main-content'))
    await userEvent.keyboard('/')

    expect(screen.getByTestId('search-input')).toHaveFocus()
    expect(screen.getByTestId('search-input')).toHaveValue('')
  })

  it('puts the focus in the main content when it arrives with nowhere to go', async () => {
    renderLayout()

    await screen.findByText('Routed content')

    expect(screen.getByTestId('main-content')).toHaveFocus()
  })

  it('starts the Tab order with a link to the main content', async () => {
    const user = userEvent.setup()
    renderLayout()
    await screen.findByText('Routed content')
    screen.getByTestId('main-content').blur()

    await user.tab()
    const skipLink = screen.getByRole('link', { name: 'Skip to main content' })

    expect(skipLink).toHaveFocus()

    await user.keyboard('{Enter}')

    expect(screen.getByTestId('main-content')).toHaveFocus()
  })

  it('keeps the drawer, the menu button and the floating button off a desktop', async () => {
    renderLayout()

    await screen.findByTestId('twake-bar')
    expect(screen.getByTestId('sidebar')).toBeInTheDocument()
    expect(screen.queryByTestId('mobile-mailbox-menu-button')).toBe(null)
    expect(screen.getAllByTestId('compose-email-button')).toHaveLength(1)
  })
})

describe('AppLayout on a phone', () => {
  beforeEach(() => {
    mockViewport({ width: 390, touch: true })
  })
  afterEach(resetViewport)

  function renderPhoneLayout(): void {
    renderWithProviders(<AppLayout />, {
      route: '/mailbox/mailbox-inbox',
      path: '*',
      withJmapSession: true,
      childRoutes: (
        <Route path="mailbox/:mailboxId" element={<p>Folder content</p>} />
      )
    })
  }

  it('shows the folder in the top bar, the folders behind a button', async () => {
    renderPhoneLayout()

    expect(await screen.findByTestId('top-bar-folder-name')).toHaveTextContent(
      'Inbox'
    )
    expect(screen.queryByTestId('sidebar')).toBe(null)
    expect(screen.queryByRole('tree')).toBe(null)
    expect(screen.getByTestId('compose-email-button')).toHaveTextContent(
      'Compose'
    )
  })

  it('folds the floating button while the user scrolls the main content, not the page', async () => {
    renderPhoneLayout()
    const content = await screen.findByText('Folder content')
    const label = within(screen.getByTestId('compose-email-button')).getByText(
      'Compose'
    ).parentElement

    fireEvent.wheel(document)
    fireEvent.scroll(document)
    expect(label).toHaveStyle({ gridTemplateColumns: '1fr' })

    fireEvent.wheel(content)
    fireEvent.scroll(content)
    expect(label).toHaveStyle({ gridTemplateColumns: '0fr' })
  })

  it('shows the search under the bar, as tmail-flutter, focused with the / key', async () => {
    renderPhoneLayout()

    await screen.findByTestId('top-bar-folder-name')
    const input = screen.getByTestId('search-input')
    expect(
      within(screen.getByTestId('top-bar')).getByTestId('search-input')
    ).toBe(input)
    await userEvent.click(screen.getByTestId('main-content'))
    await userEvent.keyboard('/')

    await waitFor(() => {
      expect(input).toHaveFocus()
    })
    expect(input).toHaveValue('')
  })

  it('opens the folders in a drawer, closed once a folder is chosen', async () => {
    renderPhoneLayout()

    const menuButton = await screen.findByRole('button', {
      name: 'Show folders'
    })
    await userEvent.click(menuButton)

    const drawer = await screen.findByRole('dialog', { name: 'Navigation' })
    const tree = within(drawer).getByRole('tree', { name: 'Mailboxes' })
    expect(
      within(drawer).getByRole('img', { name: 'Twake Mail' })
    ).toBeVisible()
    expect(within(drawer).queryByTestId('compose-email-button')).toBe(null)

    const sent = await within(tree).findByText('Sent')
    await userEvent.click(sent)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
    expect(screen.getByTestId('top-bar-folder-name')).toHaveTextContent('Sent')
  })

  it.each(['/starred', '/starred/email/email-1'])(
    'names the starred emails in the top bar at %s',
    async route => {
      renderWithProviders(<AppLayout />, {
        route,
        path: '*',
        withJmapSession: true,
        childRoutes: <Route path="starred/*" element={<p>Starred content</p>} />
      })

      expect(
        await screen.findByTestId('top-bar-folder-name')
      ).toHaveTextContent('Starred')
    }
  )

  it('shows the labels again in a drawer closed during the folder search', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeLabels(server, [
      { id: 'work', displayName: 'Work', keyword: 'work', color: null }
    ])
    renderWithProviders(<AppLayout />, {
      route: '/mailbox/mailbox-inbox',
      path: '*',
      jmapServer: server,
      withJmapSession: true,
      childRoutes: (
        <Route path="mailbox/:mailboxId" element={<p>Folder content</p>} />
      )
    })
    const menuButton = await screen.findByRole('button', {
      name: 'Show folders'
    })
    await userEvent.click(menuButton)
    await screen.findByTestId('labels-section')
    await userEvent.click(screen.getByTestId('mailbox-search-button'))
    await userEvent.type(screen.getByTestId('mailbox-search-input'), 'Sent')
    await userEvent.click(
      within(screen.getByTestId('mailbox-search-results')).getByText('Sent')
    )
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })

    await userEvent.click(menuButton)

    expect(await screen.findByTestId('labels-section')).toBeVisible()
  })

  describe('the splash of the page', () => {
    afterEach(() => {
      document.getElementById('splash')?.remove()
    })

    function renderServerLayout(
      server: ReturnType<typeof makeFakeJmapServer>
    ): void {
      renderWithProviders(<AppLayout />, {
        path: '/',
        jmapServer: server,
        withJmapSession: true,
        childRoutes: <Route index element={<p>Routed content</p>} />
      })
    }

    it('stays until the folders are loaded', async () => {
      const server = makeFakeJmapServer()
      const release = server.holdRequests('Mailbox/get')
      paintSplash()
      renderServerLayout(server)

      // On a phone too, where the folders are in the closed drawer
      expect(await screen.findByText('Routed content')).toBeInTheDocument()
      expect(isSplashShown()).toBe(true)

      release()
      await waitFor(() => {
        expect(isSplashShown()).toBe(false)
      })
    })

    it('ends when the folders cannot be loaded', async () => {
      const server = makeFakeJmapServer()
      server.methodErrors.set('Mailbox/get', 'serverFail')
      paintSplash()
      renderServerLayout(server)

      await waitFor(() => {
        expect(isSplashShown()).toBe(false)
      })
    })
  })
})
