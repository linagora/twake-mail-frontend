import { VirtuosoMockContext } from '@linagora/twake-mui'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { Outlet, Route, useParams } from 'react-router'

import { EmailView } from '@common/features/email/EmailView'
import { ShortcutsProvider } from '@common/features/shortcuts/ShortcutsProvider'
import { THREAD_PREFERENCE_STORAGE_KEY } from '@common/features/settings/threadPreference'
import { HOVER_SHORTCUTS_STORAGE_KEY } from '@common/features/shortcuts/shortcutsSetting'
import { EmailList } from '@common/features/thread/EmailList'
import { ListFilterProvider } from '@common/features/thread/ListFilterProvider'
import {
  makeDefaultMailboxes,
  makeEmailWithBody,
  makeFakeJmapServer,
  makeMailbox,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'
import { listEmailsOneByOne } from '@common/testing/emailsOneByOne'
import { pointMouseAt } from '@common/testing/mousePointer'

function MailScreen(): ReactElement {
  return (
    <ShortcutsProvider>
      <ListFilterProvider>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 10_000, itemHeight: 56 }}
        >
          <Outlet />
        </VirtuosoMockContext.Provider>
      </ListFilterProvider>
    </ShortcutsProvider>
  )
}

function ListPage(): ReactElement {
  const { mailboxId = '' } = useParams()
  return <EmailList mailboxId={mailboxId} />
}

function ViewPage(): ReactElement {
  const { mailboxId = '', emailId = '' } = useParams()
  return (
    <EmailView
      mailboxId={mailboxId}
      emailId={emailId}
      backPath={`/mailbox/${mailboxId}`}
    />
  )
}

function makeServer(): FakeJmapServer {
  return makeFakeJmapServer({
    mailboxes: [
      ...makeDefaultMailboxes(),
      makeMailbox({ id: 'mailbox-archive', name: 'Archive', role: 'archive' })
    ],
    emails: ['First', 'Second', 'Third'].map((subject, index) =>
      makeEmailWithBody(
        {
          id: `e${index + 1}`,
          subject,
          keywords: { $seen: true },
          receivedAt: `2026-10-0${3 - index}T08:00:00Z`
        },
        { text: `${subject} body` }
      )
    )
  })
}

