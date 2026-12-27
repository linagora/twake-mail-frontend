import { JMAP_REQUEST_TIMEOUT_MS } from '@common/jmap/requestDeadline'

import { makeAuthStore } from './authStore'
import {
  makeBasicSessionSharing,
  type BasicSessionSharing,
  type SharedBasicSession
} from './basicSessionSharing'
import { endLocalSession, onSessionEndedElsewhere } from './localSession'
import {
  ANONYMOUS,
  SIGNED_OUT,
  type BasicAuthService,
  type BasicLoginError,
  type BasicLoginResult,
  type SessionEndReason
} from './types'

type FetchFunction = (
  input: string,
  init: RequestInit
) => Promise<Pick<Response, 'ok' | 'status' | 'text'>>

/**
 * Outcome of the credentials check: on success, the body of the JMAP
 * session resource it read (null when it could not be read), for the JMAP
 * client not to fetch it again
 */
export type CredentialsCheck =
  | { ok: true; sessionBody: string | null }
  | { ok: false; error: BasicLoginError }

export interface BasicDependencies {
  fetch: FetchFunction
  /** Hands the session over between tabs; absent, every tab signs in */
  sessionSharing?: BasicSessionSharing | null
  /**
   * Ends the session of this tab when another tab signs out
   * (`onSessionEndedElsewhere`); absent, this tab does not listen
   */
  listenSessionEndedElsewhere?: typeof onSessionEndedElsewhere | null
}

function makeDefaultDependencies(
  sessionSharingTimeoutMs: number | undefined
): BasicDependencies {
  return {
    fetch: (input, init) => fetch(input, init),
    sessionSharing: makeBasicSessionSharing(sessionSharingTimeoutMs),
    listenSessionEndedElsewhere: onSessionEndedElsewhere
  }
}

/**
 * `Basic` authorization header value; the credentials are UTF-8 encoded, as
 * James and most JMAP servers expect (RFC 7617 `charset="UTF-8"`).
 */
export function makeBasicAuthorizationHeader(
  username: string,
  password: string
): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join('')
  return `Basic ${btoa(binary)}`
}

async function readBody(
  response: Pick<Response, 'text'>
): Promise<string | null> {
  try {
    return await response.text()
  } catch {
    return null
  }
}

/**
 * Checks credentials by fetching the JMAP session resource with them, and
 * keeps the session it answers. A server that never answers counts as a
 * network error after the deadline.
 */
export async function validateBasicCredentials(
  sessionUrl: string,
  authorizationHeader: string,
  fetchFunction: FetchFunction
): Promise<CredentialsCheck> {
  let response: Pick<Response, 'ok' | 'status' | 'text'>
  try {
    response = await fetchFunction(sessionUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: authorizationHeader
      },
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(JMAP_REQUEST_TIMEOUT_MS)
    })
  } catch {
    return { ok: false, error: 'network-error' }
  }

  if (response.ok) return { ok: true, sessionBody: await readBody(response) }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, error: 'invalid-credentials' }
  }
  return { ok: false, error: 'unexpected-response' }
}

/**
 * HTTP Basic authentication, for parity with tmail-flutter and for local
 * development and end-to-end tests. The credentials are held in memory
 * only, never in web storage: a new tab, or a reload, gets them from
 * another signed-in tab of the application (`basicSessionSharing.ts`) and
 * asks for them again when there is none.
 */
export function createBasicAuthService(
  config: {
    jmapSessionUrl: string
    /** How long a new tab waits for another tab's session, default 400 ms */
    sessionSharingTimeoutMs?: number
  },
  dependencies: BasicDependencies = makeDefaultDependencies(
    config.sessionSharingTimeoutMs
  )
): BasicAuthService {
  const store = makeAuthStore()
  const sessionSharing = dependencies.sessionSharing ?? null
  let authorizationHeader: string | null = null
  /** The session read by the last credentials check of this tab */
  let validatedSession: string | null = null

  function signIn(
    email: string,
    header: string,
    sessionBody: string | null
  ): void {
    authorizationHeader = header
    validatedSession = sessionBody
    store.setState({
      status: 'authenticated',
      user: { email, name: null, workplaceFqdn: null }
    })
  }

  function getSharedSession(): SharedBasicSession | null {
    const state = store.getState()
    return state.status === 'authenticated' &&
      state.user.email !== null &&
      authorizationHeader !== null
      ? { email: state.user.email, authorizationHeader }
      : null
  }

  /**
   * Takes the session of another tab, unless the user signed in meanwhile
   */
  async function restoreFromOtherTab(
    sharing: BasicSessionSharing
  ): Promise<void> {
    store.setState({ status: 'restoring' })
    const session = await sharing.request()
    if (store.getState().status !== 'restoring') return

    if (session === null) store.setState(ANONYMOUS)
    else signIn(session.email, session.authorizationHeader, null)
  }

  async function login(
    username: string,
    password: string
  ): Promise<BasicLoginResult> {
    const header = makeBasicAuthorizationHeader(username.trim(), password)
    const result = await validateBasicCredentials(
      config.jmapSessionUrl,
      header,
      dependencies.fetch
    )
    if (!result.ok) return result
    signIn(username.trim(), header, result.sessionBody)
    return { ok: true }
  }

  function clearLocalSession(reason: SessionEndReason = 'lost'): void {
    authorizationHeader = null
    validatedSession = null
    store.setState(reason === 'signed-out' ? SIGNED_OUT : ANONYMOUS)
  }

  // Lives as long as the page: the service is created once per page. It
  // listens before asking the other tabs for their session, so that a
  // sign-out broadcast while this tab loads moves it to `signed-out` and
  // the session offered late is dropped (#1450)
  dependencies.listenSessionEndedElsewhere?.({
    getState: store.getState,
    clearLocalSession
  })

  if (sessionSharing !== null) {
    sessionSharing.share(getSharedSession)
    restoreFromOtherTab(sessionSharing).catch((error: unknown) => {
      console.error('[auth] Cannot get the session of another tab', error)
      store.setState(ANONYMOUS)
    })
  }

  const service: BasicAuthService = {
    mode: 'basic',
    getState: store.getState,
    subscribe: store.subscribe,
    getAuthorizationHeader: () => Promise.resolve(authorizationHeader),
    getValidatedSession: () => validatedSession,
    // The server refuses the credentials: nothing to renew them with, the
    // user signs in again
    onUnauthorized: () => {
      clearLocalSession()
      return Promise.resolve(false)
    },
    clearLocalSession,
    logout: () => {
      endLocalSession(service)
      return Promise.resolve()
    },
    login
  }

  return service
}
