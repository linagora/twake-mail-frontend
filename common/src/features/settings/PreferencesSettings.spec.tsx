import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { resolveConfig, type AppConfig } from '@common/config/config'
import {
  FAKE_ACCOUNT_ID,
  makeDefaultMailboxes,
  makeFakeJmapServer,
  makeTeamMailboxes
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeSettings
} from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { ACCESSIBILITY_PREFERENCE_STORAGE_KEY } from './accessibilityPreference'
import { SPAM_REPORT_PREFERENCE_STORAGE_KEY } from './spamReportPreference'
import { PreferencesSettings } from './PreferencesSettings'
import { SETTINGS_SECTIONS, type SettingsSection } from './sections'
import { READ_BACKGROUND_PREFERENCE_STORAGE_KEY } from './readBackgroundPreference'
import { SPLIT_VIEW_PREFERENCE_STORAGE_KEY } from './splitViewPreference'
import { THEME_PREFERENCE_STORAGE_KEY } from './themePreference'

function preferencesSection(): SettingsSection {
  const section = SETTINGS_SECTIONS.find(({ id }) => id === 'preferences')
  if (!section) throw new Error('No Preferences section')
  return section
}

function makeConfig(source: Record<string, unknown> = {}): AppConfig {
  const result = resolveConfig(
    { SERVER_URL: 'https://jmap.example.com', AUTH_MODE: 'basic', ...source },
    'https://mail.example.com'
  )
  if (!result.ok) throw new Error('invalid test configuration')
  return result.value
}

const AI_SERVER_CAPABILITIES = {
  ...FAKE_LINAGORA_CAPABILITIES,
  'com:linagora:params:jmap:aibot': {
    scribeEndpoint: 'https://scribe.example.test/chat'
  }
}