function renderMailScreen(server: FakeJmapServer, route: string): void {
  renderWithProviders(<MailScreen />, {
    route,
    path: '/',
    withJmapSession: true,
    jmapServer: server,
    childRoutes: (
      <>
        <Route path="mailbox/:mailboxId" element={<ListPage />} />
        <Route
          path="mailbox/:mailboxId/email/:emailId"
          element={<ViewPage />}
        />
      </>
    )
  })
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

function rowLink(subject: string): HTMLElement {
  return within(row(subject)).getByRole('link')
}

describe('Email keyboard shortcuts', () => {
  listEmailsOneByOne()

  it('moves between the rows and archives the focused one', async () => {
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    rowLink('First').focus()

    await userEvent.keyboard('j')
    expect(rowLink('Second')).toHaveFocus()
    await userEvent.keyboard('k')
    expect(rowLink('First')).toHaveFocus()

    await userEvent.keyboard('e')

    await waitFor(() => {
      expect(screen.queryByText('First')).toBe(null)
    })
    expect(rowLink('Second')).toHaveFocus()
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Moved to Archive'
    )
    expect(server.emails.find(email => email.id === 'e1')?.mailboxIds).toEqual({
      'mailbox-archive': true
    })
  })

  it('asks before deleting forever from the Trash', async () => {
    const server = makeServer()
    server.emails.forEach(email => {
      email.mailboxIds = { 'mailbox-trash': true }
    })
    renderMailScreen(server, '/mailbox/mailbox-trash')
    await screen.findByText('First')
    rowLink('First').focus()

    await userEvent.keyboard('#')

    const dialog = await screen.findByRole('dialog', {
      name: 'Delete message forever'
    })
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete' })
    )

    await waitFor(() => {
      expect(server.emails.map(email => email.id)).toEqual(['e2', 'e3'])
    })
  })

  it('archives the open email and goes back to the list, on the next row', async () => {
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e1')
    await screen.findByTestId('email-view-subject')

    await userEvent.keyboard('e')

    // The first row: virtuoso does not render a list scrolled to another
    // row without layout (jsdom)
    expect(await screen.findByText('Second')).toBeVisible()
    expect(screen.queryByTestId('email-view')).toBe(null)
    expect(screen.queryByText('First')).toBe(null)
    await waitFor(() => {
      expect(rowLink('Second')).toHaveFocus()
    })
  })

  it('closes the open email with Escape, back on its row', async () => {
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e1')
    await screen.findByTestId('email-view-subject')

    await userEvent.keyboard('{Escape}')

    expect(await screen.findByText('Second')).toBeVisible()
    expect(screen.queryByTestId('email-view')).toBe(null)
    await waitFor(() => {
      expect(rowLink('First')).toHaveFocus()
    })
  })

  it('opens the next and the previous email of the folder', async () => {
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e2')
    await screen.findByTestId('email-view-subject')

    await userEvent.keyboard('j')
    expect(await screen.findByTestId('email-view-subject')).toHaveTextContent(
      'Third'
    )
    await userEvent.keyboard('k')
    await waitFor(() => {
      expect(screen.getByTestId('email-view-subject')).toHaveTextContent(
        'Second'
      )
    })
  })

  it('opens the next and the previous email with the arrows, as tmail-flutter', async () => {
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e2')
    await screen.findByTestId('email-view-subject')

    await userEvent.keyboard('{ArrowRight}')
    expect(await screen.findByTestId('email-view-subject')).toHaveTextContent(
      'Third'
    )
    await userEvent.keyboard('{ArrowLeft}')
    await waitFor(() => {
      expect(screen.getByTestId('email-view-subject')).toHaveTextContent(
        'Second'
      )
    })
  })

  it('marks the focused row read with q, and deletes it with Delete', async () => {
    const server = makeServer()
    server.emails.forEach(email => {
      email.keywords = {}
    })
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    rowLink('First').focus()

    await userEvent.keyboard('q')

    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'e1')?.keywords).toEqual({
        $seen: true
      })
    })
    expect(rowLink('First')).toHaveFocus()

    await userEvent.keyboard('{Delete}')

    await waitFor(() => {
      expect(
        server.emails.find(email => email.id === 'e1')?.mailboxIds
      ).toEqual({ 'mailbox-trash': true })
    })
  })
})

describe('Previous / Next with conversations', () => {
  it('follows the rows of the list: one per conversation', async () => {
    const server = makeServer()
    // "Second" is a reply in the conversation of "First": one row for both
    server.emails.forEach(email => {
      if (email.id === 'e2') email.threadId = 'thread-e1'
    })
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e1')
    expect(await screen.findByTestId('conversation-subject')).toHaveTextContent(
      'First'
    )

    // The top row: nothing above it
    await waitFor(() => {
      expect(screen.getByTestId('email-view-next-button')).toBeEnabled()
    })
    expect(screen.getByTestId('email-view-previous-button')).toBeDisabled()
    await userEvent.click(screen.getByTestId('email-view-next-button'))

    // The next row, not "Second", the other message of the conversation
    await waitFor(() => {
      expect(screen.getByTestId('conversation-subject')).toHaveTextContent(
        'Third'
      )
    })
  })
})

