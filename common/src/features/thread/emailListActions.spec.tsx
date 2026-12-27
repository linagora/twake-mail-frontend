import { VirtuosoMockContext } from '@linagora/twake-mui'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { useParams } from 'react-router'

import { MailboxPickerProvider } from '@common/features/mailbox/MailboxPickerProvider'
import { MailboxTree } from '@common/features/mailbox/MailboxTree'
import { StarredList } from '@common/features/mailbox/StarredList'
import { ShortcutsProvider } from '@common/features/shortcuts/ShortcutsProvider'
import {
  FAKE_ACCOUNT_ID,
  makeDefaultMailboxes,
  makeEmail,
  makeFakeJmapServer,
  makeMailbox,
  makeTeamMailboxes,
  type FakeEmail,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeSettings
} from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'
import { listEmailsOneByOne } from '@common/testing/emailsOneByOne'

import { EmailList } from './EmailList'
import { ListFilterProvider } from './ListFilterProvider'
import { EMAIL_LIST_PAGE_SIZE } from './queries'
import { DRAGGED_EMAILS_TYPE } from './useEmailListActions'

function ListPage({
  viewportHeight = 100_000
}: {
  viewportHeight?: number
}): ReactElement {
  const { mailboxId = '' } = useParams()
  return (
    <ShortcutsProvider>
      <MailboxPickerProvider>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight, itemHeight: 56 }}
        >
          <MailboxTree />
          <EmailList mailboxId={mailboxId} />
        </VirtuosoMockContext.Provider>
      </MailboxPickerProvider>
    </ShortcutsProvider>
  )
}

/** The Starred view, out of any folder, beside the tree to drop on */
function StarredPage(): ReactElement {
  return (
    <ShortcutsProvider>
      <MailboxPickerProvider>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 100_000, itemHeight: 56 }}
        >
          <MailboxTree />
          <StarredList />
        </VirtuosoMockContext.Provider>
      </MailboxPickerProvider>
    </ShortcutsProvider>
  )
}

function makeEmails(count: number, mailboxId = 'mailbox-inbox'): FakeEmail[] {
  return Array.from({ length: count }, (_, index) =>
    makeEmail({
      id: `e${index}`,
      subject: `Email ${index}`,
      mailboxIds: { [mailboxId]: true },
      receivedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, count - index))
        .toISOString()
        .replace('.000', '')
    })
  )
}

function makeServer(emails: FakeEmail[] = makeEmails(4)): FakeJmapServer {
  return makeFakeJmapServer({
    mailboxes: [
      ...makeDefaultMailboxes(),
      makeMailbox({ id: 'mailbox-archive', name: 'Archive', role: 'archive' }),
      makeMailbox({ id: 'work', name: 'Work' })
    ],
    emails
  })
}

async function renderList(
  server: FakeJmapServer,
  mailboxId = 'mailbox-inbox'
): Promise<void> {
  renderWithProviders(<ListPage />, {
    route: `/mailbox/${mailboxId}`,
    path: '/mailbox/:mailboxId',
    withJmapSession: true,
    jmapServer: server
  })
  await screen.findAllByTestId('email-list-item')
  await screen.findAllByTestId('mailbox-item')
}

function row(subject: string): HTMLElement {
  const found = screen
    .getAllByTestId('email-list-item')
    .find(
      item =>
        within(item).getByTestId('email-list-item-subject').textContent ===
        subject
    )
  if (!found) throw new Error(`No row ${subject}`)
  return found
}

function checkbox(subject: string): HTMLElement {
  return within(row(subject)).getByRole('checkbox', {
    name: `Select ${subject}`
  })
}

function folder(name: string): HTMLElement {
  const found = screen
    .getAllByTestId('mailbox-item')
    .find(
      item => within(item).getByTestId('mailbox-item-name').textContent === name
    )
  if (!found) throw new Error(`No folder ${name}`)
  return found
}

function emailSets(server: FakeJmapServer): Record<string, unknown>[] {
  return server.requests.flatMap(({ methodCalls }) =>
    methodCalls.filter(([name]) => name === 'Email/set').map(([, args]) => args)
  )
}

// Selecting a whole folder renders two pages and more of rows (30 each) in jsdom: about
// 3.5 s on an idle machine, past the default 5 s on a loaded one
jest.setTimeout(15_000)

