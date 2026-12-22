import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { QueryClient } from '@tanstack/react-query'

import { identityKeys } from '@common/features/identities/queries'
import {
  SETTINGS_SECTIONS,
  type SettingsSection
} from '@common/features/settings/sections'
import {
  FAKE_DELEGATION_CAPABILITIES,
  FAKE_DELEGATION_CAPABILITIES_WITHOUT_SEND_AS,
  FAKE_TEAM_MAILBOXES_CAPABILITIES,
  installFakeDelegation,
  installFakeTeamMailboxRevoke
} from '@common/testing/fakeDelegation'
import {
  FAKE_ACCOUNT_ID,
  makeDefaultMailboxes,
  makeFakeJmapServer,
  makeTeamMailboxes,
  type FakeDelegatedAccount,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { DelegationSettings } from './DelegationSettings'

function delegationSection(): SettingsSection {
  const section = SETTINGS_SECTIONS.find(({ id }) => id === 'delegation')
  if (!section) throw new Error('No Delegation section')
  return section
}

function setup({
  delegates = [],
  delegatedAccounts = [],
  refused = [],
  teams = [],
  refusedTeams = [],
  isSendAsOffered = true
}: {
  delegates?: string[]
  delegatedAccounts?: FakeDelegatedAccount[]
  refused?: string[]
  /** The addresses of the team mailboxes of the user */
  teams?: string[]
  /** The team mailboxes the server does not let them leave */
  refusedTeams?: string[]
  /** False: a server that predates sendAs */
  isSendAsOffered?: boolean
} = {}): ReturnType<typeof installFakeDelegation> & {
  server: FakeJmapServer
  queryClient: QueryClient
} {
  const server = makeFakeJmapServer({
    capabilities: {
      ...(isSendAsOffered
        ? FAKE_DELEGATION_CAPABILITIES
        : FAKE_DELEGATION_CAPABILITIES_WITHOUT_SEND_AS),
      ...FAKE_TEAM_MAILBOXES_CAPABILITIES,
      'com:linagora:params:jmap:contact:autocomplete': { minInputLength: 1 }
    },
    mailboxes: [
      ...makeDefaultMailboxes(),
      ...teams.flatMap((address, index) =>
        makeTeamMailboxes({ id: `team-${index}`, address })
      )
    ],
    delegatedAccounts,
    contacts: [
      {
        id: 'c1',
        firstname: 'Bob',
        surname: 'Assistant',
        emailAddress: 'bob@example.com'
      },
      {
        // As tmail-backend lists a team mailbox among the domain contacts
        id: 'c3',
        firstname: 'bob-guests',
        surname: '',
        emailAddress: 'bob-guests@example.com'
      },
      {
        id: 'c2',
        firstname: 'Brenda',
        surname: 'Outside',
        emailAddress: 'brenda@other.org'
      }
    ]
  })
  const fake = installFakeDelegation(server, { delegates, refused })
  installFakeTeamMailboxRevoke(server, { refused: refusedTeams })
  const { queryClient } = renderWithProviders(
    <DelegationSettings section={delegationSection()} />,
    { jmapServer: server, withJmapSession: true }
  )
  return { ...fake, server, queryClient }
}

describe('DelegationSettings', () => {
  it('says no one has access yet, on the "My delegates" tab', async () => {
    setup()

    expect(await screen.findByText('No one has access yet')).toBeVisible()
    expect(
      screen.getByRole('tab', { name: 'My delegates', selected: true })
    ).toBeVisible()
    expect(
      screen.getByText(
        "Let others access your mailbox. They'll get an email when you add them."
      )
    ).toBeVisible()
  })

  it('lists the delegates by their contact name', async () => {
    setup({ delegates: ['bob@example.com', 'carol@example.com'] })

    const list = await screen.findByRole('list', {
      name: 'Who has access to me'
    })
    await waitFor(() => {
      expect(within(list).getByText('Bob Assistant')).toBeVisible()
    })
    expect(within(list).getByText('carol@example.com')).toBeVisible()
    expect(
      within(list).getAllByRole('button', { name: /^Remove the access of/ })
    ).toHaveLength(2)
  })

  it('lets a delegate send only on behalf of the user, and back', async () => {
    const fake = setup({ delegates: ['bob@example.com'] })

    const sendAs = await screen.findByRole('switch', {
      name: /^Let Bob Assistant send as you/
    })
    expect(sendAs).toBeChecked()

    await userEvent.click(sendAs)
    await waitFor(() => {
      expect(fake.sendAs()).toEqual({ 'bob@example.com': false })
    })
    await waitFor(() => {
      expect(sendAs).not.toBeChecked()
    })

    await userEvent.click(sendAs)
    await waitFor(() => {
      expect(fake.sendAs()).toEqual({ 'bob@example.com': true })
    })
  })

  it('keeps the switch of each delegate disabled while its own change is saved', async () => {
    const { server } = setup({
      delegates: ['bob@example.com', 'carol@example.com']
    })
    const bob = await screen.findByRole('switch', {
      name: /^Let Bob Assistant send as you/
    })
    const carol = screen.getByRole('switch', {
      name: /^Let carol@example.com send as you/
    })
    const release = server.holdRequests('Delegate/set')

    await userEvent.click(bob)
    await waitFor(() => {
      expect(bob).toBeDisabled()
    })
    await userEvent.click(carol)
    await waitFor(() => {
      expect(carol).toBeDisabled()
    })
    // Bob's change is still in flight
    expect(bob).toBeDisabled()

    release()
    await waitFor(() => {
      expect(bob).toBeEnabled()
    })
    await waitFor(() => {
      expect(carol).toBeEnabled()
    })
  })

  it('says whether the user sends as the owners of the mailboxes delegated to them, or on their behalf', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_DELEGATION_CAPABILITIES,
      delegatedAccounts: [
        { accountId: 'account-boss', name: 'boss@example.com' },
        { accountId: 'account-chief', name: 'chief@example.com' }
      ]
    })
    installFakeDelegation(server, { onBehalfOf: ['chief@example.com'] })
    renderWithProviders(<DelegationSettings section={delegationSection()} />, {
      jmapServer: server,
      withJmapSession: true
    })
    await userEvent.click(
      await screen.findByRole('tab', { name: 'Delegated to me' })
    )

    const items = await screen.findAllByTestId('delegation-delegated-item')
    expect(items.map(item => item.textContent)).toEqual([
      expect.stringContaining('You send as them'),
      expect.stringContaining('You send on their behalf')
    ])
  })

  it('adds a delegate who sends only on behalf of the user', async () => {
    const fake = setup()

    await userEvent.click(await screen.findByTestId('delegation-add-button'))
    const dialog = screen.getByRole('dialog', { name: 'Delegate access' })
    const sendAs = within(dialog).getByRole('switch', { name: 'Send as me' })
    expect(sendAs).toBeChecked()
    expect(sendAs).toHaveAccessibleDescription('They can send emails as you.')
    await userEvent.click(sendAs)
    expect(sendAs).toHaveAccessibleDescription(
      'They can send emails only on your behalf: their emails show them as the sender.'
    )
    await userEvent.type(
      within(dialog).getByRole('combobox'),
      'carol@example.com,'
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))

    await waitFor(() => {
      expect(fake.sendAs()).toEqual({ 'carol@example.com': false })
    })
  })

  it('offers no choice between sending as the user and on their behalf on a server without sendAs', async () => {
    setup({
      delegates: ['bob@example.com'],
      delegatedAccounts: [
        { accountId: 'account-boss', name: 'boss@example.com' }
      ],
      isSendAsOffered: false
    })

    const list = await screen.findByRole('list', {
      name: 'Who has access to me'
    })
    expect(
      within(list).getAllByRole('button', { name: /^Remove the access of/ })
    ).toHaveLength(1)
    expect(within(list).queryByRole('switch')).toBe(null)

    await userEvent.click(screen.getByTestId('delegation-add-button'))
    const dialog = screen.getByRole('dialog', { name: 'Delegate access' })
    expect(within(dialog).queryByRole('switch')).toBe(null)
    await userEvent.click(
      within(dialog).getByTestId('delegation-add-cancel-button')
    )

    await userEvent.click(screen.getByRole('tab', { name: 'Delegated to me' }))
    const delegated = await screen.findAllByTestId('delegation-delegated-item')
    expect(delegated).toHaveLength(1)
    expect(screen.queryByTestId('people-list-detail')).toBe(null)
  })

  it('suggests the people of the domain only, and adds them in one step', async () => {
    const fake = setup()

    await userEvent.click(await screen.findByTestId('delegation-add-button'))
    const dialog = screen.getByRole('dialog', { name: 'Delegate access' })
    expect(
      within(dialog).getByRole('combobox', { name: 'Email address' })
    ).toHaveFocus()
    const add = within(dialog).getByRole('button', { name: 'Add' })
    expect(add).toBeDisabled()

    await userEvent.type(
      within(dialog).getByRole('combobox', { name: 'Email address' }),
      'b'
    )
    const listbox = await screen.findByRole('listbox')
    const bob = await within(listbox).findByRole('option', {
      name: /Bob Assistant/
    })
    expect(
      within(listbox).queryByRole('option', { name: /Brenda Outside/ })
    ).toBe(null)
    await userEvent.click(bob)
    await userEvent.click(add)

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Bob Assistant has been added'
    )
    expect(fake.delegates()).toEqual(['bob@example.com'])
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
    // Back on "+ Add", now under the list, not on the page
    await waitFor(() => {
      expect(screen.getByTestId('delegation-add-button')).toHaveFocus()
    })
    expect(
      await screen.findByRole('list', { name: 'Who has access to me' })
    ).toHaveTextContent('Bob Assistant')
  })

  it('refuses an address of another domain, and the user themselves', async () => {
    setup()

    await userEvent.click(await screen.findByTestId('delegation-add-button'))
    const dialog = screen.getByRole('dialog', { name: 'Delegate access' })
    const input = within(dialog).getByRole('combobox', {
      name: 'Email address'
    })
    await userEvent.type(input, 'brenda@other.org')

    expect(
      within(dialog).getByTestId('delegation-input-error')
    ).toHaveTextContent('Only people of example.com can be given access.')
    expect(within(dialog).getByRole('button', { name: 'Add' })).toBeDisabled()

    await userEvent.clear(input)
    await userEvent.type(input, 'alice@example.com')
    expect(
      within(dialog).getByTestId('delegation-input-error')
    ).toHaveTextContent('You already have access to your own mailbox.')
  })

  it('closes once some of the people are added, and says who could not be', async () => {
    const fake = setup({ refused: ['ghost@example.com'] })

    await userEvent.click(await screen.findByTestId('delegation-add-button'))
    const dialog = screen.getByRole('dialog', { name: 'Delegate access' })
    await userEvent.type(
      within(dialog).getByRole('combobox', { name: 'Email address' }),
      'carol@example.com, ghost@example.com,'
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
    expect(fake.delegates()).toEqual(['carol@example.com'])
    expect(
      screen
        .getAllByTestId('toast')
        .some(toast => toast.textContent.includes('ghost@example.com'))
    ).toBe(true)
  })

  it('stays open when no one could be added', async () => {
    setup({ refused: ['ghost@example.com'] })

    await userEvent.click(await screen.findByTestId('delegation-add-button'))
    const dialog = screen.getByRole('dialog', { name: 'Delegate access' })
    await userEvent.type(
      within(dialog).getByRole('combobox', { name: 'Email address' }),
      'ghost@example.com,'
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'ghost@example.com'
    )
    expect(
      screen.getByRole('dialog', { name: 'Delegate access' })
    ).toBeVisible()
  })

  it('gives the focus to the next delegate once one is removed', async () => {
    setup({ delegates: ['bob@example.com', 'carol@example.com'] })

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Remove the access of Bob Assistant'
      })
    )
    await userEvent.click(
      within(
        screen.getByRole('dialog', { name: 'Remove delegate access?' })
      ).getByRole('button', { name: 'Remove access' })
    )

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: 'Remove the access of carol@example.com'
        })
      ).toHaveFocus()
    })
  })

  it('neither suggests nor accepts a team mailbox of the user', async () => {
    setup({ teams: ['bob-guests@example.com'] })

    await userEvent.click(await screen.findByTestId('delegation-add-button'))
    const dialog = screen.getByRole('dialog', { name: 'Delegate access' })
    const input = within(dialog).getByRole('combobox', {
      name: 'Email address'
    })
    await userEvent.type(input, 'bob')
    const listbox = await screen.findByRole('listbox')
    expect(
      await within(listbox).findByRole('option', { name: /Bob Assistant/ })
    ).toBeVisible()
    expect(within(listbox).queryByRole('option', { name: /bob-guests/ })).toBe(
      null
    )

    await userEvent.clear(input)
    await userEvent.type(input, 'bob-guests@example.com')
    expect(
      within(dialog).getByTestId('delegation-input-error')
    ).toHaveTextContent('A team mailbox cannot be given access.')
    expect(within(dialog).getByRole('button', { name: 'Add' })).toBeDisabled()
  })

  it('takes their access back from a delegate after a confirmation', async () => {
    const fake = setup({ delegates: ['bob@example.com'] })

    await userEvent.click(
      await screen.findByRole('button', { name: /^Remove the access of/ })
    )
    const dialog = screen.getByRole('dialog', {
      name: 'Remove delegate access?'
    })
    expect(
      within(dialog).getByText(
        'bob@example.com will no longer be able to view or manage your inbox. You can add them again at any time.'
      )
    ).toBeVisible()
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Remove access' })
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      /has been removed$/
    )
    expect(fake.delegates()).toEqual([])
    expect(await screen.findByText('No one has access yet')).toBeVisible()
    // The last one gone: on "+ Add" of the empty card
    await waitFor(() => {
      expect(screen.getByTestId('delegation-add-button')).toHaveFocus()
    })
  })

  it('lists the mailboxes delegated to the user, and gives one up', async () => {
    const { server } = setup({
      delegatedAccounts: [
        { accountId: 'account-boss', name: 'boss@example.com' }
      ]
    })

    await userEvent.click(
      await screen.findByRole('tab', { name: 'Delegated to me' })
    )
    const list = await screen.findByRole('list', {
      name: 'Mailboxes delegated to me (1)'
    })
    expect(within(list).getByText('boss@example.com')).toBeVisible()

    await userEvent.click(
      within(list).getByRole('button', {
        name: 'Remove your access to the mailbox of boss@example.com'
      })
    )
    const dialog = screen.getByRole('dialog', { name: 'Remove your access?' })
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Remove access' })
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You no longer have access to the mailbox of boss@example.com'
    )
    expect(server.delegatedAccounts).toEqual([])
    expect(
      await screen.findByText('No mailboxes shared with you')
    ).toBeVisible()
    // Nothing left to remove, no "+ Add" on this tab: on the tab
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Delegated to me' })).toHaveFocus()
    })
  })

  it('lists the team mailboxes of the user under the delegated ones, and leaves one', async () => {
    const { server } = setup({
      delegatedAccounts: [
        { accountId: 'account-boss', name: 'boss@example.com' }
      ],
      teams: ['sales@example.com']
    })

    await userEvent.click(
      await screen.findByRole('tab', { name: 'Delegated to me' })
    )
    expect(
      await screen.findByRole('list', { name: 'Mailboxes delegated to me (1)' })
    ).toBeVisible()
    const list = await screen.findByRole('list', {
      name: 'Team mailboxes (1)'
    })
    expect(within(list).getByText('sales')).toBeVisible()
    expect(within(list).getByText('sales@example.com')).toBeVisible()

    await userEvent.click(
      within(list).getByRole('button', {
        name: 'Leave the team mailbox sales'
      })
    )
    const dialog = screen.getByRole('dialog', {
      name: 'Leave this team mailbox?'
    })
    expect(
      within(dialog).getByText(
        "You'll no longer be able to view or manage sales@example.com. An administrator will need to add you again if you need it back."
      )
    ).toBeVisible()
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Remove access' })
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You left the team mailbox sales'
    )
    await waitFor(() => {
      expect(screen.queryByRole('list', { name: /^Team mailboxes/ })).toBe(null)
    })
    expect(
      server.mailboxes.some(mailbox => mailbox.namespace !== 'Personal')
    ).toBe(false)
    expect(
      screen.getByRole('list', { name: 'Mailboxes delegated to me (1)' })
    ).toBeVisible()
  })

  it('forgets the identities once the user left a team mailbox, so its own leaves Profiles and From', async () => {
    const { queryClient } = setup({ teams: ['sales@example.com'] })
    queryClient.setQueryData(identityKeys.list(FAKE_ACCOUNT_ID), [])

    await userEvent.click(
      await screen.findByRole('tab', { name: 'Delegated to me' })
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Leave the team mailbox sales'
      })
    )
    await userEvent.click(
      within(
        screen.getByRole('dialog', { name: 'Leave this team mailbox?' })
      ).getByRole('button', { name: 'Remove access' })
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You left the team mailbox sales'
    )
    expect(
      queryClient.getQueryState(identityKeys.list(FAKE_ACCOUNT_ID))
        ?.isInvalidated
    ).toBe(true)
  })

  it('lists the team mailboxes alone, without delegated mailboxes', async () => {
    setup({ teams: ['sales@example.com'] })

    await userEvent.click(
      await screen.findByRole('tab', { name: 'Delegated to me' })
    )
    expect(
      await screen.findByRole('list', { name: 'Team mailboxes (1)' })
    ).toBeVisible()
    expect(screen.queryByText('No mailboxes shared with you')).toBe(null)
  })

  it('keeps the team mailbox when the server refuses to let the user leave it', async () => {
    setup({
      teams: ['sales@example.com'],
      refusedTeams: ['sales@example.com']
    })

    await userEvent.click(
      await screen.findByRole('tab', { name: 'Delegated to me' })
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Leave the team mailbox sales'
      })
    )
    await userEvent.click(
      within(
        screen.getByRole('dialog', { name: 'Leave this team mailbox?' })
      ).getByRole('button', { name: 'Remove access' })
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'The access could not be removed.'
    )
    // Still there, under the dialog kept open to try again
    expect(
      screen.getByRole('dialog', { name: 'Leave this team mailbox?' })
    ).toBeVisible()
    expect(
      screen.getByRole('list', { name: 'Team mailboxes (1)', hidden: true })
    ).toBeInTheDocument()
  })
})
