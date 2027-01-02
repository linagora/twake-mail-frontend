import { useQuery } from '@tanstack/react-query'
import { createSdk, SdkAuthError, type Sdk } from '@linagora/twake-sdk'
import { Intents, type IntentServiceAPI } from 'cozy-interapp'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useAppConfig } from '@common/config/AppConfigProvider'
import {
  useAuthService,
  useAuthState
} from '@common/features/auth/AuthProvider'
import type { OidcAuthService } from '@common/features/auth/types'
import { resolvePlatformUrl } from '@common/features/platform/platformUrl'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { sessionQueryOptions } from '@common/jmap/queries'

import { CozyStackError, makeIntentsFetch } from './intentsFetch'

/**
 * Why the page cannot serve the intent, before the service exists (nothing
 * can be told to the client then: the page says it):
 * - `unavailable`: not in a frame, no OIDC session, no cozy-stack address,
 *   or the stack refused the token
 * - `forbidden`: the stack does not let this app read the intent (its
 *   manifest or the token exchange are not set up)
 * - `failed`: the stack or the client did not answer
 */
export type IntentServiceError = 'unavailable' | 'forbidden' | 'failed'

/**
 * How long the client has to answer the `ready` message: an origin that is
 * not the one the stack knows for it never gets it
 */
export const CLIENT_ANSWER_TIMEOUT_MS = 30_000

export type IntentServiceState =
  | { status: 'loading' }
  | {
      status: 'ready'
      service: IntentServiceAPI
      /**
       * The client of the Workplace of the user, signed in: the Drive picker
       * of the composer uses it, with no second token exchange
       */
      workplaceSdk: Sdk
    }
  | { status: 'failed'; error: IntentServiceError }

/**
 * Signs the client of the stack in with the ID token, once more after a
 * refresh: `token` when the stack refused it, `network` when it did not
 * answer
 */
async function signInStack(
  service: OidcAuthService,
  sdk: Sdk
): Promise<'ok' | 'token' | 'network'> {
  const signIn = async (
    idToken: string | null
  ): Promise<'ok' | 'token' | 'network'> => {
    if (idToken === null) return 'token'
    try {
      await sdk.login(idToken)
      return 'ok'
    } catch (error: unknown) {
      return error instanceof SdkAuthError ? 'token' : 'network'
    }
  }
  const first = await signIn(service.getIdToken())
  if (first !== 'token') return first
  // An ID token past its lifetime: renewed once
  if (!(await service.refresh())) return first
  return signIn(service.getIdToken())
}

/** The value, or null once the delay is over */
async function withTimeout<T>(
  promise: Promise<T>,
  delayMs: number
): Promise<T | null> {
  let timer = 0
  const timeout = new Promise<null>(resolve => {
    timer = window.setTimeout(() => {
      resolve(null)
    }, delayMs)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * The address of the user, for their Workplace: the one of the ID token,
 * without waiting for the JMAP session; the username of the session when
 * the SSO gives no address
 */
function useUsername(): string | null {
  const client = useJmapClient()
  const authState = useAuthState()
  const email =
    authState.status === 'authenticated' ? authState.user.email : null
  // The query of `JmapSessionProvider`: one request for both
  const session = useQuery({
    ...sessionQueryOptions(client),
    enabled: authState.status === 'authenticated' && email === null
  })
  return email ?? session.data?.session.username ?? null
}

/**
 * The cozy-interapp service of the intent the page is for: signs the client
 * of the cozy-stack of the user in with the ID token, reads the intent, then
 * waits for the data of the client (the app that framed the page). Started
 * once: a second handshake would answer the client twice. It does not wait
 * for the JMAP session, which loads meanwhile.
 */
export function useIntentService(intentId: string): IntentServiceState {
  const config = useAppConfig()
  const service = useAuthService()
  const authState = useAuthState()
  const username = useUsername()
  const [state, setState] = useState<IntentServiceState>({
    status: 'loading'
  })
  const startedRef = useRef(false)
  const workplaceFqdn =
    authState.status === 'authenticated' ? authState.user.workplaceFqdn : null
  // The Twake Workplace of the user, as the platform bar
  const cozyStackUrl = useMemo(
    () =>
      username === null
        ? null
        : resolvePlatformUrl({
            username,
            workplaceFqdn,
            workplaceFqdnFallback: config?.workplaceFqdnFallback ?? null
          }),
    [config?.workplaceFqdnFallback, username, workplaceFqdn]
  )
  const isFramed = window.parent !== window
  // Still loading: the session is read for the address
  const isResolving = username === null && authState.status === 'authenticated'
  // Out of a frame there is no client to answer
  const isAvailable =
    isFramed &&
    service.mode === 'oidc' &&
    (isResolving || cozyStackUrl !== null)

  useEffect(() => {
    if (
      startedRef.current ||
      !isFramed ||
      service.mode !== 'oidc' ||
      cozyStackUrl === null
    ) {
      return
    }
    startedRef.current = true

    const start = async (): Promise<void> => {
      const sdk = createSdk({ platformURL: cozyStackUrl })
      const signedIn = await signInStack(service, sdk)
      if (signedIn !== 'ok') {
        setState({
          status: 'failed',
          error: signedIn === 'network' ? 'failed' : 'unavailable'
        })
        return
      }
      const intents = new Intents({ fetch: makeIntentsFetch(sdk) })
      try {
        const intentService = await withTimeout(
          intents.createService(intentId, window),
          CLIENT_ANSWER_TIMEOUT_MS
        )
        setState(
          intentService === null
            ? { status: 'failed', error: 'failed' }
            : { status: 'ready', service: intentService, workplaceSdk: sdk }
        )
      } catch (error: unknown) {
        console.error('[intents] Cannot start the service', error)
        setState({
          status: 'failed',
          error:
            error instanceof CozyStackError && error.status === 403
              ? 'forbidden'
              : 'failed'
        })
      }
    }
    start().catch((error: unknown) => {
      console.error('[intents] Cannot start the service', error)
      setState({ status: 'failed', error: 'failed' })
    })
  }, [service, cozyStackUrl, intentId, isFramed])

  if (!isAvailable) return { status: 'failed', error: 'unavailable' }
  return state
}
