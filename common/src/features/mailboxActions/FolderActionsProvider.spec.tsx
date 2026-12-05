import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { Outlet, Route, useParams } from 'react-router'

import { MailboxPickerProvider } from '@common/features/mailbox/MailboxPickerProvider'
import { MailboxTree } from '@common/features/mailbox/MailboxTree'
import {
  makeDefaultMailboxes,
  makeEmail,
  makeFakeJmapServer,
  makeMailbox,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeFilter
} from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { FolderActionProgressProvider } from './FolderActionProgress'
import { FolderActionProgressBanner } from './FolderActionProgressBanner'
import { FolderActionsProvider } from './FolderActionsProvider'

const TEAM = 'TeamMailbox[team@example.com]'

function Screen(): ReactElement {
  return (
    <MailboxPickerProvider>
      <FolderActionProgressProvider>
        <FolderActionsProvider>
          <FolderActionProgressBanner />
          <MailboxTree />
          <Outlet />
        </FolderActionsProvider>
      </FolderActionProgressProvider>
    </MailboxPickerProvider>
  )
}

function OpenFolder(): ReactElement {
  const { mailboxId } = useParams()
  return <p>Open folder {mailboxId}</p>
}

function makeServer(withFilter = false): FakeJmapServer {
  const server = makeFakeJmapServer({
    ...(withFilter ? { capabilities: FAKE_LINAGORA_CAPABILITIES } : {}),
    mailboxes: [
      ...makeDefaultMailboxes(),
      makeMailbox({
        id: 'work',
        name: 'Work',
        unreadEmails: 2,
        totalEmails: 3
      }),
      makeMailbox({ id: 'clients', name: 'Clients', parentId: 'work' }),
      makeMailbox({ id: 'team', name: 'team', namespace: TEAM }),
      makeMailbox({
        id: 'team-inbox',
        name: 'INBOX',
        parentId: 'team',
        namespace: TEAM
      })
    ],
    emails: [
      makeEmail({ id: 'u1', mailboxIds: { work: true } }),
      makeEmail({ id: 'u2', mailboxIds: { work: true } }),
      makeEmail({
        id: 'r1',
        mailboxIds: { work: true },
        keywords: { $seen: true }
      }),
      makeEmail({ id: 'c1', mailboxIds: { clients: true } })
    ]
  })
  return server
}

