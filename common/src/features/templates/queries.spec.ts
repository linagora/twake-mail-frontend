import { QueryClient } from '@tanstack/react-query'
import { createClient, type JmapClient } from '@linagora/jmap-client-ts'
import { METHOD_CAPABILITIES } from '@common/jmap/methodCapabilities'

import {
  FAKE_ACCOUNT_ID,
  FAKE_SESSION_URL,
  makeEmail,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'

import { templatesQueryOptions } from './queries'

describe('templatesQueryOptions', () => {
  it('asks no more templates per folder than maxObjectsInGet', async () => {
    const server = makeFakeJmapServer({
      maxObjectsInGet: 10,
      emails: Array.from({ length: 15 }, (_, index) =>
        makeEmail({
          id: `t${index}`,
          mailboxIds: { 'mailbox-templates': true }
        })
      )
    })
    const client = createClient({
      sessionUrl: FAKE_SESSION_URL,
      fetch: server.fetch,
      methodCapabilities: METHOD_CAPABILITIES
    })

    const templates = await new QueryClient().query(
      templatesQueryOptions(client, FAKE_ACCOUNT_ID, ['mailbox-templates'])
    )

    expect(templates).toHaveLength(10)
    expect(server.callsOf('Email/query').map(args => args.limit)).toEqual([10])
  })

  function clientOf(server: FakeJmapServer): JmapClient {
    return createClient({
      sessionUrl: FAKE_SESSION_URL,
      fetch: server.fetch,
      methodCapabilities: METHOD_CAPABILITIES
    })
  }

  it('lists the 16 newest templates of all the folders', async () => {
    const server = makeFakeJmapServer({
      emails: Array.from({ length: 20 }, (_, index) =>
        makeEmail({
          id: `t${index}`,
          mailboxIds: {
            [index % 2 === 0 ? 'own-templates' : 'team-templates']: true
          },
          receivedAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString()
        })
      )
    })

    const templates = await new QueryClient().query(
      templatesQueryOptions(clientOf(server), FAKE_ACCOUNT_ID, [
        'own-templates',
        'team-templates'
      ])
    )

    expect(templates.map(template => template.id)).toEqual(
      Array.from({ length: 16 }, (_, index) => `t${19 - index}`)
    )
  })

  it('asks the server for the templates matching a text', async () => {
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'budget',
          subject: 'Budget',
          mailboxIds: { 'mailbox-templates': true }
        }),
        makeEmail({
          id: 'other',
          subject: 'Other',
          mailboxIds: { 'mailbox-templates': true }
        })
      ]
    })

    const templates = await new QueryClient().query(
      templatesQueryOptions(
        clientOf(server),
        FAKE_ACCOUNT_ID,
        ['mailbox-templates'],
        ' budget '
      )
    )

    expect(templates.map(template => template.id)).toEqual(['budget'])
    expect(server.callsOf('Email/query').map(args => args.filter)).toEqual([
      { inMailbox: 'mailbox-templates', text: 'budget' }
    ])
  })
})
