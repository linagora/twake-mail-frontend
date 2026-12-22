import {
  CAPABILITIES,
  type GetArgs,
  type GetResponse,
  type SetArgs,
  type SetError,
  type SetResponse
} from '@linagora/jmap-client-ts'
import {
  LINAGORA_CAPABILITIES,
  LINAGORA_METHOD_CAPABILITIES
} from '@linagora/jmap-client-ts/linagora'

/** James delegation extension: `Delegate/*` and `DelegatedAccount/*` */
export const DELEGATION_CAPABILITY = LINAGORA_CAPABILITIES.jamesDelegation

type DelegationCapability = typeof DELEGATION_CAPABILITY

/**
 * Whether the server lets the owner of a mailbox choose if a delegate sends
 * as them or on their behalf (`sendAs`); not before tmail-backend has it:
 * every delegate then sends as the owner, as before
 */
export function isSendAsSupported(session: {
  capabilities: Record<string, unknown>
}): boolean {
  const delegation = session.capabilities[DELEGATION_CAPABILITY]
  return (
    typeof delegation === 'object' &&
    delegation !== null &&
    'sendAsSupported' in delegation &&
    delegation.sendAsSupported === true
  )
}

/** tmail-backend team mailboxes: `TeamMailbox/revokeAccess` */
export const TEAM_MAILBOXES_CAPABILITY = LINAGORA_CAPABILITIES.teamMailboxes

const MAIL_CAPABILITY = CAPABILITIES.mail

/**
 * A delegation of the James extension: `username` is the address of the
 * delegate (`Delegate`) or of the owner of the account delegated to the
 * user (`DelegatedAccount`)
 */
export interface Delegation {
  id: string
  username: string
  /**
   * Whether the delegate may send as the owner of the account; else they
   * send on their behalf, named in `Sender` (RFC 5322 §3.6.2). Missing from
   * the servers that predate it: true then.
   */
  sendAs?: boolean
}

// Not in jmap-client-ts yet
declare module '@linagora/jmap-client-ts' {
  interface JmapMethods {
    'Delegate/get': {
      capability: DelegationCapability
      args: GetArgs<Delegation>
      response: GetResponse<Delegation>
    }
    'Delegate/set': {
      capability: DelegationCapability
      args: SetArgs<Delegation, Pick<Delegation, 'username' | 'sendAs'>>
      response: SetResponse<Delegation>
    }
    'DelegatedAccount/get': {
      capability: DelegationCapability
      args: GetArgs<Delegation>
      response: GetResponse<Delegation>
    }
    'DelegatedAccount/set': {
      capability: DelegationCapability
      args: SetArgs<Delegation, never>
      response: SetResponse<Delegation>
    }
    /** The user leaves these team mailboxes, given by their address */
    'TeamMailbox/revokeAccess': {
      capability: typeof TEAM_MAILBOXES_CAPABILITY | typeof MAIL_CAPABILITY
      args: { accountId: string; ids: string[] }
      response: {
        accountId: string
        revoked?: string[] | null
        notRevoked?: Record<string, SetError> | null
      }
    }
  }
}

/** The capabilities of the extension methods, as `createClient` takes them */
export const METHOD_CAPABILITIES = {
  ...LINAGORA_METHOD_CAPABILITIES,
  'Delegate/get': DELEGATION_CAPABILITY,
  'Delegate/set': DELEGATION_CAPABILITY,
  'DelegatedAccount/get': DELEGATION_CAPABILITY,
  'DelegatedAccount/set': DELEGATION_CAPABILITY,
  // tmail-backend wants the mail capability too
  'TeamMailbox/revokeAccess': [TEAM_MAILBOXES_CAPABILITY, MAIL_CAPABILITY]
} as const