async function renderTree(
  server: FakeJmapServer,
  route = '/mailbox/mailbox-inbox'
): Promise<void> {
  renderWithProviders(<Screen />, {
    route,
    path: '/',
    withJmapSession: true,
    jmapServer: server,
    childRoutes: <Route path="mailbox/:mailboxId" element={<OpenFolder />} />
  })
  await screen.findAllByTestId('mailbox-item')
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

async function openMenu(name: string): Promise<HTMLElement> {
  await userEvent.click(
    within(folder(name)).getByRole('button', { name: `Actions on ${name}` })
  )
  return screen.getByRole('menu', { name: 'Folder actions' })
}

/** The Inbox of the user in a picker: the team mailbox's Inbox comes after */
function userInboxOption(picker: HTMLElement): HTMLElement {
  const [found] = within(picker).getAllByRole('option', { name: 'Inbox' })
  if (!found) throw new Error('No Inbox option')
  return found
}

/** What a drag carries, as the browser gives it to the handlers */
function makeDataTransfer(): Pick<
  DataTransfer,
  'setData' | 'getData' | 'types' | 'effectAllowed' | 'dropEffect'
> {
  const data = new Map<string, string>()
  return {
    setData: (type: string, value: string): void => {
      data.set(type, value)
    },
    getData: (type: string): string => data.get(type) ?? '',
    get types(): string[] {
      return [...data.keys()]
    },
    effectAllowed: 'none',
    dropEffect: 'none'
  }
}

function mailbox(
  server: FakeJmapServer,
  id: string
): ReturnType<typeof makeMailbox> | undefined {
  return server.mailboxes.find(candidate => candidate.id === id)
}

describe('Folder actions', () => {
  it('creates a folder after checking its name, then opens it', async () => {
    const server = makeServer()
    await renderTree(server)

    await userEvent.click(screen.getByRole('button', { name: 'New folder' }))
    const dialog = screen.getByRole('dialog', { name: 'Create a New Folder' })
    const field = within(dialog).getByRole('textbox', { name: 'Folder Name' })
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create folder' })
    )
    expect(field).toHaveAccessibleDescription('Name of folder is required')
    expect(field).toHaveFocus()
    await userEvent.type(field, 'work')
    expect(field).toHaveAccessibleDescription(
      'This folder name is already taken'
    )
    const announcement = within(dialog).getByTestId('mailbox-name-announcement')
    expect(announcement).toHaveAttribute('role', 'status')
    expect(announcement).toHaveTextContent('This folder name is already taken')
    // A refused submit puts the message in again, for it to be said again
    const announced = announcement.firstElementChild
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create folder' })
    )
    expect(screen.getByRole('dialog', { name: 'Create a New Folder' })).toBe(
      dialog
    )
    expect(field).toHaveFocus()
    expect(announcement).toHaveTextContent('This folder name is already taken')
    expect(announcement.firstElementChild).not.toBe(announced)
    await userEvent.clear(field)
    await userEvent.type(field, 'Projects')
    expect(announcement).toHaveTextContent('')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create folder' })
    )

    expect(
      await screen.findByText(/^Open folder mailbox-created-/)
    ).toBeVisible()
    expect(folder('Projects')).toHaveAttribute('aria-current', 'page')
    expect(mailbox(server, 'mailbox-created-1')).toMatchObject({
      name: 'Projects',
      parentId: null,
      isSubscribed: true
    })
    expect(screen.getByTestId('toast')).toHaveTextContent(
      'You successfully created Projects folder'
    )
  })

  it('creates a subfolder, elsewhere when the location changes', async () => {
    const server = makeServer()
    await renderTree(server)

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'New subfolder'
      })
    )
    const dialog = screen.getByRole('dialog', { name: 'Create a New Folder' })
    const location = within(dialog).getByRole('combobox', {
      name: 'Select the folder location'
    })
    expect(location).toHaveTextContent('Work')
    await userEvent.click(location)
    await userEvent.click(
      within(
        screen.getByRole('dialog', { name: 'Select parent folder' })
      ).getByRole('option', { name: 'All folders' })
    )
    // Once the picker went
    await waitFor(() => {
      expect(location).toHaveTextContent('All folders')
    })
    await userEvent.type(
      await within(dialog).findByRole('textbox', { name: 'Folder Name' }),
      'Top'
    )
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create folder' })
    )

    await waitFor(() => {
      expect(mailbox(server, 'mailbox-created-1')).toMatchObject({
        name: 'Top',
        parentId: null
      })
    })
  })

  it('renames a folder from its context menu', async () => {
    const server = makeServer()
    await renderTree(server)

    fireEvent.contextMenu(folder('Work'), { clientX: 20, clientY: 20 })
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Rename folder' })
    )
    const field = within(
      screen.getByRole('dialog', { name: 'Rename folder' })
    ).getByRole('textbox', { name: 'Folder Name' })
    expect(field).toHaveValue('Work')
    await userEvent.clear(field)
    await userEvent.type(field, 'Job{Enter}')

    await waitFor(() => {
      expect(mailbox(server, 'work')?.name).toBe('Job')
    })
    expect(await screen.findByText('Job')).toBeVisible()
  })

  it('moves a folder to the top level, and back with Undo', async () => {
    const server = makeServer()
    await renderTree(server, '/mailbox/clients')

    await userEvent.click(
      within(await openMenu('Clients')).getByRole('menuitem', {
        name: 'Move folder'
      })
    )
    // As tmail-flutter: "Move To", the folder faded
    const picker = screen.getByRole('dialog', { name: 'Move To' })
    expect(
      within(picker).getByRole('option', { name: 'Clients' })
    ).toHaveAttribute('aria-disabled', 'true')
    expect(within(picker).queryByRole('option', { name: 'team' })).toBe(null)
    await userEvent.click(
      within(picker).getByRole('option', { name: 'All folders' })
    )

    await waitFor(() => {
      expect(mailbox(server, 'clients')?.parentId).toBe(null)
    })
    const toast = await screen.findByTestId('toast')
    expect(toast).toHaveTextContent('Moved to All folders')
    await userEvent.click(
      await within(toast).findByRole('button', { name: 'Undo' })
    )
    await waitFor(() => {
      expect(mailbox(server, 'clients')?.parentId).toBe('work')
    })
  })

  it('does not offer to move a folder where one has its name already', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({ id: 'work', name: 'Work' }),
        makeMailbox({ id: 'work-archive', name: 'Archive', parentId: 'work' }),
        makeMailbox({ id: 'archive', name: 'archive' }),
        makeMailbox({ id: 'projects', name: 'Projects' }),
        makeMailbox({
          id: 'projects-archive',
          name: 'ARCHIVE',
          parentId: 'projects'
        })
      ]
    })
    await renderTree(server, '/mailbox/work-archive')
    await userEvent.click(
      within(await openMenu('Archive')).getByRole('menuitem', {
        name: 'Move folder'
      })
    )

    const picker = screen.getByRole('dialog', { name: 'Move To' })
    expect(
      within(picker).getByRole('option', { name: 'All folders' })
    ).toHaveAttribute('aria-disabled', 'true')
    expect(
      within(picker).getByRole('option', { name: 'Projects' })
    ).toHaveAttribute('aria-disabled', 'true')
    expect(userInboxOption(picker)).not.toHaveAttribute('aria-disabled')
    await userEvent.click(
      within(picker).getByRole('option', { name: 'All folders' })
    )
    expect(mailbox(server, 'work-archive')?.parentId).toBe('work')
  })

  it('moves a folder dropped onto another under it, and back with Undo', async () => {
    const server = makeServer()
    await renderTree(server, '/mailbox/clients')
    const dataTransfer = makeDataTransfer()

    expect(folder('Clients')).toHaveAttribute('draggable', 'true')
    fireEvent.dragStart(folder('Clients'), { dataTransfer })
    const target = within(folder('Inbox')).getByRole('link')
    fireEvent.dragEnter(target, { dataTransfer })
    expect(folder('Inbox').querySelector('[data-drop-over]')).not.toBe(null)
    fireEvent.dragOver(target, { dataTransfer })
    fireEvent.drop(target, { dataTransfer })
    fireEvent.dragEnd(folder('Clients'), { dataTransfer })

    await waitFor(() => {
      expect(mailbox(server, 'clients')?.parentId).toBe('mailbox-inbox')
    })
    const toast = await screen.findByTestId('toast')
    expect(toast).toHaveTextContent('Moved to Inbox')
    await userEvent.click(
      await within(toast).findByRole('button', { name: 'Undo' })
    )
    await waitFor(() => {
      expect(mailbox(server, 'clients')?.parentId).toBe('work')
    })
  })

  it('expands the collapsed folder a folder is dropped onto, to show it', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({ id: 'work', name: 'Work' }),
        makeMailbox({ id: 'old', name: 'Old', parentId: 'work' }),
        makeMailbox({ id: 'projects', name: 'Projects' })
      ]
    })
    await renderTree(server)
    expect(folder('Work')).toHaveAttribute('aria-expanded', 'false')
    const dataTransfer = makeDataTransfer()

    fireEvent.dragStart(folder('Projects'), { dataTransfer })
    const target = within(folder('Work')).getByRole('link')
    fireEvent.dragEnter(target, { dataTransfer })
    fireEvent.dragOver(target, { dataTransfer })
    fireEvent.drop(target, { dataTransfer })
    fireEvent.dragEnd(folder('Projects'), { dataTransfer })

    await waitFor(() => {
      expect(mailbox(server, 'projects')?.parentId).toBe('work')
    })
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Moved to Work'
    )
    expect(folder('Work')).toHaveAttribute('aria-expanded', 'true')
    expect(folder('Projects')).toBeVisible()
  })

  it('expands the collapsed folder a folder moves under from its menu', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({ id: 'work', name: 'Work' }),
        makeMailbox({ id: 'old', name: 'Old', parentId: 'work' }),
        makeMailbox({ id: 'projects', name: 'Projects' })
      ]
    })
    await renderTree(server)

    await userEvent.click(
      within(await openMenu('Projects')).getByRole('menuitem', {
        name: 'Move folder'
      })
    )
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Move To' })).getByRole(
        'option',
        { name: 'Work' }
      )
    )

    await waitFor(() => {
      expect(mailbox(server, 'projects')?.parentId).toBe('work')
    })
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Moved to Work'
    )
    expect(folder('Work')).toHaveAttribute('aria-expanded', 'true')
    expect(folder('Old')).toBeVisible()
  })

  it('refuses a folder dropped onto itself, a subfolder of its own, its parent or a folder with its name', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({ id: 'work', name: 'Work' }),
        makeMailbox({ id: 'clients', name: 'Clients', parentId: 'work' }),
        makeMailbox({ id: 'projects', name: 'Projects' }),
        makeMailbox({ id: 'other', name: 'clients', parentId: 'projects' })
      ]
    })
    await renderTree(server, '/mailbox/clients')
    const isDropOver = (
      name: string,
      dataTransfer: ReturnType<typeof makeDataTransfer>
    ): boolean => {
      const target = within(folder(name)).getByRole('link')
      fireEvent.dragEnter(target, { dataTransfer })
      const isOver = folder(name).querySelector('[data-drop-over]') !== null
      fireEvent.dragLeave(target, { dataTransfer })
      return isOver
    }

    // System folders do not move, as their menu says
    expect(folder('Inbox')).not.toHaveAttribute('draggable')
    const workDrag = makeDataTransfer()
    fireEvent.dragStart(folder('Work'), { dataTransfer: workDrag })
    expect(isDropOver('Work', workDrag)).toBe(false)
    expect(isDropOver('Clients', workDrag)).toBe(false)
    expect(isDropOver('Projects', workDrag)).toBe(true)
    fireEvent.dragEnd(folder('Work'), { dataTransfer: workDrag })

    const clientsDrag = makeDataTransfer()
    fireEvent.dragStart(folder('Clients'), { dataTransfer: clientsDrag })
    expect(isDropOver('Work', clientsDrag)).toBe(false)
    expect(isDropOver('Projects', clientsDrag)).toBe(false)
    fireEvent.drop(within(folder('Projects')).getByRole('link'), {
      dataTransfer: clientsDrag
    })
    fireEvent.dragEnd(folder('Clients'), { dataTransfer: clientsDrag })
    expect(mailbox(server, 'clients')?.parentId).toBe('work')
  })

  it('deletes a folder with its subfolders and emails, and leaves it for the Inbox', async () => {
    const server = makeServer()
    await renderTree(server, '/mailbox/work')

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Delete folder'
      })
    )
    const dialog = screen.getByRole('dialog', { name: 'Delete folders' })
    expect(dialog).toHaveTextContent('"Work" folder and all of the sub-folders')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete' })
    )

    expect(await screen.findByText('Open folder mailbox-inbox')).toBeVisible()
    expect(server.mailboxes.map(item => item.id)).not.toEqual(
      expect.arrayContaining(['work', 'clients'])
    )
    expect(server.emails).toEqual([])
    const destroyed = server.requests.flatMap(({ methodCalls }) =>
      methodCalls
        .filter(([name]) => name === 'Mailbox/set')
        .map(([, args]) => args.destroy)
    )
    expect(destroyed).toEqual([['clients'], ['work']])
  })

  it('deletes the subfolders another client created since the tree loaded', async () => {
    const server = makeServer()
    await renderTree(server)
    // Not pushed: the tree does not know it
    server.addMailbox(
      makeMailbox({ id: 'fresh', name: 'Fresh', parentId: 'clients' })
    )

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Delete folder'
      })
    )
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Delete folders' })).getByRole(
        'button',
        { name: 'Delete' }
      )
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Folders deleted'
    )
    expect(server.mailboxes.map(item => item.id)).not.toEqual(
      expect.arrayContaining(['fresh', 'clients', 'work'])
    )
  })

  describe('when the cache has a former parent of a folder', () => {
    /** Moves Clients out of Work without a change: the cache never knows */
    async function renderStaleTree(): Promise<FakeJmapServer> {
      const server = makeServer()
      await renderTree(server)
      const clients = mailbox(server, 'clients')
      if (!clients) throw new Error('No folder Clients')
      clients.parentId = null
      return server
    }

    it('does not delete it with that parent', async () => {
      const server = await renderStaleTree()

      await userEvent.click(
        within(await openMenu('Work')).getByRole('menuitem', {
          name: 'Delete folder'
        })
      )
      await userEvent.click(
        within(
          screen.getByRole('dialog', { name: 'Delete folders' })
        ).getByRole('button', { name: 'Delete' })
      )

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Folders deleted'
      )
      expect(mailbox(server, 'work')).toBeUndefined()
      expect(mailbox(server, 'clients')).toBeDefined()
      expect(server.emails.map(email => email.id)).toEqual(['c1'])
    })

    it('does not hide it with that parent', async () => {
      const server = await renderStaleTree()

      await userEvent.click(
        within(await openMenu('Work')).getByRole('menuitem', {
          name: 'Hide folder'
        })
      )

      await waitFor(() => {
        expect(mailbox(server, 'work')?.isSubscribed).toBe(false)
      })
      expect(mailbox(server, 'clients')?.isSubscribed).not.toBe(false)
    })
  })

  it('deletes nothing, and says so, when the folders cannot be read', async () => {
    const server = makeServer()
    await renderTree(server)
    const logged = jest.spyOn(console, 'error').mockImplementation()
    const menu = await openMenu('Work')
    server.methodErrors.set('Mailbox/get', 'serverFail')

    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Delete folder' })
    )
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Delete folders' })).getByRole(
        'button',
        { name: 'Delete' }
      )
    )

    expect(await screen.findByRole('alert')).toBeVisible()
    expect(server.callsOf('Mailbox/set')).toHaveLength(0)
    expect(logged).toHaveBeenCalled()
    logged.mockRestore()
  })

  it('marks every email of a folder read', async () => {
    const server = makeServer()
    await renderTree(server)

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Mark as read'
      })
    )

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You’ve marked all messages in "Work" as read'
    )
    expect(
      server.emails
        .filter(email => 'work' in email.mailboxIds)
        .every(email => '$seen' in email.keywords)
    ).toBe(true)
  })

  it('shows the progress of marking a folder read, as tmail-flutter', async () => {
    const server = makeServer()
    await renderTree(server)
    const release = server.holdRequests('Email/set')

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Mark as read'
      })
    )

    const bar = await screen.findByRole('progressbar', {
      name: 'Marking all messages in "Work" as read'
    })
    await waitFor(() => {
      expect(bar).toHaveAttribute('aria-valuenow', '0')
    })
    expect(
      screen.getByTestId('folder-action-progress-status')
    ).toHaveTextContent('Marking all messages in "Work" as read')

    release()
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You’ve marked all messages in "Work" as read'
    )
    expect(screen.queryByRole('progressbar')).toBe(null)
    expect(
      screen.getByTestId('folder-action-progress-status')
    ).toBeEmptyDOMElement()
  })

  it('hides a folder and its subfolders, then shows it from the folder search', async () => {
    const server = makeServer()
    await renderTree(server)

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Hide folder'
      })
    )
    await waitFor(() => {
      expect(screen.queryByText('Work')).toBe(null)
    })
    expect(mailbox(server, 'work')?.isSubscribed).toBe(false)
    expect(mailbox(server, 'clients')?.isSubscribed).toBe(false)

    await userEvent.click(screen.getByTestId('mailbox-search-button'))
    await userEvent.type(screen.getByTestId('mailbox-search-input'), 'Work')
    expect(
      within(folder('Work')).getByTestId('mailbox-item-hidden')
    ).toHaveTextContent('hidden')
    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Show folder'
      })
    )

    await waitFor(() => {
      expect(mailbox(server, 'work')?.isSubscribed).toBe(true)
    })
    // As tmail-flutter: its ancestors show too, not its subfolders
    expect(mailbox(server, 'clients')?.isSubscribed).toBe(false)
  })

  it('lists team mailboxes apart, with the actions their rights allow', async () => {
    const server = makeServer()
    const rights = {
      ...makeMailbox({ id: 'x', name: 'x' }).myRights,
      mayCreateChild: false,
      mayRename: false,
      mayDelete: false
    }
    server.mailboxes.forEach(item => {
      if (item.namespace === TEAM) item.myRights = rights
    })
    await renderTree(server)

    const section = screen.getByTestId('team-mailboxes-section')
    expect(
      within(section).getByRole('heading', { name: 'Team mailboxes' })
    ).toBeVisible()
    expect(
      within(section).getByRole('tree', { name: 'Team mailboxes' })
    ).toBeVisible()
    const menu = await openMenu('team')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map(item => item.textContent)
    ).toEqual(['Hide folder'])
  })

  it('moves the content of a folder to another, and back with Undo', async () => {
    const server = makeServer()
    await renderTree(server)

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Move folder content'
      })
    )
    const picker = screen.getByRole('dialog', { name: 'Move To' })
    expect(
      within(picker).getByRole('option', { name: 'Work' })
    ).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(userInboxOption(picker))

    await waitFor(() => {
      expect(
        server.emails
          .filter(email => 'mailbox-inbox' in email.mailboxIds)
          .map(email => email.id)
          .sort()
      ).toEqual(['r1', 'u1', 'u2'])
    })
    expect(server.emails.find(email => email.id === 'c1')?.mailboxIds).toEqual({
      clients: true
    })
    const toast = await screen.findByTestId('toast')
    expect(toast).toHaveTextContent('Moved to Inbox')
    await userEvent.click(
      await within(toast).findByRole('button', { name: 'Undo' })
    )
    await waitFor(() => {
      expect(
        server.emails.filter(email => 'work' in email.mailboxIds)
      ).toHaveLength(3)
    })
  })

  it('says so when some emails could not be moved', async () => {
    const server = makeServer()
    server.setErrors.set('u2', 'forbidden')
    await renderTree(server)

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Move folder content'
      })
    )
    await userEvent.click(
      userInboxOption(screen.getByRole('dialog', { name: 'Move To' }))
    )

    const toast = await screen.findByTestId('toast')
    expect(toast).toHaveTextContent(
      'Failed to move all emails from this folder to another folder.'
    )
    expect(within(toast).queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('opens a folder in a new tab with a link', async () => {
    await renderTree(makeServer())

    const link = within(await openMenu('Work')).getByRole('menuitem', {
      name: 'Open in new tab'
    })

    expect(link).toHaveAttribute('href', '/mailbox/work')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('creates a filter from a folder, moving to it', async () => {
    const server = makeServer(true)
    const filter = installFakeFilter(server)
    await renderTree(server)

    await userEvent.click(
      within(await openMenu('Work')).getByRole('menuitem', {
        name: 'Create filter'
      })
    )
    const dialog = screen.getByRole('dialog', { name: 'Create a New Rule' })
    expect(
      within(dialog).getByTestId('rule-action-folder-button')
    ).toHaveTextContent('Work')
    await userEvent.type(within(dialog).getByTestId('rule-name-input'), 'Work')
    await userEvent.type(
      within(dialog).getByTestId('rule-condition-value-input'),
      'boss@'
    )
    await userEvent.click(within(dialog).getByTestId('create-rule-button'))

    await waitFor(() => {
      expect(filter.rules()).toHaveLength(1)
    })
    expect(filter.rules()[0]).toMatchObject({
      name: 'Work',
      action: { appendIn: { mailboxIds: ['work'] } }
    })
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'New filter was created'
    )
  })

  it('does not offer to create a filter when the server has none', async () => {
    await renderTree(makeServer())

    expect(
      within(await openMenu('Work')).queryByRole('menuitem', {
        name: 'Create filter'
      })
    ).toBeNull()
  })

  describe('sub-addressing', () => {
    function makeSubaddressingServer(isSupported = true): FakeJmapServer {
      return makeFakeJmapServer({
        capabilities: {
          'urn:apache:james:params:jmap:mail:shares': {
            subaddressingSupported: isSupported
          }
        },
        mailboxes: [
          ...makeDefaultMailboxes(),
          makeMailbox({ id: 'projects', name: 'Projects' }),
          makeMailbox({
            id: 'mongolia',
            name: 'Mongolia',
            parentId: 'projects',
            rights: { anyone: ['l'] }
          })
        ]
      })
    }

    function rightsOf(
      server: FakeJmapServer,
      id: string
    ): Record<string, string[]> | undefined {
      return mailbox(server, id)?.rights
    }

    // Two round trips and a dialog: past 5 s on a loaded machine
    it('allows it after showing the subaddress, which can be copied', async () => {
      const user = userEvent.setup()
      const server = makeSubaddressingServer()
      await renderTree(server)
      if (!screen.queryAllByText('Mongolia').length) {
        await user.click(
          within(folder('Projects')).getByTestId('mailbox-expand-button')
        )
      }

      const menu = await openMenu('Mongolia')
      expect(
        await within(menu).findByRole('menuitem', {
          name: 'Allow subaddressing'
        })
      ).toBeVisible()
      expect(
        within(menu).queryByRole('menuitem', { name: 'Copy subaddress' })
      ).toBe(null)
      await user.click(
        within(menu).getByRole('menuitem', { name: 'Allow subaddressing' })
      )

      const dialog = await screen.findByRole('dialog', {
        name: 'Allow subaddressing'
      })
      expect(dialog).toHaveTextContent(
        'You are about to allow anyone to send emails directly to your folder "Mongolia" using:'
      )
      // The path from the top, with dots
      expect(
        within(dialog).getByTestId('subaddressing-address')
      ).toHaveTextContent('alice+Projects.Mongolia@example.com')
      await user.click(
        within(dialog).getByRole('button', { name: 'Copy subaddress' })
      )
      expect(await navigator.clipboard.readText()).toBe(
        'alice+Projects.Mongolia@example.com'
      )
      await user.click(within(dialog).getByRole('button', { name: 'Allow' }))

      // The other rights of anyone stay
      await waitFor(() => {
        expect(rightsOf(server, 'mongolia')).toEqual({ anyone: ['l', 'p'] })
      })
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'You have successfully allowed subaddressing for this folder'
      )
    }, 15_000)

    it('disallows it, keeping the other rights of anyone', async () => {
      const user = userEvent.setup()
      const server = makeSubaddressingServer()
      const projects = server.mailboxes.find(({ id }) => id === 'projects')
      if (projects) projects.rights = { anyone: ['l', 'p'] }
      await renderTree(server)

      const menu = await openMenu('Projects')
      await user.click(
        await within(menu).findByRole('menuitem', {
          name: 'Disallow subaddressing'
        })
      )

      await waitFor(() => {
        expect(rightsOf(server, 'projects')).toEqual({ anyone: ['l'] })
      })
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'You have successfully disallowed subaddressing for this folder'
      )
    })

    it('copies the subaddress of a folder that takes it, from its menu', async () => {
      const user = userEvent.setup()
      const server = makeSubaddressingServer()
      const projects = server.mailboxes.find(({ id }) => id === 'projects')
      if (projects) projects.rights = { anyone: ['p'] }
      await renderTree(server)

      const menu = await openMenu('Projects')
      await user.click(
        await within(menu).findByRole('menuitem', { name: 'Copy subaddress' })
      )

      expect(await navigator.clipboard.readText()).toBe(
        'alice+Projects@example.com'
      )
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Email subaddress copied to clipboard'
      )
    })

    it('reads the rights of a folder once, however often its menu opens', async () => {
      const user = userEvent.setup()
      const server = makeSubaddressingServer()
      await renderTree(server)
      const rightsReads = (): Record<string, unknown>[] =>
        server
          .callsOf('Mailbox/get')
          .filter(({ ids }) => Array.isArray(ids) && ids.includes('projects'))

      for (let opening = 0; opening < 3; opening++) {
        const menu = await openMenu('Projects')
        await within(menu).findByRole('menuitem', {
          name: 'Allow subaddressing'
        })
        await user.keyboard('{Escape}')
        await waitFor(() => {
          expect(screen.queryByRole('menu')).toBe(null)
        })
      }

      expect(rightsReads()).toHaveLength(1)
    })

    it('leaves the folder as it was when the allowing is cancelled', async () => {
      const user = userEvent.setup()
      const server = makeSubaddressingServer()
      await renderTree(server)

      const menu = await openMenu('Projects')
      await user.click(
        await within(menu).findByRole('menuitem', {
          name: 'Allow subaddressing'
        })
      )
      await user.click(
        within(
          await screen.findByRole('dialog', { name: 'Allow subaddressing' })
        ).getByRole('button', { name: 'Cancel' })
      )

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null)
      })
      expect(server.callsOf('Mailbox/set')).toEqual([])
    })

    describe('in a team mailbox', () => {
      function makeTeamServer(
        teamRights: Record<string, string[]>
      ): FakeJmapServer {
        const server = makeSubaddressingServer()
        server.mailboxes.push(
          makeMailbox({ id: 'team', name: 'team', namespace: TEAM }),
          makeMailbox({
            id: 'team-inbox',
            name: 'INBOX',
            parentId: 'team',
            namespace: TEAM,
            rights: teamRights
          }),
          makeMailbox({
            id: 'team-projects',
            name: 'Campaigns',
            parentId: 'team',
            namespace: TEAM,
            rights: teamRights
          })
        )
        return server
      }

      async function openTeamMenu(
        server: FakeJmapServer,
        name: string
      ): Promise<HTMLElement> {
        await renderTree(server)
        if (!screen.queryAllByText(name).length) {
          await userEvent.click(
            within(folder('team')).getByTestId('mailbox-expand-button')
          )
        }
        return openMenu(name)
      }

      const MANAGER = ['l', 'r', 'w', 'i', 'p', 'a']

      it('lets a manager allow it, on the address of the team mailbox', async () => {
        const user = userEvent.setup()
        const server = makeTeamServer({ 'alice@example.com': MANAGER })

        const menu = await openTeamMenu(server, 'Campaigns')
        await user.click(
          await within(menu).findByRole('menuitem', {
            name: 'Allow subaddressing'
          })
        )

        const dialog = await screen.findByRole('dialog', {
          name: 'Allow subaddressing'
        })
        // The path under the root of the team mailbox
        expect(
          within(dialog).getByTestId('subaddressing-address')
        ).toHaveTextContent('team+Campaigns@example.com')
        await user.click(within(dialog).getByRole('button', { name: 'Allow' }))

        await waitFor(() => {
          expect(rightsOf(server, 'team-projects')).toEqual({
            'alice@example.com': MANAGER,
            anyone: ['p']
          })
        })
      }, 15_000)

      it('lets a manager disallow it, and copy the subaddress while it is on', async () => {
        const user = userEvent.setup()
        const server = makeTeamServer({
          'alice@example.com': MANAGER,
          anyone: ['p']
        })

        const menu = await openTeamMenu(server, 'Campaigns')
        await user.click(
          await within(menu).findByRole('menuitem', {
            name: 'Copy subaddress'
          })
        )
        expect(await navigator.clipboard.readText()).toBe(
          'team+Campaigns@example.com'
        )

        await user.click(
          await within(await openMenu('Campaigns')).findByRole('menuitem', {
            name: 'Disallow subaddressing'
          })
        )
        await waitFor(() => {
          expect(rightsOf(server, 'team-projects')).toEqual({
            'alice@example.com': MANAGER
          })
        })
      }, 15_000)

      it('offers a member, who sees only their own rights, nothing to change', async () => {
        const server = makeTeamServer({
          'alice@example.com': ['l', 'r', 'w', 'i', 'p']
        })

        const menu = await openTeamMenu(server, 'Campaigns')

        await waitFor(() => {
          expect(
            server
              .callsOf('Mailbox/get')
              .some(
                ({ ids }) => Array.isArray(ids) && ids.includes('team-projects')
              )
          ).toBe(true)
        })
        expect(
          within(menu).getByRole('menuitem', { name: 'Open in new tab' })
        ).toBeVisible()
        expect(within(menu).queryByText(/subaddress/i)).toBe(null)
      })

      it('offers nothing of it on the system folders of a team mailbox', async () => {
        const server = makeTeamServer({
          'alice@example.com': MANAGER,
          anyone: ['p']
        })

        const menu = await openTeamMenu(server, 'Inbox')

        expect(within(menu).queryByText(/subaddress/i)).toBe(null)
      })
    })

    it('offers nothing of it on a server that does not deliver subaddresses', async () => {
      await renderTree(makeSubaddressingServer(false))

      const menu = await openMenu('Projects')

      expect(
        within(menu).getByRole('menuitem', { name: 'Rename folder' })
      ).toBeVisible()
      expect(within(menu).queryByText(/subaddress/i)).toBe(null)
    })
  })
})
