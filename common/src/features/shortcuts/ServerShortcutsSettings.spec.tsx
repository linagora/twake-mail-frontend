import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  FAKE_ACCOUNT_ID,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeSettings
} from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { ServerShortcutsSettings } from './ServerShortcutsSettings'
import { ShortcutsPanel } from './ShortcutsPanel'
import {
  HOVER_SHORTCUTS_STORAGE_KEY,
  SHORTCUTS_STORAGE_KEY
} from './shortcutsSetting'

function makeServer(settings: Record<string, string>): {
  server: FakeJmapServer
  settings: () => Record<string, string>
} {
  const server = makeFakeJmapServer({
    capabilities: FAKE_LINAGORA_CAPABILITIES
  })
  return { server, ...installFakeSettings(server, settings) }
}

async function renderPanel(server: FakeJmapServer): Promise<void> {
  renderWithProviders(
    <ServerShortcutsSettings>
      <ShortcutsPanel labelledBy="shortcuts-title" />
    </ServerShortcutsSettings>,
    { jmapServer: server, withJmapSession: true }
  )
  await screen.findByRole('switch', { name: 'Enable keyboard shortcuts' })
}

function enabledSwitch(): HTMLElement {
  return screen.getByRole('switch', { name: 'Enable keyboard shortcuts' })
}

function hoverSwitch(): HTMLElement {
  return screen.getByRole('switch', { name: 'Shortcuts on the hovered row' })
}

describe('ServerShortcutsSettings', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it('follows the settings of the account', async () => {
    const { server } = makeServer({
      'shortcuts.enabled': 'true',
      'shortcuts.hover.enabled': 'true'
    })
    window.localStorage.setItem(SHORTCUTS_STORAGE_KEY, 'false')
    await renderPanel(server)

    await waitFor(() => {
      expect(hoverSwitch()).toBeChecked()
    })
    expect(enabledSwitch()).toBeChecked()
    expect(window.localStorage.getItem(SHORTCUTS_STORAGE_KEY)).toBe('true')
    expect(window.localStorage.getItem(HOVER_SHORTCUTS_STORAGE_KEY)).toBe(
      'true'
    )
  })

  it('keeps the choice of this browser while the account says nothing', async () => {
    const { server } = makeServer({})
    window.localStorage.setItem(SHORTCUTS_STORAGE_KEY, 'false')
    await renderPanel(server)

    // The settings were read: the hovered row switch follows the other one
    await waitFor(() => {
      expect(server.callsOf('Settings/get')).not.toHaveLength(0)
    })
    expect(enabledSwitch()).not.toBeChecked()
    expect(hoverSwitch()).not.toBeChecked()
  })

  it('saves the switches on the account', async () => {
    const { server, settings } = makeServer({})
    await renderPanel(server)

    await userEvent.click(hoverSwitch())
    await waitFor(() => {
      expect(settings()['shortcuts.hover.enabled']).toBe('true')
    })

    await userEvent.click(enabledSwitch())
    await waitFor(() => {
      expect(settings()['shortcuts.enabled']).toBe('false')
    })
    expect(enabledSwitch()).not.toBeChecked()
  })

  it('puts the switch back when the server refuses it', async () => {
    const { server } = makeServer({})
    server.handlers.set('Settings/set', () => ({
      accountId: FAKE_ACCOUNT_ID,
      oldState: 'state-settings-1',
      newState: 'state-settings-1',
      updated: null,
      notUpdated: { singleton: { type: 'forbidden' } }
    }))
    await renderPanel(server)

    await userEvent.click(hoverSwitch())

    await waitFor(() => {
      expect(hoverSwitch()).not.toBeChecked()
    })
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
