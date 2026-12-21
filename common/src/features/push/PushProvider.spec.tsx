import { QueryClient } from '@tanstack/react-query'
import { VirtuosoMockContext } from '@linagora/twake-mui'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { WebSocketLike } from '@linagora/jmap-client-ts'
import { useState, type ReactElement } from 'react'

import { AppConfigProvider } from '@common/config/AppConfigProvider'
import { resolveConfig } from '@common/config/config'
import { MailboxSwitcherButton } from '@common/features/delegation/MailboxSwitcherButton'
import { MailboxTree } from '@common/features/mailbox/MailboxTree'
import { quotaKeys } from '@common/features/quota/quota'
import { EmailList } from '@common/features/thread/EmailList'
import {
  FAKE_ACCOUNT_ID,
  FAKE_USERNAME,
  FAKE_WEBSOCKET_URL,
  makeEmail,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'
import { writeMailboxView } from '@common/jmap/mailboxView'

import { PushProvider, STATES_POLL_INTERVAL_MS } from './PushProvider'

class FakeWebSocket implements WebSocketLike {
  static instances: FakeWebSocket[] = []

  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  readonly sent: string[] = []
  isClosed = false

  constructor(
    readonly url: string,
    readonly protocols?: string | string[]
  ) {
    FakeWebSocket.instances.push(this)
  }

  send(data: string): void {
    this.sent.push(data)
  }

  close(): void {
    this.isClosed = true
  }

  open(): void {
    this.onopen?.(new Event('open'))
  }

  /** The connection drops */
  drop(): void {
    this.onclose?.(new CloseEvent('close', { code: 1006 }))
  }

  receive(message: unknown): void {
    this.onmessage?.(
      new MessageEvent('message', { data: JSON.stringify(message) })
    )
  }
}

function stateChange(
  accountId: string,
  types: Record<string, string>
): unknown {
  return { '@type': 'StateChange', changed: { [accountId]: types } }
}

function inboxUnreadCount(): string | null {
  const inbox = screen
    .getAllByTestId('mailbox-item')
    .find(item => item.getAttribute('data-mailbox-role') === 'inbox')
  if (!inbox) throw new Error('No inbox in the tree')
  return (
    within(inbox).queryByTestId('mailbox-unread-count')?.textContent ?? null
  )
}

function lastSocket(): FakeWebSocket {
  const socket = FakeWebSocket.instances[FakeWebSocket.instances.length - 1]
  if (!socket) throw new Error('No WebSocket opened')
  return socket
}

/** The inbox list, behind a button that hides and shows it again */
function TogglableList(): ReactElement {
  const [isShown, setIsShown] = useState(true)
  const handleToggle = (): void => {
    setIsShown(shown => !shown)
  }
  return (
    <>
      <button type="button" onClick={handleToggle}>
        Toggle the list
      </button>
      {isShown ? (
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 100_000, itemHeight: 56 }}
        >
          <EmailList mailboxId="mailbox-inbox" />
        </VirtuosoMockContext.Provider>
      ) : null}
    </>
  )
}

/** Shows the list again after `delay` ms: refetched only when stale */
async function showListAgainAfter(delay: number): Promise<void> {
  const toggle = screen.getByRole('button', { name: 'Toggle the list' })
  await userEvent.click(toggle)
  const now = Date.now()
  jest.spyOn(Date, 'now').mockReturnValue(now + delay)
  await userEvent.click(toggle)
  await screen.findByTestId('email-list-item')
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50))
  })
}