describe('Previous / Next with the Unread filter', () => {
  listEmailsOneByOne()

  it('keeps the rows shown when the email opened, though it is now read', async () => {
    const server = makeServer()
    server.emails.forEach(email => {
      email.keywords = {}
    })
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    await userEvent.click(screen.getByTestId('list-filter-button'))
    await userEvent.click(await screen.findByTestId('quick-filter-unread'))

    await userEvent.click(rowLink('Second'))
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'e2')?.keywords).toEqual({
        $seen: true
      })
    })

    await waitFor(() => {
      expect(screen.getByTestId('email-view-next-button')).toBeEnabled()
    })
    expect(screen.getByTestId('email-view-previous-button')).toBeEnabled()
    await userEvent.keyboard('j')
    await waitFor(() => {
      expect(screen.getByTestId('email-view-subject')).toHaveTextContent(
        'Third'
      )
    })
    // "Second" left the filtered rows: above "Third" is now "First"
    await userEvent.click(screen.getByTestId('email-view-previous-button'))
    await waitFor(() => {
      expect(screen.getByTestId('email-view-subject')).toHaveTextContent(
        'First'
      )
    })
  })
})

describe('Email keyboard shortcuts on the hovered row', () => {
  listEmailsOneByOne()

  afterEach(() => {
    window.localStorage.removeItem(HOVER_SHORTCUTS_STORAGE_KEY)
    pointMouseAt(null)
  })

  /** Rests the mouse pointer over the row of `subject` */
  async function hoverRow(subject: string): Promise<void> {
    pointMouseAt(row(subject))
    await userEvent.hover(row(subject))
  }

  it('acts on the focused row while the preference is off', async () => {
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    rowLink('First').focus()
    await hoverRow('Second')

    await userEvent.keyboard('e')

    await waitFor(() => {
      expect(screen.queryByText('First')).toBe(null)
    })
    expect(screen.getByText('Second')).toBeInTheDocument()
  })

  it('acts on the row under the mouse pointer before the focused one, and leaves the focus', async () => {
    window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    rowLink('First').focus()
    await hoverRow('Second')

    await userEvent.keyboard('e')

    await waitFor(() => {
      expect(screen.queryByText('Second')).toBe(null)
    })
    expect(server.emails.find(email => email.id === 'e2')?.mailboxIds).toEqual({
      'mailbox-archive': true
    })
    expect(rowLink('First')).toHaveFocus()
  })

  it('acts next on the row that came under a pointer at rest, not on the focused one', async () => {
    window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    rowLink('First').focus()
    await hoverRow('Second')
    await userEvent.keyboard('e')
    await waitFor(() => {
      expect(screen.queryByText('Second')).toBe(null)
    })

    // No pointer event: the next row took the place of the archived one
    pointMouseAt(row('Third'))
    await userEvent.keyboard('e')

    await waitFor(() => {
      expect(screen.queryByText('Third')).toBe(null)
    })
    expect(screen.getByText('First')).toBeInTheDocument()
  })

  it('acts on the focused row once the keyboard moved it, until the mouse moves', async () => {
    window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    rowLink('First').focus()
    await hoverRow('Third')

    await userEvent.keyboard('j')
    expect(rowLink('Second')).toHaveFocus()
    await userEvent.keyboard('s')

    await waitFor(() => {
      expect(
        server.emails.find(email => email.id === 'e2')?.keywords.$flagged
      ).toBe(true)
    })
    expect(
      server.emails.find(email => email.id === 'e3')?.keywords.$flagged
    ).toBeUndefined()
  })

  it('acts on the focused row once an arrow key moved it', async () => {
    window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    rowLink('First').focus()
    await hoverRow('Third')

    await userEvent.keyboard('{ArrowDown}')
    expect(rowLink('Second')).toHaveFocus()
    await userEvent.keyboard('s')

    await waitFor(() => {
      expect(
        server.emails.find(email => email.id === 'e2')?.keywords.$flagged
      ).toBe(true)
    })
    expect(
      server.emails.find(email => email.id === 'e3')?.keywords.$flagged
    ).toBeUndefined()
  })

  it('stars the hovered row, then the focused one once the pointer left the window', async () => {
    window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
    const server = makeServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox')
    await screen.findByText('First')
    rowLink('First').focus()
    await hoverRow('Third')

    await userEvent.keyboard('s')
    await waitFor(() => {
      expect(
        server.emails.find(email => email.id === 'e3')?.keywords.$flagged
      ).toBe(true)
    })

    await userEvent.unhover(row('Third'))
    document.dispatchEvent(
      new PointerEvent('pointerout', {
        pointerType: 'mouse',
        relatedTarget: null
      })
    )
    await userEvent.keyboard('s')
    await waitFor(() => {
      expect(
        server.emails.find(email => email.id === 'e1')?.keywords.$flagged
      ).toBe(true)
    })
  })

  describe('beside an open email', () => {
    function renderSplitScreen(server: FakeJmapServer): void {
      renderWithProviders(<MailScreen />, {
        route: '/mailbox/mailbox-inbox/email/e1',
        path: '/',
        withJmapSession: true,
        jmapServer: server,
        childRoutes: (
          <>
            <Route path="mailbox/:mailboxId" element={<ListPage />} />
            <Route
              path="mailbox/:mailboxId/email/:emailId"
              element={
                <>
                  <ListPage />
                  <ViewPage />
                </>
              }
            />
          </>
        )
      })
    }

    it('leaves the actions to the hovered row, and the moves to the open email', async () => {
      window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
      const server = makeServer()
      renderSplitScreen(server)
      await screen.findByTestId('email-view-subject')
      await screen.findByText('Third')
      await hoverRow('Third')

      await userEvent.keyboard('s')
      await waitFor(() => {
        expect(
          server.emails.find(email => email.id === 'e3')?.keywords.$flagged
        ).toBe(true)
      })
      expect(
        server.emails.find(email => email.id === 'e1')?.keywords.$flagged
      ).toBeUndefined()

      // j opens the next email, from the open one, whatever is hovered
      await userEvent.keyboard('j')
      await waitFor(() => {
        expect(screen.getByTestId('email-view-subject')).toHaveTextContent(
          'Second'
        )
      })
    })

    it('leaves the actions to the email j opened, not to the row the mouse rests on', async () => {
      window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
      const server = makeServer()
      renderSplitScreen(server)
      await screen.findByTestId('email-view-subject')
      await screen.findByText('Third')
      await hoverRow('Third')

      await userEvent.keyboard('j')
      await waitFor(() => {
        expect(screen.getByTestId('email-view-subject')).toHaveTextContent(
          'Second'
        )
      })
      await userEvent.keyboard('s')

      await waitFor(() => {
        expect(
          server.emails.find(email => email.id === 'e2')?.keywords.$flagged
        ).toBe(true)
      })
      expect(
        server.emails.find(email => email.id === 'e3')?.keywords.$flagged
      ).toBeUndefined()
    })

    it('leaves the actions to the open email without a hovered row', async () => {
      window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
      const server = makeServer()
      renderSplitScreen(server)
      await screen.findByTestId('email-view-subject')

      await userEvent.keyboard('s')

      await waitFor(() => {
        expect(
          server.emails.find(email => email.id === 'e1')?.keywords.$flagged
        ).toBe(true)
      })
    })

    it('leaves the actions to the hovered row beside an open conversation', async () => {
      window.localStorage.setItem(HOVER_SHORTCUTS_STORAGE_KEY, 'true')
      // Conversations on, where this block lists the emails one by one
      window.localStorage.setItem(THREAD_PREFERENCE_STORAGE_KEY, 'true')
      const server = makeServer()
      // "Second" is a reply in the conversation of "First"
      server.emails.forEach(email => {
        if (email.id === 'e2') email.threadId = 'thread-e1'
      })
      renderSplitScreen(server)
      await screen.findByTestId('conversation-subject')
      await screen.findByText('Third')
      await hoverRow('Third')

      await userEvent.keyboard('s')

      await waitFor(() => {
        expect(
          server.emails.find(email => email.id === 'e3')?.keywords.$flagged
        ).toBe(true)
      })
      expect(
        server.emails.find(email => email.id === 'e1')?.keywords.$flagged
      ).toBeUndefined()
    })
  })
})

