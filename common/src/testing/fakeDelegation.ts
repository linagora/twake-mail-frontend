import {
  FAKE_ACCOUNT_ID,
  teamNamespace,
  type FakeJmapServer
} from './fakeJmapServer'

/** Capability of the James delegation extension */
export const FAKE_DELEGATION_CAPABILITIES = {
  'urn:apache:james:params:jmap:delegation': { sendAsSupported: true }
}

/** Of a server that predates `sendAs`: every delegate sends as the owner */
export const FAKE_DELEGATION_CAPABILITIES_WITHOUT_SEND_AS = {
  'urn:apache:james:params:jmap:delegation': {}
}

/** Capability of the team mailboxes of tmail-backend */
export const FAKE_TEAM_MAILBOXES_CAPABILITIES = {
  'com:linagora:params:jmap:team:mailboxes': {}
}

interface FakeDelegation {
  id: string
  username: string
  sendAs?: boolean
}

function idsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter(item => typeof item === 'string')
    : []
}

/**
 * `Delegate/*` and `DelegatedAccount/*` of James: the delegates of the
 * user, and the accounts delegated to them (`server.delegatedAccounts`,
 * which the session lists). Giving up a delegated account takes it out of
 * the session too. A delegate whose address is in `refused` is not created.
 */
export function installFakeDelegation(
  server: FakeJmapServer,
  {
    delegates = [],
    refused = [],
    onBehalfOf = []
  }: {
    delegates?: string[]
    refused?: string[]
    /** The owners of delegated accounts the user only sends on behalf of */
    onBehalfOf?: string[]
  } = {}
): { delegates: () => string[]; sendAs: () => Record<string, boolean> } {
  let next = 0
  let current: FakeDelegation[] = delegates.map(username => ({
    id: `delegate-${(next += 1)}`,
    username
  }))
  const get = (list: FakeDelegation[]): Record<string, unknown> => ({
    accountId: FAKE_ACCOUNT_ID,
    state: 'delegation-1',
    list,
    notFound: []
  })
  server.handlers.set('Delegate/get', () => get(current))
  server.handlers.set('Delegate/set', args => {
    const create: [string, unknown][] =
      typeof args.create === 'object' && args.create !== null
        ? Object.entries(args.create as Record<string, unknown>)
        : []
    const created: Record<string, unknown> = {}
    const notCreated: Record<string, unknown> = {}
    for (const [creationId, value] of create) {
      const username =
        typeof value === 'object' && value !== null && 'username' in value
          ? String(value.username)
          : ''
      if (refused.includes(username)) {
        notCreated[creationId] = { type: 'invalidArguments' }
        continue
      }
      const id = `delegate-${(next += 1)}`
      const sendAs =
        typeof value === 'object' && value !== null && 'sendAs' in value
          ? value.sendAs !== false
          : true
      current = [...current, { id, username, sendAs }]
      created[creationId] = { id }
    }
    const updated: Record<string, unknown> = {}
    const notUpdated: Record<string, unknown> = {}
    const update: [string, unknown][] =
      typeof args.update === 'object' && args.update !== null
        ? Object.entries(args.update as Record<string, unknown>)
        : []
    for (const [id, patch] of update) {
      if (!current.some(delegation => delegation.id === id)) {
        notUpdated[id] = { type: 'notFound' }
        continue
      }
      const sendAs =
        typeof patch === 'object' && patch !== null && 'sendAs' in patch
          ? patch.sendAs === true
          : null
      current = current.map(delegation =>
        delegation.id === id && sendAs !== null
          ? { ...delegation, sendAs }
          : delegation
      )
      updated[id] = null
    }
    const destroy = idsOf(args.destroy)
    current = current.filter(delegation => !destroy.includes(delegation.id))
    return {
      accountId: FAKE_ACCOUNT_ID,
      newState: 'delegation-2',
      created,
      notCreated,
      updated,
      notUpdated,
      destroyed: destroy
    }
  })
  server.handlers.set('DelegatedAccount/get', () =>
    get(
      server.delegatedAccounts.map(account => ({
        id: `delegated-${account.accountId}`,
        username: account.name,
        ...(onBehalfOf.includes(account.name) ? { sendAs: false } : {})
      }))
    )
  )
  server.handlers.set('DelegatedAccount/set', args => {
    const destroy = idsOf(args.destroy)
    server.delegatedAccounts = server.delegatedAccounts.filter(
      account => !destroy.includes(`delegated-${account.accountId}`)
    )
    return {
      accountId: FAKE_ACCOUNT_ID,
      newState: 'delegation-2',
      destroyed: destroy
    }
  })
  return {
    delegates: () => current.map(delegation => delegation.username),
    sendAs: () =>
      Object.fromEntries(
        current.map(delegation => [
          delegation.username,
          delegation.sendAs !== false
        ])
      )
  }
}

/**
 * `TeamMailbox/revokeAccess` of tmail-backend: the user leaves the team
 * mailboxes of these addresses, whose folders leave `server.mailboxes`; an
 * address in `refused` is not revoked
 */
export function installFakeTeamMailboxRevoke(
  server: FakeJmapServer,
  { refused = [] }: { refused?: string[] } = {}
): void {
  server.handlers.set('TeamMailbox/revokeAccess', args => {
    const revoked = idsOf(args.ids).filter(
      address => !refused.includes(address)
    )
    server.mailboxes = server.mailboxes.filter(
      mailbox =>
        !revoked.some(address => mailbox.namespace === teamNamespace(address))
    )
    const notRevoked = Object.fromEntries(
      idsOf(args.ids)
        .filter(address => refused.includes(address))
        .map(address => [address, { type: 'serverFail' }])
    )
    return { accountId: FAKE_ACCOUNT_ID, revoked, notRevoked }
  })
}