/** The mailbox tree and the inbox list, under the push provider */
async function renderWithPush(server: FakeJmapServer): Promise<{
  socket: FakeWebSocket
  result: ReturnType<typeof renderWithProviders>
}> {
  const result = renderWithProviders(
    <PushProvider WebSocket={FakeWebSocket}>
      <MailboxTree />
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 100_000, itemHeight: 56 }}
      >
        <EmailList mailboxId="mailbox-inbox" />
      </VirtuosoMockContext.Provider>
    </PushProvider>,
    {
      route: '/mailbox/mailbox-inbox',
      path: '/mailbox/:mailboxId',
      withJmapSession: true,
      jmapServer: server
    }
  )
  await screen.findAllByTestId('mailbox-item')
  await screen.findByTestId('email-list-item')
  await waitFor(() => {
    expect(FakeWebSocket.instances).toHaveLength(1)
  })
  const socket = lastSocket()
  const getsBefore = countCalls(server, 'Email/get')
  act(() => {
    socket.open()
  })
  // The current states, read once the channel opened, are up to date
  await waitFor(() => {
    expect(countCalls(server, 'Email/get')).toBe(getsBefore + 1)
  })
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
  return { socket, result }
}

function countCalls(server: FakeJmapServer, method: string): number {
  return server.calledMethods().filter(name => name === method).length
}

function makeServer(): FakeJmapServer {
  return makeFakeJmapServer({
    webSocket: true,
    emails: [makeEmail({ id: 'e1', subject: 'Already there' })]
  })
}