describe('Shortcuts of an open conversation', () => {
  /** "Second" is a reply in the conversation of "First" */
  function makeConversationServer(): FakeJmapServer {
    const server = makeServer()
    server.emails.forEach(email => {
      if (email.id === 'e2') email.threadId = 'thread-e1'
    })
    return server
  }

  const mailboxesOf = (
    server: FakeJmapServer,
    id: string
  ): Record<string, true> | undefined =>
    server.emails.find(email => email.id === id)?.mailboxIds

  it('archives the whole conversation with e, as its menu, and goes back to the list', async () => {
    const server = makeConversationServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e1')
    await screen.findByTestId('conversation-subject')

    await userEvent.keyboard('e')

    await waitFor(() => {
      expect(mailboxesOf(server, 'e2')).toEqual({ 'mailbox-archive': true })
    })
    expect(mailboxesOf(server, 'e1')).toEqual({ 'mailbox-archive': true })
    expect(mailboxesOf(server, 'e3')).toEqual({ 'mailbox-inbox': true })
    expect(await screen.findByText('Third')).toBeVisible()
    expect(screen.queryByTestId('conversation-view')).toBe(null)
  })

  it('moves only its messages of the folder: the reply sent stays in Sent', async () => {
    const server = makeConversationServer()
    // "Third" joins the conversation too, in the Inbox: # trashes it with
    // "First", not only the message open
    server.updateEmail('e2', { mailboxIds: { 'mailbox-sent': true } })
    server.emails.forEach(email => {
      if (email.id === 'e3') email.threadId = 'thread-e1'
    })
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e1')
    await screen.findByTestId('conversation-subject')

    await userEvent.keyboard('#')

    await waitFor(() => {
      expect(mailboxesOf(server, 'e3')).toEqual({ 'mailbox-trash': true })
    })
    expect(mailboxesOf(server, 'e1')).toEqual({ 'mailbox-trash': true })
    expect(mailboxesOf(server, 'e2')).toEqual({ 'mailbox-sent': true })
  })

  it('takes the star off every message with s when one of them is starred, as from its row', async () => {
    const server = makeConversationServer()
    server.updateEmail('e2', { keywords: { $seen: true, $flagged: true } })
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e1')
    await screen.findByTestId('conversation-subject')

    await userEvent.keyboard('s')

    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'e2')?.keywords).toEqual({
        $seen: true
      })
    })
    expect(server.emails.find(email => email.id === 'e1')?.keywords).toEqual({
      $seen: true
    })
  })

  it('stars every message with s, and marks them unread with u', async () => {
    const server = makeConversationServer()
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e1')
    await screen.findByTestId('conversation-subject')
    const keywordsOf = (id: string): Record<string, true> | undefined =>
      server.emails.find(email => email.id === id)?.keywords

    await userEvent.keyboard('s')

    await waitFor(() => {
      expect(keywordsOf('e2')).toEqual({ $seen: true, $flagged: true })
    })
    expect(keywordsOf('e1')).toEqual({ $seen: true, $flagged: true })

    await userEvent.keyboard('u')

    await waitFor(() => {
      expect(keywordsOf('e2')).toEqual({ $flagged: true })
    })
    expect(keywordsOf('e1')).toEqual({ $flagged: true })
    expect(keywordsOf('e3')).toEqual({ $seen: true })
    // As an email left unread, it closes
    expect(await screen.findByText('Third')).toBeVisible()
  })

  it('archives the email opened with e while its conversation failed to load', async () => {
    const server = makeConversationServer()
    server.methodErrors.set('Thread/get', 'serverFail')
    renderMailScreen(server, '/mailbox/mailbox-inbox/email/e1')
    await screen.findByTestId('email-view-error')

    await userEvent.keyboard('e')

    await waitFor(() => {
      expect(mailboxesOf(server, 'e1')).toEqual({ 'mailbox-archive': true })
    })
    expect(mailboxesOf(server, 'e2')).toEqual({ 'mailbox-inbox': true })
  })
})
