import { QueryClient } from '@tanstack/react-query'
import { createClient, type JmapClient } from '@linagora/jmap-client-ts'

import {
  mailboxKeys,
  type MailboxListData
} from '@common/features/mailbox/queries'
import { METHOD_CAPABILITIES } from '@common/jmap/methodCapabilities'
import {
  FAKE_ACCOUNT_ID,
  FAKE_SESSION_URL,
  makeFakeJmapServer,
  makeMailbox,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'

import { syncMailboxes } from './syncMailboxes'

function makeClient(
  server: FakeJmapServer,
  fetch: typeof server.fetch = server.fetch
): JmapClient {
  return createClient({
    sessionUrl: FAKE_SESSION_URL,
    fetch,
    methodCapabilities: METHOD_CAPABILITIES
  })
}

function makeServer(): FakeJmapServer {
  return makeFakeJmapServer({
    mailboxes: [
      makeMailbox({ id: 'inbox', name: 'Inbox', role: 'inbox' }),
      makeMailbox({ id: 'work', name: 'Work' })
    ]
  })
}

function fullListCalls(server: FakeJmapServer): number {
  return server.callsOf('Mailbox/get').filter(args => args.ids === null).length
}

function names(data: MailboxListData): string[] {
  return data.list.map(mailbox => mailbox.name).sort()
}

describe('syncMailboxes', () => {
  it('fetches every folder when none is cached', async () => {
    const server = makeServer()
    const queryClient = new QueryClient()

    const data = await syncMailboxes(
      makeClient(server),
      queryClient,
      FAKE_ACCOUNT_ID
    )

    expect(names(data)).toEqual(['Inbox', 'Work'])
    expect(fullListCalls(server)).toBe(1)
    expect(server.callsOf('Mailbox/changes')).toHaveLength(0)
  })

  it('patches the cached folders with the changes since their state', async () => {
    const server = makeServer()
    const client = makeClient(server)
    const queryClient = new QueryClient()
    await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)

    const response = await client.call('Mailbox/set', {
      accountId: FAKE_ACCOUNT_ID,
      create: { folder: { name: 'Perf', parentId: null } },
      destroy: ['work']
    })
    const createdId = response.created?.folder?.id
    const data = await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)

    expect(names(data)).toEqual(['Inbox', 'Perf'])
    expect(data.list.some(mailbox => mailbox.id === createdId)).toBe(true)
    expect(data.state).toBe(server.states().Mailbox)
    expect(fullListCalls(server)).toBe(1)
    expect(server.callsOf('Mailbox/changes')).toHaveLength(1)
    expect(
      queryClient.getQueryData<MailboxListData>(
        mailboxKeys.list(FAKE_ACCOUNT_ID)
      )
    ).toEqual(data)
  })

  it('fetches every folder again for the counters of one that is not cached', async () => {
    const server = makeServer()
    const client = makeClient(server)
    const queryClient = new QueryClient()
    await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)
    queryClient.setQueryData<MailboxListData>(
      mailboxKeys.list(FAKE_ACCOUNT_ID),
      data =>
        data && { ...data, list: data.list.filter(({ id }) => id !== 'work') }
    )
    server.updateMailbox('work', { unreadEmails: 4 })

    const data = await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)

    expect(names(data)).toEqual(['Inbox', 'Work'])
    expect(fullListCalls(server)).toBe(2)
  })

  describe('when another synchronization is faster', () => {
    /** A synchronization the server answered, its answer still on its way */
    async function startSlowSync(
      server: FakeJmapServer,
      queryClient: QueryClient
    ): Promise<() => Promise<MailboxListData>> {
      let release = (): void => undefined
      const held = new Promise<void>(resolve => {
        release = resolve
      })
      let markAnswered = (): void => undefined
      const answered = new Promise<void>(resolve => {
        markAnswered = resolve
      })
      const client = makeClient(server, async (input, init) => {
        const response = await server.fetch(input, init)
        const body = init?.body
        if (typeof body === 'string' && body.includes('"Mailbox/changes"')) {
          markAnswered()
          await held
        }
        return response
      })
      const slow = syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)
      await answered
      return () => {
        release()
        return slow
      }
    }

    it('does not bring back the former parent of a folder', async () => {
      const server = makeServer()
      const client = makeClient(server)
      const queryClient = new QueryClient()
      await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)

      server.updateMailbox('work', { parentId: 'inbox' })
      const finishSlowSync = await startSlowSync(server, queryClient)
      server.updateMailbox('work', { parentId: null })
      await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)
      const data = await finishSlowSync()

      expect(data.list.find(({ id }) => id === 'work')?.parentId).toBeNull()
      expect(data.state).toBe(server.states().Mailbox)
      expect(fullListCalls(server)).toBe(2)
    })

    it('fetches nothing more when it applied the same changes', async () => {
      const server = makeServer()
      const client = makeClient(server)
      const queryClient = new QueryClient()
      await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)

      server.updateMailbox('work', { parentId: 'inbox' })
      const finishSlowSync = await startSlowSync(server, queryClient)
      const fast = await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)

      expect(await finishSlowSync()).toEqual(fast)
      expect(fullListCalls(server)).toBe(1)
    })
  })

  it('fetches every folder again when the server cannot tell the changes', async () => {
    const server = makeServer()
    const client = makeClient(server)
    const queryClient = new QueryClient()
    await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)
    server.methodErrors.set('Mailbox/changes', 'cannotCalculateChanges')
    server.updateMailbox('work', { name: 'Job' })

    const data = await syncMailboxes(client, queryClient, FAKE_ACCOUNT_ID)

    expect(names(data)).toEqual(['Inbox', 'Job'])
    expect(fullListCalls(server)).toBe(2)
  })
})