describe('PushProvider', () => {
  beforeEach(() => {
    FakeWebSocket.instances = []
  })

  it('subscribes to the Email and Mailbox changes', async () => {
    const { socket } = await renderWithPush(makeServer())

    expect(socket.url).toBe(FAKE_WEBSOCKET_URL)
    expect(socket.protocols).toBe('jmap')
    expect(JSON.parse(socket.sent[0] ?? '{}')).toEqual({
      '@type': 'WebSocketPushEnable',
      dataTypes: ['Email', 'Mailbox']
    })
  })

  it.each([
    [undefined, '#properties'],
    ['false', 'properties']
  ])(
    'reads the updated folders with JMAP_UPDATED_PROPERTIES_ENABLED %j by %s',
    async (value, argument) => {
      const config = resolveConfig(
        {
          SERVER_URL: 'https://jmap.example.com',
          AUTH_MODE: 'basic',
          JMAP_UPDATED_PROPERTIES_ENABLED: value
        },
        'https://mail.example.com'
      )
      if (!config.ok) throw new Error('Invalid configuration')
      const server = makeServer()
      renderWithProviders(
        <AppConfigProvider config={config.value}>
          <PushProvider WebSocket={FakeWebSocket}>
            <MailboxTree />
          </PushProvider>
        </AppConfigProvider>,
        { withJmapSession: true, jmapServer: server }
      )
      await screen.findAllByTestId('mailbox-item')
      await waitFor(() => {
        expect(FakeWebSocket.instances).toHaveLength(1)
      })
      const socket = lastSocket()
      act(() => {
        socket.open()
      })

      server.updateMailbox('mailbox-inbox', { unreadEmails: 9 })
      act(() => {
        socket.receive(stateChange(FAKE_ACCOUNT_ID, server.states()))
      })
      await waitFor(() => {
        expect(inboxUnreadCount()).toBe('9')
      })

      const updated = server.requests
        .flatMap(request => request.methodCalls)
        .findLast(([name, args]) => name === 'Mailbox/get' && '#ids' in args)
      expect(Object.keys(updated?.[1] ?? {})).toContain(argument)
    }
  )

  it('only reads the current states when the channel first opens', async () => {
    const server = makeServer()
    await renderWithPush(server)

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })

    // The list and the tree loaded once, then one request of the states
    expect(countCalls(server, 'Mailbox/get')).toBe(2)
    expect(countCalls(server, 'Email/query')).toBe(1)
    expect(countCalls(server, 'Email/changes')).toBe(0)
  })

  it('catches up an email delivered before the channel first opened', async () => {
    const server = makeServer()
    renderWithProviders(
      <PushProvider WebSocket={FakeWebSocket}>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 100_000, itemHeight: 56 }}
        >
          <EmailList mailboxId="mailbox-inbox" />
        </VirtuosoMockContext.Provider>
      </PushProvider>,
      {
        route: '/mailbox/mailbox-inbox',
        path: '/mailbox/:mailboxId',
        withJmapSession: true,
        jmapServer: server
      }
    )
    await screen.findByText('Already there')

    // Delivered after the list loaded, before the channel opened: no push
    server.addEmail(
      makeEmail({
        id: 'early',
        subject: 'Before the socket',
        receivedAt: '2026-10-05T08:00:00Z'
      })
    )
    act(() => {
      lastSocket().open()
    })

    expect(await screen.findByText('Before the socket')).toBeVisible()
    expect(countCalls(server, 'Email/query')).toBe(1)
  })

  it('catches up what arrived offline when the browser is back, without a refetch', async () => {
    const server = makeServer()
    const { socket } = await renderWithPush(server)
    const queriesBefore = countCalls(server, 'Email/query')
    const requestsBefore = server.requests.length

    // Offline for longer than the data stays fresh
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    server.addEmail(
      makeEmail({
        id: 'offline-mail',
        subject: 'Delivered offline',
        receivedAt: '2026-10-05T08:00:00Z'
      })
    )
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * 60_000)
    // The channel dropped with the network, and is not back yet
    act(() => {
      socket.drop()
      window.dispatchEvent(new Event('online'))
    })

    expect(await screen.findByText('Delivered offline')).toBeVisible()
    expect(countCalls(server, 'Email/changes')).toBeGreaterThan(0)
    expect(countCalls(server, 'Email/query')).toBe(queriesBefore)
    // The mailboxes changed are read by id: none of the whole list again
    const wholeListReads = server.requests
      .slice(requestsBefore)
      .flatMap(request => request.methodCalls)
      .filter(
        ([name, args]) =>
          name === 'Mailbox/get' && (args as { ids?: unknown }).ids === null
      )
    expect(wholeListReads).toHaveLength(0)
  })

  it('updates the counters from the mailbox changes', async () => {
    const server = makeServer()
    const { socket } = await renderWithPush(server)
    expect(inboxUnreadCount()).toBe('2')

    server.updateMailbox('mailbox-inbox', { unreadEmails: 7 })
    act(() => {
      socket.receive(stateChange(FAKE_ACCOUNT_ID, server.states()))
    })

    await waitFor(() => {
      expect(inboxUnreadCount()).toBe('7')
    })
    expect(countCalls(server, 'Mailbox/changes')).toBe(1)
  })

  it('shows a pushed email without reloading the list', async () => {
    const server = makeServer()
    const { socket } = await renderWithPush(server)

    server.addEmail(
      makeEmail({
        id: 'pushed',
        subject: 'Pushed news',
        receivedAt: '2026-10-05T08:00:00Z'
      })
    )
    act(() => {
      socket.receive(stateChange(FAKE_ACCOUNT_ID, server.states()))
    })

    expect(await screen.findByText('Pushed news')).toBeVisible()
    expect(countCalls(server, 'Email/query')).toBe(1)
    expect(countCalls(server, 'Email/changes')).toBe(1)
  })

  it('catches up the changes made while the channel was down', async () => {
    const server = makeServer()
    const { socket } = await renderWithPush(server)

    act(() => {
      socket.drop()
    })
    server.addEmail(
      makeEmail({
        id: 'missed',
        subject: 'Sent while offline',
        receivedAt: '2026-10-05T08:00:00Z'
      })
    )
    await waitFor(
      () => {
        expect(FakeWebSocket.instances).toHaveLength(2)
      },
      { timeout: 3000 }
    )
    act(() => {
      lastSocket().open()
    })

    expect(await screen.findByText('Sent while offline')).toBeVisible()
    expect(countCalls(server, 'Email/query')).toBe(1)
  })

  it('ignores the changes of other accounts', async () => {
    const server = makeServer()
    const { socket } = await renderWithPush(server)

    server.updateMailbox('mailbox-inbox', { unreadEmails: 7 })
    act(() => {
      socket.receive(stateChange('another-account', server.states()))
    })
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })

    expect(countCalls(server, 'Mailbox/changes')).toBe(0)
    expect(inboxUnreadCount()).toBe('2')
  })

  describe('a list shown again a minute later', () => {
    afterEach(() => {
      jest.restoreAllMocks()
    })

    async function renderTogglableList(server: FakeJmapServer): Promise<void> {
      renderWithProviders(
        <PushProvider WebSocket={FakeWebSocket}>
          <TogglableList />
        </PushProvider>,
        {
          route: '/mailbox/mailbox-inbox',
          path: '/mailbox/:mailboxId',
          withJmapSession: true,
          jmapServer: server
        }
      )
      await screen.findByTestId('email-list-item')
      await waitFor(() => {
        expect(FakeWebSocket.instances).toHaveLength(1)
      })
    }

    it('is not reloaded while the channel is open', async () => {
      const server = makeServer()
      await renderTogglableList(server)
      act(() => {
        lastSocket().open()
      })

      await showListAgainAfter(60_000)

      expect(countCalls(server, 'Email/query')).toBe(1)
    })

    it('is reloaded once the channel dropped', async () => {
      const server = makeServer()
      await renderTogglableList(server)
      act(() => {
        lastSocket().open()
      })
      act(() => {
        lastSocket().drop()
      })

      await showListAgainAfter(60_000)

      await waitFor(() => {
        expect(countCalls(server, 'Email/query')).toBe(2)
      })
    })
  })

  it('closes the channel when the session screens go away', async () => {
    const { socket, result } = await renderWithPush(makeServer())

    result.unmount()

    expect(socket.isClosed).toBe(true)
  })

  it('shows a delegation granted meanwhile when the page comes back', async () => {
    const server = makeServer()
    renderWithProviders(
      <PushProvider WebSocket={FakeWebSocket}>
        <MailboxSwitcherButton />
      </PushProvider>,
      { withJmapSession: true, jmapServer: server }
    )
    await waitFor(() => {
      expect(server.calledMethods()).toContain('Mailbox/get')
    })
    expect(screen.queryByTestId('mailbox-switcher-button')).toBe(null)

    server.delegatedAccounts.push({
      accountId: 'account-boss',
      name: 'boss@example.com'
    })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Switch mailbox, viewing my email'
      })
    )
    expect(
      within(screen.getByRole('menu')).getByRole('menuitemradio', {
        name: /boss@example\.com/
      })
    ).toBeVisible()
  })

  it('reads no state while the channel is open', async () => {
    jest.useFakeTimers({ advanceTimers: true })
    try {
      const server = makeServer()
      const { socket } = await renderWithPush(server)
      // The server answers the pings: the channel stays open
      const send = socket.send.bind(socket)
      socket.send = (data: string): void => {
        send(data)
        const message = JSON.parse(data) as { id?: string }
        if (message.id?.startsWith('ping-') === true) {
          socket.receive({
            '@type': 'Response',
            requestId: message.id,
            methodResponses: [['Core/echo', {}, 'ping']],
            sessionState: 'session-state'
          })
        }
      }
      const getsBefore = countCalls(server, 'Email/get')

      await act(async () => {
        await jest.advanceTimersByTimeAsync(3 * STATES_POLL_INTERVAL_MS)
      })
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0)
      })

      expect(countCalls(server, 'Email/get')).toBe(getsBefore)
    } finally {
      jest.useRealTimers()
    }
  })

  describe('on a server without push', () => {
    async function renderWithoutPush(): Promise<{
      server: FakeJmapServer
      result: ReturnType<typeof renderWithProviders>
    }> {
      const server = makeFakeJmapServer({
        emails: [makeEmail({ id: 'e1', subject: 'Already there' })]
      })
      const result = renderWithProviders(
        <PushProvider WebSocket={FakeWebSocket}>
          <VirtuosoMockContext.Provider
            value={{ viewportHeight: 100_000, itemHeight: 56 }}
          >
            <EmailList mailboxId="mailbox-inbox" />
          </VirtuosoMockContext.Provider>
        </PushProvider>,
        {
          route: '/mailbox/mailbox-inbox',
          path: '/mailbox/:mailboxId',
          withJmapSession: true,
          jmapServer: server
        }
      )
      await screen.findByTestId('email-list-item')
      return { server, result }
    }

    it('shows a new email when the page comes back to the front', async () => {
      const { server } = await renderWithoutPush()

      server.addEmail(makeEmail({ id: 'e2', subject: 'Just arrived' }))
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'))
      })

      expect(await screen.findByText('Just arrived')).toBeVisible()
      expect(FakeWebSocket.instances).toHaveLength(0)
    })

    it('shows a new email every few minutes, and the storage used again', async () => {
      const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries')
      jest.useFakeTimers({ advanceTimers: true })
      try {
        const { server } = await renderWithoutPush()
        const statesRead = countCalls(server, 'Mailbox/get')
        await act(async () => {
          await jest.advanceTimersByTimeAsync(STATES_POLL_INTERVAL_MS)
        })
        await waitFor(() => {
          expect(countCalls(server, 'Mailbox/get')).toBe(statesRead + 1)
        })
        await act(async () => {
          await jest.advanceTimersByTimeAsync(0)
        })
        const quota = { queryKey: quotaKeys.all(FAKE_ACCOUNT_ID) }
        expect(invalidate).not.toHaveBeenCalledWith(quota)

        server.addEmail(makeEmail({ id: 'e2', subject: 'Just arrived' }))
        act(() => {
          jest.advanceTimersByTime(STATES_POLL_INTERVAL_MS)
        })

        expect(await screen.findByText('Just arrived')).toBeVisible()
        expect(invalidate).toHaveBeenCalledWith(quota)
      } finally {
        jest.useRealTimers()
        invalidate.mockRestore()
      }
    })

    it('reads nothing once unmounted', async () => {
      jest.useFakeTimers({ advanceTimers: true })
      const setInterval = jest.spyOn(window, 'setInterval')
      const clearInterval = jest.spyOn(window, 'clearInterval')
      try {
        const { server, result } = await renderWithoutPush()
        result.unmount()
        // Other timers outlive the provider (request deadlines, the cache):
        // its own are the intervals, every one cleared
        const started = setInterval.mock.results.map(
          ({ value }): unknown => value
        )
        expect(started.length).toBeGreaterThan(0)
        expect(clearInterval.mock.calls.map(([id]) => id)).toEqual(
          expect.arrayContaining(started)
        )
        const requests = server.requests.length

        act(() => {
          jest.advanceTimersByTime(3 * STATES_POLL_INTERVAL_MS)
          document.dispatchEvent(new Event('visibilitychange'))
        })
        await act(async () => {
          await jest.advanceTimersByTimeAsync(0)
        })

        expect(server.requests.length).toBe(requests)
      } finally {
        setInterval.mockRestore()
        clearInterval.mockRestore()
        jest.useRealTimers()
      }
    })
  })

  describe('in a mailbox delegated to the user', () => {
    afterEach(() => {
      window.sessionStorage.clear()
    })

    it('opens no channel, and catches up when the page comes back', async () => {
      writeMailboxView(FAKE_USERNAME, {
        kind: 'delegated',
        accountId: 'account-boss'
      })
      const server = makeFakeJmapServer({
        webSocket: true,
        delegatedAccounts: [
          { accountId: 'account-boss', name: 'boss@example.com' }
        ],
        emails: [makeEmail({ id: 'e1', subject: 'Already there' })]
      })
      renderWithProviders(
        <PushProvider WebSocket={FakeWebSocket}>
          <VirtuosoMockContext.Provider
            value={{ viewportHeight: 100_000, itemHeight: 56 }}
          >
            <EmailList mailboxId="mailbox-inbox" />
          </VirtuosoMockContext.Provider>
        </PushProvider>,
        {
          route: '/mailbox/mailbox-inbox',
          path: '/mailbox/:mailboxId',
          withJmapSession: true,
          jmapServer: server
        }
      )
      await screen.findByTestId('email-list-item')
      expect(FakeWebSocket.instances).toHaveLength(0)
      // The delegated account is the one read
      expect(server.callsOf('Email/query')[0]).toMatchObject({
        accountId: 'account-boss'
      })

      server.addEmail(makeEmail({ id: 'e2', subject: 'Just arrived' }))
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'))
      })

      expect(await screen.findByText('Just arrived')).toBeVisible()
      expect(FakeWebSocket.instances).toHaveLength(0)
    })
  })
})
