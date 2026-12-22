import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import { AppConfigProvider } from '@common/config/AppConfigProvider'
import { resolveConfig } from '@common/config/config'
import {
  SETTINGS_SECTIONS,
  type SettingsSection
} from '@common/features/settings/sections'
import type { SupportedLanguage } from '@common/i18n/languages'
import {
  FAKE_USERNAME,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeForward
} from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { ForwardSettings } from './ForwardSettings'

function forwardingSection(): SettingsSection {
  const section = SETTINGS_SECTIONS.find(({ id }) => id === 'forwarding')
  if (!section) throw new Error('No Forwarding section')
  return section
}

function withWarning(ui: ReactElement, message: string): ReactElement {
  const result = resolveConfig(
    {
      SERVER_URL: 'https://jmap.example.com',
      AUTH_MODE: 'basic',
      FORWARD_WARNING_MESSAGE: message
    },
    'https://mail.example.com'
  )
  if (!result.ok) throw new Error('Invalid configuration')
  return <AppConfigProvider config={result.value}>{ui}</AppConfigProvider>
}

function setup(
  forwards: string[] = [],
  warning: string | null = null,
  lang: SupportedLanguage = 'en'
): ReturnType<typeof installFakeForward> & { server: FakeJmapServer } {
  const server = makeFakeJmapServer({
    capabilities: {
      ...FAKE_LINAGORA_CAPABILITIES,
      'com:linagora:params:jmap:contact:autocomplete': { minInputLength: 1 }
    },
    contacts: [
      {
        id: 'c1',
        firstname: 'Zelda',
        surname: 'Contact',
        emailAddress: 'zelda@example.com'
      },
      {
        id: 'c2',
        firstname: 'Zack',
        surname: 'Forwarded',
        emailAddress: 'zack@example.com'
      }
    ]
  })
  const fake = installFakeForward(server, { forwards })
  const ui = <ForwardSettings section={forwardingSection()} />
  renderWithProviders(warning === null ? ui : withWarning(ui, warning), {
    jmapServer: server,
    withJmapSession: true,
    lang
  })
  return { ...fake, server }
}