describe('Acting on emails of the list', () => {
  listEmailsOneByOne()

  it('selects emails one by one and by range, then acts on them at once', async () => {
    const server = makeServer()
    await renderList(server)
    const user = userEvent.setup()

    await user.click(checkbox('Email 0'))
    await user.keyboard('{Shift>}')
    await user.click(checkbox('Email 2'))
    await user.keyboard('{/Shift}')

    const toolbar = screen.getByRole('region', { name: 'Selection actions' })
    expect(within(toolbar).getByRole('status')).toHaveTextContent('3 selected')
    expect(checkbox('Email 1')).toBeChecked()
    expect(checkbox('Email 3')).not.toBeChecked()

    await userEvent.click(
      within(toolbar).getByRole('button', { name: 'Mark as read' })
    )

    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Selection actions' })).toBe(
        null
      )
    })
    expect(emailSets(server)).toEqual([
      {
        accountId: FAKE_ACCOUNT_ID,
        update: {
          e0: { 'keywords/$seen': true },
          e1: { 'keywords/$seen': true },
          e2: { 'keywords/$seen': true }
        }
      }
    ])
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You’ve marked messages as "Read"'
    )
  })

  it('selects the loaded emails with Ctrl+A, and clears with Escape', async () => {
    await renderList(makeServer())
    within(row('Email 1')).getByRole('link').focus()

    await userEvent.keyboard('{Control>}a{/Control}')
    expect(screen.getByTestId('selection-toolbar-count')).toHaveTextContent(
      '4 selected'
    )
    await userEvent.keyboard('{Escape}')

    expect(screen.queryByTestId('selection-toolbar')).toBe(null)
  })

  it('selects the whole folder beyond the loaded pages', async () => {
    const total = EMAIL_LIST_PAGE_SIZE + 5
    const server = makeServer(makeEmails(total))
    // Ten rows in view: the next page waits for a scroll
    renderWithProviders(<ListPage viewportHeight={560} />, {
      route: '/mailbox/mailbox-inbox',
      path: '/mailbox/:mailboxId',
      withJmapSession: true,
      jmapServer: server
    })
    await screen.findAllByTestId('email-list-item')
    // Only the first page: no scroll to load the next one. As tmail-flutter,
    // "Select all messages of this page" from the toolbar of the list
    await userEvent.click(
      screen.getByRole('button', { name: 'Select all messages of this page' })
    )

    await userEvent.click(
      screen.getByRole('button', {
        name: `Select all ${total} messages in this folder`
      })
    )
    expect(screen.getByTestId('selection-toolbar-count')).toHaveTextContent(
      `All ${total} messages in this folder are selected`
    )
    await userEvent.click(
      screen.getByTestId('selected-email-action-move-to-trash')
    )

    await waitFor(() => {
      expect(
        server.emails.filter(email => 'mailbox-trash' in email.mailboxIds)
      ).toHaveLength(total)
    })
  })

  it('selects only the emails matching the list filter in the whole folder', async () => {
    const unread = EMAIL_LIST_PAGE_SIZE + 5
    const read = makeEmails(3).map((email, index) => ({
      ...email,
      id: `read${index}`,
      subject: `Read ${index}`,
      receivedAt: `2025-01-0${index + 1}T00:00:00Z`,
      keywords: { $seen: true as const }
    }))
    const server = makeServer([...makeEmails(unread), ...read])
    renderWithProviders(
      <ListFilterProvider>
        <ListPage viewportHeight={560} />
      </ListFilterProvider>,
      {
        route: '/mailbox/mailbox-inbox',
        path: '/mailbox/:mailboxId',
        withJmapSession: true,
        jmapServer: server
      }
    )
    await screen.findAllByTestId('email-list-item')
    await userEvent.click(screen.getByTestId('list-filter-button'))
    await userEvent.click(await screen.findByTestId('quick-filter-unread'))
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Select all messages of this page'
      })
    )

    await userEvent.click(
      await screen.findByRole('button', {
        name: `Select all ${unread} messages in this folder`
      })
    )
    await userEvent.click(
      screen.getByTestId('selected-email-action-move-to-trash')
    )

    await waitFor(() => {
      expect(
        server.emails.filter(email => 'mailbox-trash' in email.mailboxIds)
      ).toHaveLength(unread)
    })
    expect(
      server.emails
        .filter(email => email.id.startsWith('read'))
        .map(email => Object.keys(email.mailboxIds))
    ).toEqual([['mailbox-inbox'], ['mailbox-inbox'], ['mailbox-inbox']])
  })

  it('focuses the selection toolbar once the page is selected from the toolbar of the list', async () => {
    await renderList(makeServer())
    const user = userEvent.setup()
    screen
      .getByRole('button', { name: 'Select all messages of this page' })
      .focus()

    await user.keyboard('{Enter}')

    expect(screen.getByTestId('selection-toolbar-count')).toHaveTextContent(
      '4 selected'
    )
    expect(
      screen.getByRole('button', { name: 'Clear the selection' })
    ).toHaveFocus()
  })

  it('keeps the focus on the row ticked to select it', async () => {
    await renderList(makeServer())
    const user = userEvent.setup()

    await user.click(checkbox('Email 1'))

    expect(checkbox('Email 1')).toHaveFocus()
  })

  it('focuses the list once the selection is cleared from the toolbar', async () => {
    await renderList(makeServer())
    const user = userEvent.setup()
    await user.click(checkbox('Email 1'))
    const clear = screen.getByRole('button', { name: 'Clear the selection' })
    clear.focus()

    await user.keyboard('{Enter}')

    expect(screen.queryByTestId('selection-toolbar')).toBe(null)
    await waitFor(() => {
      expect(within(row('Email 0')).getByRole('link')).toHaveFocus()
    })
  })

  it('opens the menu of a row on a right click, and on Shift+F10', async () => {
    const server = makeServer()
    await renderList(server)

    fireEvent.contextMenu(row('Email 1'), { clientX: 120, clientY: 80 })
    const menu = await screen.findByRole('menu', { name: 'Message actions' })
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map(item => item.textContent)
    ).toEqual([
      'Reply',
      'Forward',
      'Reply all',
      'Move to trash',
      'Archive message',
      'Mark as read',
      'Star',
      'Move message',
      'Mark as spam',
      'Edit as new email'
    ])
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBe(null)
    })

    within(row('Email 2')).getByRole('link').focus()
    await userEvent.keyboard('{Shift>}{F10}{/Shift}')
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Move to trash' })
    )

    await waitFor(() => {
      expect(
        server.emails.find(email => email.id === 'e2')?.mailboxIds
      ).toEqual({ 'mailbox-trash': true })
    })
  })

  it('moves an email to the folder chosen in the picker, filtered by name', async () => {
    const server = makeServer()
    await renderList(server)

    await userEvent.click(
      within(row('Email 0')).getByRole('button', { name: 'Message actions' })
    )
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Move message' })
    )
    const picker = await screen.findByRole('dialog', { name: 'Move To' })
    expect(
      within(picker).getByRole('option', { name: 'Inbox' })
    ).toHaveAttribute('aria-disabled', 'true')
    await userEvent.keyboard('wor{Enter}')

    await waitFor(() => {
      expect(
        server.emails.find(email => email.id === 'e0')?.mailboxIds
      ).toEqual({ work: true })
    })
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Moved to Work'
    )
  })

  it('focuses the row taking the place of the one moved to the Trash from its button', async () => {
    await renderList(makeServer())
    const user = userEvent.setup()
    act(() => {
      within(row('Email 1'))
        .getByRole('button', { name: 'Move to trash' })
        .focus()
    })

    await user.keyboard('{Enter}')

    await waitFor(() => {
      expect(within(row('Email 2')).getByRole('link')).toHaveFocus()
    })
  })

  it('focuses the previous row when the last one leaves from its button', async () => {
    await renderList(makeServer())
    await userEvent.click(
      within(row('Email 3')).getByRole('button', { name: 'Move to trash' })
    )

    await waitFor(() => {
      expect(within(row('Email 2')).getByRole('link')).toHaveFocus()
    })
  })

  it('focuses the row taking the place of the one moved from its button', async () => {
    const server = makeServer()
    await renderList(server)

    await userEvent.click(
      within(row('Email 1')).getByRole('button', { name: 'Move message' })
    )
    await screen.findByRole('dialog', { name: 'Move To' })
    await userEvent.keyboard('wor{Enter}')

    await waitFor(() => {
      expect(
        server.emails.find(email => email.id === 'e1')?.mailboxIds
      ).toEqual({ work: true })
    })
    await waitFor(() => {
      expect(within(row('Email 2')).getByRole('link')).toHaveFocus()
    })
  })

  it('offers neither the Outbox nor Drafts as a destination', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({ id: 'mailbox-outbox', name: 'Outbox', role: 'outbox' })
      ],
      emails: makeEmails(1)
    })
    await renderList(server)

    await userEvent.click(
      within(row('Email 0')).getByRole('button', { name: 'Message actions' })
    )
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Move message' })
    )
    const picker = await screen.findByRole('dialog', { name: 'Move To' })

    expect(within(picker).getByRole('option', { name: 'Sent' })).toBeVisible()
    expect(within(picker).queryByRole('option', { name: 'Outbox' })).toBe(null)
    expect(within(picker).queryByRole('option', { name: 'Drafts' })).toBe(null)
  })

  it('offers not the root of a team mailbox, a container, as a destination', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()],
      emails: makeEmails(1)
    })
    await renderList(server)

    await userEvent.click(
      within(row('Email 0')).getByRole('button', { name: 'Message actions' })
    )
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Move message' })
    )
    const picker = await screen.findByRole('dialog', { name: 'Move To' })

    expect(
      within(picker).getByRole('option', { name: /^team\b/ })
    ).toHaveAttribute('aria-disabled', 'true')
  })

  it('deletes forever from the Trash after a confirmation', async () => {
    const server = makeServer(makeEmails(2, 'mailbox-trash'))
    await renderList(server, 'mailbox-trash')

    await userEvent.click(
      within(row('Email 0')).getByRole('button', { name: 'Delete permanently' })
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete message forever'
    })
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete' })
    )

    await waitFor(() => {
      expect(server.emails.map(email => email.id)).toEqual(['e1'])
    })
  })

  it('moves the dragged emails to the folder they are dropped on', async () => {
    const server = makeServer()
    await renderList(server)
    await userEvent.click(checkbox('Email 0'))
    await userEvent.click(checkbox('Email 1'))
    const data = new Map<string, string>()
    const dataTransfer = {
      setData: (type: string, value: string): void => {
        data.set(type, value)
      },
      getData: (type: string): string => data.get(type) ?? '',
      get types(): string[] {
        return [...data.keys()]
      },
      setDragImage: jest.fn(),
      effectAllowed: 'none',
      dropEffect: 'none'
    }

    fireEvent.dragStart(row('Email 1'), { dataTransfer })
    expect(dataTransfer.setDragImage).toHaveBeenCalled()
    expect(JSON.parse(data.get(DRAGGED_EMAILS_TYPE) ?? '{}')).toEqual({
      mailboxId: 'mailbox-inbox',
      emailIds: ['e0', 'e1']
    })
    const target = within(folder('Work')).getByRole('link')
    fireEvent.dragEnter(target, { dataTransfer })
    fireEvent.dragOver(target, { dataTransfer })
    fireEvent.drop(target, { dataTransfer })

    await waitFor(() => {
      expect(
        server.emails
          .filter(email => 'work' in email.mailboxIds)
          .map(email => email.id)
      ).toEqual(['e0', 'e1'])
    })
  })

  it('refuses the emails dropped on the Outbox or Drafts', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({ id: 'mailbox-outbox', name: 'Outbox', role: 'outbox' })
      ],
      emails: makeEmails(1)
    })
    await renderList(server)
    const dataTransfer = { types: [DRAGGED_EMAILS_TYPE] }

    for (const name of ['Outbox', 'Drafts']) {
      fireEvent.dragEnter(within(folder(name)).getByRole('link'), {
        dataTransfer
      })
      expect(folder(name).querySelector('[data-drop-over]')).toBe(null)
    }
    fireEvent.dragEnter(within(folder('Sent')).getByRole('link'), {
      dataTransfer
    })
    expect(folder('Sent').querySelector('[data-drop-over]')).not.toBe(null)
  })

  it('acts on every email of a conversation from its menu and the selection', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    const server = makeServer([
      makeEmail({
        id: 'first',
        threadId: 'plan',
        subject: 'Plan',
        receivedAt: '2026-01-01T08:00:00Z'
      }),
      makeEmail({
        id: 'mine',
        threadId: 'plan',
        subject: 'Re: Plan',
        mailboxIds: { 'mailbox-sent': true },
        receivedAt: '2026-01-02T08:00:00Z'
      }),
      makeEmail({
        id: 'last',
        threadId: 'plan',
        subject: 'Re: Plan',
        receivedAt: '2026-01-03T08:00:00Z'
      }),
      makeEmail({ id: 'other', subject: 'Lunch' })
    ])
    try {
      await renderList(server)

      fireEvent.contextMenu(row('Re: Plan'), { clientX: 120, clientY: 80 })
      // The answers go to the email standing for the conversation
      expect(
        (await screen.findAllByRole('menuitem'))
          .slice(0, 3)
          .map(item => item.textContent)
      ).toEqual(['Reply', 'Forward', 'Reply all'])
      await userEvent.click(
        await screen.findByRole('menuitem', { name: 'Archive message' })
      )

      // tmail-flutter ADR 0068: a thread action reaches all its emails of
      // the folder; the one the user sent stays in Sent
      await waitFor(() => {
        expect(
          server.emails
            .filter(email => email.threadId === 'plan')
            .map(email => email.mailboxIds)
        ).toEqual([
          { 'mailbox-archive': true },
          { 'mailbox-sent': true },
          { 'mailbox-archive': true }
        ])
      })
      await waitFor(() => {
        expect(screen.getAllByTestId('email-list-item')).toHaveLength(1)
      })

      await userEvent.click(checkbox('Lunch'))
      await userEvent.click(
        screen.getByTestId('selected-email-action-mark-as-read')
      )
      await waitFor(() => {
        expect(
          server.emails.find(email => email.id === 'other')?.keywords
        ).toEqual({ $seen: true })
      })
    } finally {
      window.localStorage.clear()
    }
  })

  it.each([
    ['Trash', 'mailbox-trash', {}],
    ['Spam', 'mailbox-spam', {}],
    ['Drafts', 'mailbox-drafts', { $draft: true as const }]
  ])(
    'deletes forever only the emails in %s of a conversation shown there',
    async (_folder, mailboxId, keywords) => {
      window.localStorage.setItem('twake-mail.preferences.thread', 'true')
      const server = makeServer([
        makeEmail({
          id: 'deleted',
          threadId: 'plan',
          subject: 'Plan',
          mailboxIds: { [mailboxId]: true },
          keywords,
          receivedAt: '2026-01-01T08:00:00Z'
        }),
        makeEmail({
          id: 'reply',
          threadId: 'plan',
          subject: 'Re: Plan',
          receivedAt: '2026-01-02T08:00:00Z'
        })
      ])
      try {
        await renderList(server, mailboxId)

        fireEvent.contextMenu(row('Plan'), { clientX: 120, clientY: 80 })
        await userEvent.click(
          await screen.findByRole('menuitem', { name: 'Delete permanently' })
        )
        await userEvent.click(
          within(await screen.findByRole('dialog')).getByRole('button', {
            name: 'Delete'
          })
        )

        await waitFor(() => {
          expect(server.emails.map(email => email.id)).toEqual(['reply'])
        })
      } finally {
        window.localStorage.clear()
      }
    }
  )

  describe('out of a folder', () => {
    // Conversations on, over the `listEmailsOneByOne` of the file
    beforeEach(() => {
      window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    })

    // A starred conversation: received emails, the user's reply in Sent, a
    // draft, the starred one standing for it
    function starredConversation(): FakeJmapServer {
      return makeServer([
        makeEmail({
          id: 'first',
          threadId: 'plan',
          subject: 'Plan',
          receivedAt: '2026-01-01T08:00:00Z'
        }),
        makeEmail({
          id: 'mine',
          threadId: 'plan',
          subject: 'Re: Plan',
          mailboxIds: { 'mailbox-sent': true },
          receivedAt: '2026-01-02T08:00:00Z'
        }),
        makeEmail({
          id: 'draft',
          threadId: 'plan',
          subject: 'Re: Plan',
          mailboxIds: { 'mailbox-drafts': true },
          keywords: { $draft: true },
          receivedAt: '2026-01-03T08:00:00Z'
        }),
        makeEmail({
          id: 'last',
          threadId: 'plan',
          subject: 'Re: Plan',
          keywords: { $flagged: true },
          receivedAt: '2026-01-04T08:00:00Z'
        })
      ])
    }

    async function renderStarred(server: FakeJmapServer): Promise<void> {
      renderWithProviders(<StarredPage />, {
        route: '/starred',
        path: '/starred/*',
        withJmapSession: true,
        jmapServer: server
      })
      await screen.findAllByTestId('email-list-item')
      await screen.findAllByTestId('mailbox-item')
    }

    it('moves a conversation without the emails the user sent nor the drafts', async () => {
      const server = starredConversation()
      await renderStarred(server)

      fireEvent.contextMenu(row('Re: Plan'), { clientX: 120, clientY: 80 })
      await userEvent.click(
        await screen.findByRole('menuitem', { name: 'Archive message' })
      )

      await waitFor(() => {
        expect(
          Object.fromEntries(
            server.emails.map(email => [email.id, email.mailboxIds])
          )
        ).toEqual({
          first: { 'mailbox-archive': true },
          mine: { 'mailbox-sent': true },
          draft: { 'mailbox-drafts': true },
          last: { 'mailbox-archive': true }
        })
      })
    })

    it('drags a conversation without the emails the user sent nor the drafts', async () => {
      await renderStarred(starredConversation())
      const data = new Map<string, string>()
      const dataTransfer = {
        setData: (type: string, value: string): void => {
          data.set(type, value)
        },
        getData: (type: string): string => data.get(type) ?? '',
        setDragImage: jest.fn(),
        effectAllowed: 'none'
      }

      fireEvent.dragStart(row('Re: Plan'), { dataTransfer })

      expect(JSON.parse(data.get(DRAGGED_EMAILS_TYPE) ?? '{}')).toEqual({
        mailboxId: null,
        emailIds: ['first', 'last']
      })
    })
  })
})

