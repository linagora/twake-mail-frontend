import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  SETTINGS_SECTIONS,
  type SettingsSection
} from '@common/features/settings/sections'
import {
  makeFakeJmapServer,
  makeIdentity,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { IdentitiesSettings } from './IdentitiesSettings'

const SORT_ORDER = 'urn:apache:james:params:jmap:mail:identity:sortorder'
function profilesSection(): SettingsSection {
  const section = SETTINGS_SECTIONS.find(({ id }) => id === 'profiles')
  if (!section) throw new Error('No Profiles section')
  return section
}

function makeServer(withSortOrder = true): FakeJmapServer {
  return makeFakeJmapServer({
    capabilities: withSortOrder ? { [SORT_ORDER]: {} } : {},
    identities: [
      makeIdentity({
        id: 'server',
        name: 'Alice Martin',
        mayDelete: false,
        sortOrder: 100
      }),
      makeIdentity({
        id: 'work',
        name: 'Alice at work',
        mayDelete: true,
        sortOrder: 0,
        replyTo: [{ name: null, email: 'team@example.com' }],
        htmlSignature: '<p>Alice</p><hr><p>CEO</p>'
      })
    ]
  })
}

function renderSettings(server: FakeJmapServer): void {
  renderWithProviders(<IdentitiesSettings section={profilesSection()} />, {
    jmapServer: server,
    withJmapSession: true
  })
}

function item(name: string): HTMLElement {
  const found = screen
    .getAllByTestId('identity-item')
    .find(element => element.dataset.identityName === name)
  if (!found) throw new Error(`No identity ${name}`)
  return found
}

describe('IdentitiesSettings', () => {
  it('lists the identities, the default one first and marked', async () => {
    renderSettings(makeServer())

    await screen.findByText('Alice at work')
    const items = screen.getAllByTestId('identity-item')
    expect(items.map(element => element.dataset.identityName)).toEqual([
      'Alice at work',
      'Alice Martin'
    ])
    const work = item('Alice at work')
    expect(work).toHaveTextContent('Reply to: team@example.com')
    // Under the row, the signature as it is written
    expect(within(work).queryByText('--')).toBe(null)
    expect(
      within(work).getByTestId('identity-item-signature')
    ).toHaveTextContent(/^Alice\s*CEO$/)
    expect(
      within(work).getByRole('radio', { name: 'Use Alice at work by default' })
    ).toBeChecked()
    // The identity of the account cannot be deleted
    const server = item('Alice Martin')
    expect(within(server).queryByTestId('identity-delete-button')).toBe(null)
  })

  it('titles an identity without a name with its address', async () => {
    renderSettings(
      makeFakeJmapServer({
        capabilities: { [SORT_ORDER]: {} },
        identities: [
          makeIdentity({
            id: 'server',
            name: '',
            email: 'alice@example.com',
            mayDelete: true
          })
        ]
      })
    )

    expect(
      await screen.findByRole('radio', {
        name: 'Use alice@example.com by default'
      })
    ).toBeChecked()
    expect(screen.getByTestId('identity-item-name')).toHaveTextContent(
      'alice@example.com'
    )
    // Shown on hover or focus only: SET-19 checks when it shows
    expect(
      screen.getByRole('button', { name: 'Delete alice@example.com' })
    ).toBeInTheDocument()
  })

  it('makes another identity the default one', async () => {
    const server = makeServer()
    renderSettings(server)

    await userEvent.click(
      await screen.findByRole('radio', { name: 'Use Alice Martin by default' })
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Default identity setup successful'
    )
    const [args] = server.callsOf('Identity/set')
    expect(args?.update).toEqual({
      server: { sortOrder: 0 },
      work: { sortOrder: 100 }
    })
    expect(server.requests.at(-2)?.using).toContain(SORT_ORDER)
    await waitFor(() => {
      expect(
        screen.getAllByTestId('identity-item')[0]?.dataset.identityName
      ).toBe('Alice Martin')
    })
  })

  it('creates a default identity with its addresses', async () => {
    const server = makeServer()
    renderSettings(server)

    await userEvent.click(
      await screen.findByTestId('create-new-identity-button')
    )
    const dialog = screen.getByRole('dialog', { name: 'Create new identity' })
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Name' }),
      'Support'
    )
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Bcc to' }),
      'archive@example.com'
    )
    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: 'Set as default identity' })
    )
    await userEvent.click(within(dialog).getByTestId('save-identity-button'))

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You have created a new default identity'
    )
    expect(screen.queryByRole('dialog')).toBe(null)
    const [args] = server.callsOf('Identity/set')
    expect(args).toMatchObject({
      create: {
        identity: {
          name: 'Support',
          email: 'alice@example.com',
          replyTo: [],
          bcc: [{ name: null, email: 'archive@example.com' }],
          htmlSignature: '',
          textSignature: '',
          sortOrder: 0
        }
      },
      update: { work: { sortOrder: 100 } }
    })
    await waitFor(() => {
      expect(
        screen.getAllByTestId('identity-item')[0]?.dataset.identityName
      ).toBe('Support')
    })
  })

  it('tells what is wrong with the form instead of saving', async () => {
    const server = makeServer()
    renderSettings(server)

    await userEvent.click(
      await screen.findByTestId('create-new-identity-button')
    )
    const dialog = screen.getByRole('dialog')
    const name = within(dialog).getByRole('textbox', {
      name: 'Name'
    })
    // Blank is no name; spaces only are refused
    await userEvent.type(name, '   ')
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Reply to' }),
      'not an address'
    )
    await userEvent.click(within(dialog).getByTestId('save-identity-button'))

    expect(name).toHaveFocus()
    expect(name).toHaveAccessibleDescription(
      'This field cannot contain only spaces'
    )
    expect(
      within(dialog).getByRole('textbox', { name: 'Reply to' })
    ).toHaveAccessibleDescription('This email address invalid')
    expect(server.callsOf('Identity/set')).toEqual([])
  })

  it('says that recipients see the name', async () => {
    const server = makeServer()
    renderSettings(server)

    await userEvent.click(
      await screen.findByTestId('create-new-identity-button')
    )

    expect(
      within(screen.getByRole('dialog')).getByRole('textbox', {
        name: 'Name'
      })
    ).toHaveAccessibleDescription(
      'Recipients see this name as the sender of your emails'
    )
  })

  it('does not spellcheck the addresses (tf#2699)', async () => {
    const server = makeServer()
    renderSettings(server)

    await userEvent.click(
      await screen.findByTestId('create-new-identity-button')
    )

    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByRole('textbox', { name: 'Reply to' })
    ).toHaveAttribute('spellcheck', 'false')
    expect(within(dialog).getByTestId('identity-bcc-input')).toHaveAttribute(
      'spellcheck',
      'false'
    )
  })

  it('edits an identity without changing its address', async () => {
    const server = makeServer()
    renderSettings(server)

    await userEvent.click(
      within(await waitFor(() => item('Alice at work'))).getByRole('button', {
        name: 'Edit Alice at work'
      })
    )
    const dialog = screen.getByRole('dialog', { name: 'Edit identity' })
    // twake-mui's select: disabled through aria-disabled
    expect(
      within(dialog).getByRole('combobox', { name: 'Email' })
    ).toHaveAttribute('aria-disabled', 'true')
    const replyTo = within(dialog).getByRole('textbox', { name: 'Reply to' })
    expect(replyTo).toHaveValue('team@example.com')
    await userEvent.clear(replyTo)
    await userEvent.click(within(dialog).getByTestId('save-identity-button'))

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You’ve changed your identity successfully'
    )
    const [args] = server.callsOf('Identity/set')
    expect(args?.update).toEqual({
      work: {
        name: 'Alice at work',
        replyTo: [],
        bcc: [],
        htmlSignature: '<p>Alice</p><hr><p>CEO</p>',
        textSignature: 'Alice\n\nCEO'
      }
    })
  })

  it('shows an identity without a name by its address, and leaves its name blank to edit', async () => {
    // As James creates them: named after their address
    const server = makeFakeJmapServer({
      identities: [
        makeIdentity({
          id: 'bare',
          name: 'alice@example.com',
          email: 'alice@example.com',
          mayDelete: false
        })
      ]
    })
    renderSettings(server)

    const bare = await waitFor(() => item('alice@example.com'))
    expect(within(bare).getByTestId('identity-item-name')).toHaveTextContent(
      'alice@example.com'
    )
    // The address once: it is already the title
    expect(within(bare).getAllByText('alice@example.com')).toHaveLength(1)

    await userEvent.click(
      within(bare).getByRole('button', { name: 'Edit alice@example.com' })
    )
    const dialog = screen.getByRole('dialog', { name: 'Edit identity' })
    const name = within(dialog).getByRole('textbox', { name: 'Name' })
    expect(name).toHaveValue('')
    await userEvent.click(within(dialog).getByTestId('save-identity-button'))

    // Saved without a name, not with the address as one
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You’ve changed your identity successfully'
    )
    const [args] = server.callsOf('Identity/set')
    expect(args?.update).toMatchObject({ bare: { name: '' } })
  })

  it('deletes an identity once confirmed', async () => {
    const server = makeServer()
    renderSettings(server)

    await userEvent.click(
      within(await waitFor(() => item('Alice at work'))).getByRole('button', {
        name: 'Delete Alice at work'
      })
    )
    const confirm = screen.getByRole('dialog', { name: 'Delete identity' })
    await userEvent.click(
      within(confirm).getByTestId('confirm-dialog-confirm-button')
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Identity has been deleted'
    )
    expect(server.callsOf('Identity/set')).toEqual([
      { accountId: 'account-alice', destroy: ['work'] }
    ])
    await waitFor(() => {
      expect(screen.getAllByTestId('identity-item')).toHaveLength(1)
    })
  })

  it('has no default identity to choose without the sort order extension', async () => {
    renderSettings(makeServer(false))

    await screen.findByText('Alice at work')
    expect(screen.queryByRole('radio')).toBe(null)
    expect(screen.queryByText('Default')).toBe(null)
    await userEvent.click(screen.getByTestId('create-new-identity-button'))
    expect(
      screen.queryByRole('checkbox', { name: 'Set as default identity' })
    ).toBe(null)
  })
})