describe('ForwardSettings', () => {
  it('adds an address of the domain, then offers to keep a copy', async () => {
    const fake = setup()

    const input = await screen.findByRole('combobox', {
      name: 'Add a recipient'
    })
    expect(screen.queryByRole('switch')).toBe(null)
    expect(screen.getByTestId('forward-empty')).toHaveTextContent(
      'Forwarding is off'
    )
    await userEvent.type(input, 'bob@example.com')
    await userEvent.click(screen.getByTestId('forward-add-button'))

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'The address has been added to the recipient list.'
    )
    expect(fake.forward()).toMatchObject({ forwards: ['bob@example.com'] })
    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
    const list = await screen.findByRole('list', {
      name: 'Forwarding addresses'
    })
    expect(within(list).getByText('bob@example.com')).toBeVisible()
    expect(screen.queryByTestId('forward-warning-banner')).toBe(null)

    const toggle = screen.getByRole('switch', { name: 'Keep a copy in Inbox' })
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() => {
      expect(fake.forward()).toMatchObject({ localCopy: false })
    })
  })

  it('refuses an invalid address', async () => {
    const fake = setup()

    await userEvent.type(
      await screen.findByRole('combobox', { name: 'Add a recipient' }),
      'not-an-address'
    )
    await userEvent.click(screen.getByTestId('forward-add-button'))

    expect(
      screen.getByRole('combobox', { name: 'Add a recipient' })
    ).toHaveAccessibleDescription('Incorrect email format')
    expect(fake.forward()).toMatchObject({ forwards: [] })
  })

  it('refuses the own address of the account', async () => {
    const fake = setup()

    await userEvent.type(
      await screen.findByRole('combobox', { name: 'Add a recipient' }),
      FAKE_USERNAME.toUpperCase()
    )
    await userEvent.click(screen.getByTestId('forward-add-button'))

    expect(
      screen.getByRole('combobox', { name: 'Add a recipient' })
    ).toHaveAccessibleDescription(
      'You cannot forward your emails to your own address'
    )
    expect(fake.forward()).toMatchObject({ forwards: [] })
  })

  it('refuses an address already forwarded to, without any toast', async () => {
    const fake = setup(['david@example.com'])

    await userEvent.type(
      await screen.findByRole('combobox', { name: 'Add a recipient' }),
      'DAVID@example.com'
    )
    await userEvent.click(screen.getByTestId('forward-add-button'))

    expect(
      screen.getByRole('combobox', { name: 'Add a recipient' })
    ).toHaveAccessibleDescription(
      'This address is already in the recipient list'
    )
    expect(screen.queryByTestId('toast')).toBe(null)
    expect(fake.forward()).toMatchObject({ forwards: ['david@example.com'] })
  })

  it('warns before forwarding outside the domain, with the deployment message', async () => {
    const fake = setup([], 'Forwarding outside is forbidden by the charter.')

    await userEvent.type(
      await screen.findByRole('combobox', { name: 'Add a recipient' }),
      'me@gmail.com'
    )
    await userEvent.click(screen.getByTestId('forward-add-button'))
    const warning = screen.getByRole('dialog', {
      name: 'You are redirecting emails to another domain.'
    })
    expect(warning).toHaveTextContent(
      'Forwarding outside is forbidden by the charter.'
    )
    await userEvent.click(
      within(warning).getByTestId('confirm-dialog-cancel-button')
    )
    expect(fake.forward()).toMatchObject({ forwards: [] })

    await userEvent.click(screen.getByTestId('forward-add-button'))
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Yes' })
    )

    expect(
      await screen.findByTestId('forward-warning-banner')
    ).toHaveTextContent('Forwarding outside is forbidden by the charter.')
    expect(fake.forward()).toMatchObject({ forwards: ['me@gmail.com'] })
    // As tmail-flutter: its information icon says it
    expect(
      within(screen.getByTestId('forward-item')).getAllByLabelText(
        'External domain'
      ).length
    ).toBeGreaterThan(0)
  })

  it('removes an address once confirmed', async () => {
    const fake = setup(['bob@example.com', 'carol@example.com'])

    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove bob@example.com' })
    )
    const confirm = screen.getByRole('dialog', { name: 'Remove recipient' })
    expect(confirm).toHaveTextContent('Do you want to remove bob@example.com?')
    await userEvent.click(
      within(confirm).getByTestId('confirm-dialog-confirm-button')
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'The address has been removed from the recipient list.'
    )
    expect(fake.forward()).toMatchObject({ forwards: ['carol@example.com'] })
  })

  it('selects recipients by their avatar and removes them at once', async () => {
    const fake = setup([
      'bob@example.com',
      'carol@example.com',
      'dave@example.com'
    ])

    await userEvent.click(
      await screen.findByRole('checkbox', { name: 'Select bob@example.com' })
    )
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Select carol@example.com' })
    )
    expect(
      screen.getByRole('button', { name: '2 selected' })
    ).toBeInTheDocument()
    // While some are selected, their own delete buttons go
    expect(
      screen.queryByRole('button', { name: 'Remove bob@example.com' })
    ).toBe(null)

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    const confirm = screen.getByRole('dialog', { name: 'Remove recipients' })
    await userEvent.click(
      within(confirm).getByTestId('confirm-dialog-confirm-button')
    )

    await waitFor(() => {
      expect(fake.forward()).toMatchObject({ forwards: ['dave@example.com'] })
    })
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      '2 addresses have been removed from the recipient list.'
    )
    expect(
      await screen.findByRole('button', { name: 'Select all' })
    ).toBeVisible()
    // The Remove button went with the selection: the focus moves to the list
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: 'Select dave@example.com' })
      ).toHaveFocus()
    })
  })

  it('moves the focus to the recipient after the removed ones', async () => {
    const fake = setup([
      'charlotte@example.com',
      'david@example.com',
      'emma@example.com'
    ])

    await userEvent.click(
      await screen.findByRole('checkbox', { name: 'Select david@example.com' })
    )
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    const confirm = screen.getByRole('dialog', { name: 'Remove recipients' })
    await userEvent.click(
      within(confirm).getByTestId('confirm-dialog-confirm-button')
    )

    await waitFor(() => {
      expect(fake.forward()).toMatchObject({
        forwards: ['charlotte@example.com', 'emma@example.com']
      })
    })
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: 'Select emma@example.com' })
      ).toHaveFocus()
    })
  })

  it('moves the focus to the next button when the selection is cancelled', async () => {
    setup(['bob@example.com', 'carol@example.com'])

    await userEvent.click(
      await screen.findByRole('checkbox', { name: 'Select bob@example.com' })
    )
    await userEvent.click(screen.getByRole('button', { name: '1 selected' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Select all' })).toHaveFocus()
    })
  })

  it('suggests contacts, adds several addresses at once with one Forward/set', async () => {
    const fake = setup(['zack@example.com'])
    const calls = (): number =>
      fake.server.calledMethods().filter(name => name === 'Forward/set').length

    const input = await screen.findByRole('combobox', {
      name: 'Add a recipient'
    })
    await userEvent.type(input, 'z')
    const listbox = await screen.findByRole('listbox', {
      name: 'Contact suggestions'
    })
    // Already forwarded to: not suggested again
    await within(listbox).findByRole('option', { name: /Zelda Contact/ })
    expect(
      within(listbox).queryByRole('option', { name: /Zack Forwarded/ })
    ).toBe(null)
    await userEvent.click(
      within(listbox).getByRole('option', { name: /Zelda Contact/ })
    )
    expect(
      screen.getByRole('button', { name: 'zelda@example.com' })
    ).toBeVisible()

    await userEvent.type(input, 'bob@example.com, carol@example.com,')
    await userEvent.click(screen.getByTestId('forward-add-button'))

    await waitFor(() => {
      expect(fake.forward()).toMatchObject({
        forwards: [
          'zack@example.com',
          'zelda@example.com',
          'bob@example.com',
          'carol@example.com'
        ],
        localCopy: true
      })
    })
    expect(calls()).toBe(1)
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      '3 addresses have been added to the recipient list.'
    )
    await waitFor(() => {
      expect(screen.queryAllByTestId('forward-recipient-chip')).toHaveLength(0)
    })
  })

  it('names the invalid addresses of a pasted list and adds none', async () => {
    const fake = setup()

    const input = await screen.findByRole('combobox', {
      name: 'Add a recipient'
    })
    await userEvent.click(input)
    await userEvent.paste('bob@example.com; not-an-address')
    expect(
      screen.getByRole('button', { name: 'not-an-address, invalid address' })
    ).toBeVisible()
    await userEvent.click(screen.getByTestId('forward-add-button'))

    expect(input).toHaveAccessibleDescription('Incorrect email format')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(fake.forward()).toMatchObject({ forwards: [] })
  })

  it('announces how many recipients are selected', async () => {
    setup(['bob@example.com', 'carol@example.com'])

    await userEvent.click(
      await screen.findByRole('checkbox', { name: 'Select bob@example.com' })
    )
    expect(screen.getByTestId('forward-selection-status')).toHaveTextContent(
      '1 selected'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Select all' }))
    expect(screen.getByTestId('forward-selection-status')).toHaveTextContent(
      '2 selected'
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Deselect all (2)' })
    )
    expect(screen.getByTestId('forward-selection-status')).toHaveTextContent('')
  })
  it.each([
    ['fr', '1 sélectionné', '2 sélectionnés'],
    ['es', '1 seleccionado', '2 seleccionados'],
    ['it', '1 selezionato', '2 selezionati'],
    ['ru', 'Выбран 1 элемент', 'Выбрано 2 элемента']
  ] as const)(
    'agrees the selected count with the number in %s',
    async (lang, one, two) => {
      setup(['bob@example.com', 'carol@example.com'], null, lang)

      await userEvent.click(
        await screen.findByRole('checkbox', { name: /bob@example\.com/ })
      )
      expect(screen.getByTestId('forward-selection-status').textContent).toBe(
        one
      )
      await userEvent.click(
        screen.getByRole('checkbox', { name: /carol@example\.com/ })
      )
      expect(screen.getByTestId('forward-selection-status').textContent).toBe(
        two
      )
    }
  )
})