describe('Quick actions of a row in a selection', () => {
  listEmailsOneByOne()

  function SearchPage(): ReactElement {
    return (
      <ShortcutsProvider>
        <MailboxPickerProvider>
          <VirtuosoMockContext.Provider
            value={{ viewportHeight: 100_000, itemHeight: 56 }}
          >
            <EmailList
              search={{
                request: {
                  filter: {},
                  sort: [{ property: 'receivedAt', isAscending: false }]
                },
                emailPath: emailId => `/search/email/${emailId}`,
                openEmailId: null,
                empty: <p>Nothing</p>
              }}
            />
          </VirtuosoMockContext.Provider>
        </MailboxPickerProvider>
      </ShortcutsProvider>
    )
  }

  it('offers only the actions the menu offers for the whole selection', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES,
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({
          id: 'mailbox-archive',
          name: 'Archive',
          role: 'archive'
        }),
        ...makeTeamMailboxes()
      ],
      emails: [
        makeEmail({
          id: 'mine',
          subject: 'Mine',
          mailboxIds: { 'mailbox-inbox': true },
          receivedAt: '2026-01-02T00:00:00Z'
        }),
        makeEmail({
          id: 'team',
          subject: 'Of the team',
          mailboxIds: { 'team-inbox': true },
          receivedAt: '2026-01-01T00:00:00Z'
        })
      ]
    })
    installFakeSettings(server, { 'list.quick-actions': 'archive,spam' })
    renderWithProviders(<SearchPage />, {
      route: '/search',
      path: '/search',
      withJmapSession: true,
      jmapServer: server
    })
    await screen.findByText('Of the team')

    // The row alone: its own folder has Archive and Spam
    await userEvent.hover(row('Mine'))
    expect(
      await within(row('Mine')).findByTestId('email-list-item-archive')
    ).toBeInTheDocument()

    // With an email of a team mailbox, neither (as its menu)
    await userEvent.click(checkbox('Mine'))
    await userEvent.click(checkbox('Of the team'))
    await userEvent.hover(row('Mine'))
    await waitFor(() => {
      expect(within(row('Mine')).queryByTestId('email-list-item-archive')).toBe(
        null
      )
    })
    expect(within(row('Mine')).queryByTestId('email-list-item-spam')).toBe(null)
  })
})