describe('IdentitiesSettings across a reload (tf#3082)', () => {
  const DRAFT_KEY = 'twake-mail-identity-form|account-alice'

  function keep(draft: Record<string, unknown>): void {
    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        identityId: null,
        name: '',
        email: 'alice@example.com',
        replyTo: '',
        bcc: '',
        isDefault: false,
        signatureHtml: '',
        published: [],
        ...draft
      })
    )
  }

  afterEach(() => {
    sessionStorage.clear()
  })

  async function editWork(): Promise<HTMLElement> {
    await userEvent.click(
      within(await waitFor(() => item('Alice at work'))).getByRole('button', {
        name: 'Edit Alice at work'
      })
    )
    return screen.getByRole('dialog', { name: 'Edit identity' })
  }

  /** @returns whether the browser is asked to warn */
  function leavePage(): boolean {
    const beforeUnload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(beforeUnload)
    window.dispatchEvent(new Event('pagehide'))
    return beforeUnload.defaultPrevented
  }

  it('lets the page go without a word while nothing changed', async () => {
    renderSettings(makeServer())
    await editWork()

    expect(leavePage()).toBe(false)
    expect(sessionStorage.getItem(DRAFT_KEY)).toBe(null)
  })

  it('warns before leaving a changed form and keeps it for the next page', async () => {
    renderSettings(makeServer())
    const dialog = await editWork()
    const name = within(dialog).getByRole('textbox', {
      name: 'Name'
    })
    await userEvent.clear(name)
    await userEvent.type(name, 'Alice on leave')

    expect(leavePage()).toBe(true)
    expect(JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null')).toEqual(
      expect.objectContaining({
        identityId: 'work',
        name: 'Alice on leave',
        replyTo: 'team@example.com',
        signatureHtml: '<p>Alice</p><hr><p>CEO</p>'
      })
    )
  })

  it('reopens the identity being edited as it was left', async () => {
    keep({
      identityId: 'work',
      name: 'Alice on leave',
      bcc: 'archive@example.com',
      isDefault: true,
      signatureHtml: '<p>Back on Monday</p>'
    })
    const server = makeServer()
    renderSettings(server)

    const dialog = await screen.findByRole('dialog', { name: 'Edit identity' })
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue(
      'Alice on leave'
    )
    expect(within(dialog).getByRole('textbox', { name: 'Bcc to' })).toHaveValue(
      'archive@example.com'
    )
    expect(await within(dialog).findByText('Back on Monday')).toBeVisible()
    await userEvent.click(within(dialog).getByTestId('save-identity-button'))

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You’ve changed your identity successfully'
    )
    const [args] = server.callsOf('Identity/set')
    expect(args?.update).toEqual({
      work: {
        name: 'Alice on leave',
        replyTo: [],
        bcc: [{ name: null, email: 'archive@example.com' }],
        htmlSignature: '<p>Back on Monday</p>',
        textSignature: 'Back on Monday'
      }
    })
    expect(sessionStorage.getItem(DRAFT_KEY)).toBe(null)
  })

  it('forgets the kept form once cancelled', async () => {
    keep({ name: 'Support' })
    renderSettings(makeServer())

    const dialog = await screen.findByRole('dialog', {
      name: 'Create new identity'
    })
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue(
      'Support'
    )
    await userEvent.click(within(dialog).getByTestId('identity-cancel-button'))

    expect(screen.queryByRole('dialog')).toBe(null)
    expect(sessionStorage.getItem(DRAFT_KEY)).toBe(null)
  })

  it('reopens nothing when the identity was deleted meanwhile', async () => {
    keep({ identityId: 'gone', name: 'Gone' })
    renderSettings(makeServer())

    await screen.findByText('Alice at work')
    expect(screen.queryByRole('dialog')).toBe(null)
    expect(sessionStorage.getItem(DRAFT_KEY)).toBe(null)
  })
})