describe('PreferencesSettings', () => {
  afterEach(() => {
    window.localStorage.removeItem(THEME_PREFERENCE_STORAGE_KEY)
  })

  it('offers the theme, shown at once and kept on the server', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const themes = await screen.findByRole('radiogroup', { name: 'Theme' })
    expect(themes).toHaveAccessibleDescription(
      'The colours of the app. Auto follows the setting of your device.'
    )
    // Light without a setting of the account
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      'dark'
    )
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    })
    await waitFor(() => {
      expect(settings.settings()).toEqual({ 'appearance.theme': 'dark' })
    })

    await userEvent.click(screen.getByRole('radio', { name: 'Auto' }))
    await waitFor(() => {
      expect(settings.settings()).toEqual({ 'appearance.theme': 'auto' })
    })
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      'auto'
    )
  })

  it('goes back to the previous theme when the server refuses it', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server)
    server.handlers.set('Settings/set', () => ({
      accountId: FAKE_ACCOUNT_ID,
      notUpdated: { singleton: { type: 'forbidden' } }
    }))
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    await userEvent.click(await screen.findByRole('radio', { name: 'Dark' }))

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
    })
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      'light'
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An error occurred'
    )
  })

  it('does not offer the theme when the server keeps it read-only', async () => {
    const server = makeFakeJmapServer({
      capabilities: {
        ...FAKE_LINAGORA_CAPABILITIES,
        'com:linagora:params:jmap:settings': {
          readOnlyProperties: ['appearance.theme']
        }
      }
    })
    installFakeSettings(server, { 'appearance.theme': 'dark' })
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    // The other settings of the account are there
    expect(
      await screen.findByRole('switch', {
        name: 'Always request read receipts with outgoing messages'
      })
    ).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).toBe(null)
  })

  it('changes the server preferences, with their defaults', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      {
        jmapServer: server,
        withJmapSession: true
      }
    )

    const readReceipts = await screen.findByRole('switch', {
      name: 'Always request read receipts with outgoing messages'
    })
    const senderPriority = screen.getByRole('switch', {
      name: 'Display sender-set important flag'
    })
    expect(readReceipts).not.toBeChecked()
    expect(senderPriority).toBeChecked()

    await userEvent.click(senderPriority)
    await waitFor(() => {
      expect(senderPriority).not.toBeChecked()
    })
    expect(settings.settings()).toEqual({ 'display.sender.priority': 'false' })

    await userEvent.click(readReceipts)
    await waitFor(() => {
      expect(readReceipts).toBeChecked()
    })
    expect(settings.settings()).toEqual({
      'display.sender.priority': 'false',
      'read.receipts.always': 'true'
    })
  })

  it('picks the quick actions of the list, 4 at most, kept on the server', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    // The buttons the list had before
    const second = await screen.findByRole('combobox', { name: 'Button 2' })
    expect(second).toHaveTextContent('Mark as read or unread')
    expect(
      screen.getByRole('combobox', { name: 'Button 1' })
    ).toHaveTextContent('Open in new tab')

    await userEvent.click(second)
    // The action of another button is not offered twice
    expect(
      screen.getByRole('option', { name: 'Move message' })
    ).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(
      screen.getByRole('option', { name: 'Archive message' })
    )
    await waitFor(() => {
      expect(settings.settings()).toEqual({
        'list.quick-actions': 'open-in-new-tab,archive,move,remove'
      })
    })

    // "None" empties a button, the next ones move up
    await userEvent.click(screen.getByRole('combobox', { name: 'Button 1' }))
    await userEvent.click(screen.getByRole('option', { name: 'None' }))
    await waitFor(() => {
      expect(settings.settings()).toEqual({
        'list.quick-actions': 'archive,move,remove'
      })
    })
    expect(
      screen.getByRole('combobox', { name: 'Button 4' })
    ).toHaveTextContent('None')
  })

  it('shows each quick action with the icon and the name of its button on the rows', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    expect(
      await screen.findByRole('heading', { name: 'Quick actions on hover' })
    ).toBeInTheDocument()
    const first = screen.getByRole('combobox', { name: 'Button 1' })
    // The value shows the icon too, hidden from screen readers
    expect(first).toHaveTextContent('Open in new tab')
    expect(first.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')

    await userEvent.click(first)
    const options = screen.getAllByRole('option')
    // The names of the buttons of the rows (EmailCell.spec)
    expect(options.map(option => option.textContent)).toEqual([
      'None',
      'Open in new tab',
      'Mark as read or unread',
      'Star or unstar',
      'Archive message',
      'Move message',
      'Delete',
      'Mark as spam or not spam',
      'Label as'
    ])
    for (const option of options.slice(1)) {
      expect(option.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('blocks remote images once the user turns it on, off by default', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const blockRemote = await screen.findByRole('switch', {
      name: 'Block remote images and third-party content'
    })
    expect(blockRemote).toHaveAccessibleDescription(
      expect.stringContaining('when and where you read the email')
    )
    // Off by default: the reader shows remote images
    expect(blockRemote).not.toBeChecked()

    await userEvent.click(blockRemote)
    await waitFor(() => {
      expect(blockRemote).toBeChecked()
    })
    // The key of "Show remote images": a value chosen before stays
    expect(settings.settings()).toEqual({ 'display.remote.images': 'false' })

    await userEvent.click(blockRemote)
    await waitFor(() => {
      expect(blockRemote).not.toBeChecked()
    })
    expect(settings.settings()).toEqual({ 'display.remote.images': 'true' })
  })

  it('sends anonymously as a team mailbox once the user turns it on', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES,
      mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()]
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const anonymous = await screen.findByRole('switch', {
      name: 'Always send anonymously as a team mailbox'
    })
    expect(anonymous).toHaveAccessibleDescription(
      expect.stringContaining('do not include the Sender header')
    )
    expect(anonymous).not.toBeChecked()

    const release = server.holdRequests('Settings/set')
    await userEvent.click(anonymous)
    // At once, and neither back to off nor greyed while the server answers
    expect(anonymous).toBeChecked()
    expect(anonymous).toBeEnabled()
    release()
    await waitFor(() => {
      expect(settings.settings()).toEqual({
        'team-mailbox.send.anonymously': 'true'
      })
    })
    expect(anonymous).toBeChecked()
    expect(settings.settings()).toEqual({
      'team-mailbox.send.anonymously': 'true'
    })
  })

  it('does not offer anonymous sending to a user without team mailbox', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    expect(
      await screen.findByRole('switch', {
        name: 'Block remote images and third-party content'
      })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('switch', {
        name: 'Always send anonymously as a team mailbox'
      })
    ).toBe(null)
  })

  it('keeps blocking for a user who chose it before', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server, { 'display.remote.images': 'false' })
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    expect(
      await screen.findByRole('switch', {
        name: 'Block remote images and third-party content'
      })
    ).toBeChecked()
  })

  it('only has the conversations without server settings', async () => {
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      {
        withJmapSession: true
      }
    )

    expect(
      await screen.findByRole('switch', { name: 'Enable thread' })
    ).toBeInTheDocument()
    // Thread, split view, spam report, unread highlight and accessibility: no
    // labels, no Drive, no server settings
    expect(screen.getAllByRole('switch')).toHaveLength(5)
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).toBe(null)
  })

  it('turns the spam report off, kept in this browser', async () => {
    window.localStorage.removeItem(SPAM_REPORT_PREFERENCE_STORAGE_KEY)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Enable spam report'
    })
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    expect(
      JSON.parse(
        window.localStorage.getItem(SPAM_REPORT_PREFERENCE_STORAGE_KEY) ?? ''
      )
    ).toEqual({ isEnabled: false, lastDismissedAt: 0, lastShownAt: 0 })
    window.localStorage.removeItem(SPAM_REPORT_PREFERENCE_STORAGE_KEY)
  })

  it('turns the accessibility mode on, kept in this browser', async () => {
    window.localStorage.removeItem(ACCESSIBILITY_PREFERENCE_STORAGE_KEY)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Highlight the keyboard focus'
    })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    expect(toggle).toBeChecked()
    expect(
      window.localStorage.getItem(ACCESSIBILITY_PREFERENCE_STORAGE_KEY)
    ).toBe('true')
    window.localStorage.removeItem(ACCESSIBILITY_PREFERENCE_STORAGE_KEY)
  })

  it('shows the list beside the open email on desktops, kept in this browser', async () => {
    window.localStorage.removeItem(SPLIT_VIEW_PREFERENCE_STORAGE_KEY)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Reading pane'
    })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    expect(toggle).toBeChecked()
    expect(window.localStorage.getItem(SPLIT_VIEW_PREFERENCE_STORAGE_KEY)).toBe(
      'true'
    )
    window.localStorage.removeItem(SPLIT_VIEW_PREFERENCE_STORAGE_KEY)
  })

  it('highlights the unread emails on desktops when asked, off by default, kept in this browser', async () => {
    window.localStorage.removeItem(READ_BACKGROUND_PREFERENCE_STORAGE_KEY)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Highlight unread emails'
    })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    expect(toggle).toBeChecked()
    expect(
      window.localStorage.getItem(READ_BACKGROUND_PREFERENCE_STORAGE_KEY)
    ).toBe('true')
    window.localStorage.removeItem(READ_BACKGROUND_PREFERENCE_STORAGE_KEY)
  })

  it('offers the label categorisation with the AI capability only', async () => {
    const server = makeFakeJmapServer({
      capabilities: {
        ...FAKE_LINAGORA_CAPABILITIES,
        'com:linagora:params:jmap:aibot': {}
      }
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Enable label categorisation'
    })
    expect(toggle).not.toBeChecked()
    // Without a scribe endpoint, no AI Scribe option
    expect(screen.queryByRole('switch', { name: 'Enable AI Scribe' })).toBe(
      null
    )
    await userEvent.click(toggle)
    await waitFor(() => {
      expect(toggle).toBeChecked()
    })
    expect(settings.settings()).toEqual({
      'ai.label-categorization.enabled': 'true'
    })
  })

  it('has no AI option without the AI capability', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    await screen.findByRole('switch', { name: 'Enable thread' })
    expect(
      screen.queryByRole('switch', { name: 'Enable label categorisation' })
    ).toBe(null)
  })

  it('hides the AI assistant on request, when the server has one', async () => {
    window.localStorage.clear()
    const server = makeFakeJmapServer({
      capabilities: {
        'com:linagora:params:jmap:aibot': {
          scribeEndpoint: 'https://scribe.example.test/chat'
        }
      }
    })
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Enable AI Scribe'
    })
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    expect(
      window.localStorage.getItem('twake-mail.preferences.ai-scribe')
    ).toBe('false')
    window.localStorage.clear()
  })

  it('says what each AI option sends, and links to the privacy notice', async () => {
    const server = makeFakeJmapServer({ capabilities: AI_SERVER_CAPABILITIES })
    installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      {
        jmapServer: server,
        withJmapSession: true,
        config: makeConfig({
          PRIVACY_NOTICE_URL: 'https://example.com/privacy'
        })
      }
    )

    const categorization = await screen.findByRole('switch', {
      name: 'Enable label categorisation'
    })
    expect(categorization).toHaveAccessibleDescription(
      'Each incoming email, with its content, is sent to the AI service of your organisation to apply your labels using their description. Turn off to stop.'
    )
    expect(
      screen.getByRole('switch', { name: 'Enable AI Scribe' })
    ).toHaveAccessibleDescription(
      'Use AI to help write and improve your emails. When you use it, the text you ask it to work on is sent to the AI service of your organisation.'
    )
    for (const testId of [
      'ai-scribe-privacy-notice-link',
      'ai-label-categorization-privacy-notice-link'
    ]) {
      const link = screen.getByTestId(testId)
      expect(link).toHaveAttribute('href', 'https://example.com/privacy')
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAccessibleName(
        'How your data is processed (opens in a new tab)'
      )
    }
  })

  it('has no privacy notice link when the deployment sets none', async () => {
    const server = makeFakeJmapServer({ capabilities: AI_SERVER_CAPABILITIES })
    installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true, config: makeConfig() }
    )

    await screen.findByRole('switch', { name: 'Enable label categorisation' })
    expect(
      screen.queryByRole('link', { name: /How your data is processed/ })
    ).toBe(null)
  })
})
