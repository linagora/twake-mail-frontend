import { useEffect, useRef, useState, type ReactElement } from 'react'
import {
  createBrowserRouter,
  createRoutesFromElements,
  Route
} from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { FullPageLoader } from '@common/components/FullPageLoader'
import {
  useAuthService,
  useAuthState
} from '@common/features/auth/AuthProvider'
import { RequireAuth } from '@common/features/auth/RequireAuth'
import { INTENTS_PATH } from './features/intentPath'
import { IntentMessageScreen, IntentPage } from './features/IntentPage'

export interface IntentsPage {
  /** Null on a path under `/intents` that serves no intent */
  intentId: string | null
  /**
   * The SSO came back to the callback of the intents page
   * (`/intents/callback`) for a login it started
   */
  callbackUrl: URL | null
}

type Phase = 'callback' | 'silent-login' | 'ready' | 'login-required' | 'failed'

export interface IntentsAppProps {
  page: IntentsPage
}

/**
 * The `/intents` page, framed by the app that started a cozy-stack intent
 * (Twake Chat…): signs in silently (`prompt=none`, no login form in a
 * frame), then serves the intent. The login runs in a hidden frame, so that
 * the page boots once; when that frame gives no answer, the page leaves for
 * the SSO and handles its callback here. A session the SSO cannot renew
 * without the user says so in the frame.
 */
export function IntentsApp({ page }: IntentsAppProps): ReactElement {
  const { intentId } = page
  if (intentId === null) return <IntentMessageScreen message="unavailable" />
  return <IntentsLogin intentId={intentId} callbackUrl={page.callbackUrl} />
}

interface IntentsLoginProps {
  intentId: string
  callbackUrl: URL | null
}

function IntentsLogin({
  intentId,
  callbackUrl
}: IntentsLoginProps): ReactElement {
  const service = useAuthService()
  const authState = useAuthState()
  const [phase, setPhase] = useState<Phase>(() => {
    if (callbackUrl !== null) return 'callback'
    // Out of a frame, nobody waits for the intent: the page says so
    const isSilent =
      service.mode === 'oidc' &&
      authState.status === 'anonymous' &&
      window.parent !== window
    return isSilent ? 'silent-login' : 'ready'
  })
  const hasRun = useRef(false)
  const hasSignedIn = useRef(false)

  useEffect(() => {
    // One frame only: React strict mode runs effects twice
    if (phase !== 'silent-login' || hasSignedIn.current) return
    hasSignedIn.current = true

    const signIn = async (): Promise<void> => {
      if (service.mode !== 'oidc') return
      const result = await service.signInSilently()
      if (result.ok) {
        setPhase('ready')
        return
      }
      if (result.error === 'login-required') {
        setPhase('login-required')
        return
      }
      // The page leaves for the SSO instead (RequireAuth)
      console.warn('[auth] Silent login in a frame failed', result.detail)
      setPhase('ready')
    }
    void signIn()
  }, [phase, service])

  useEffect(() => {
    // The code can be exchanged once only: React strict mode runs effects twice
    if (callbackUrl === null || hasRun.current) return
    hasRun.current = true
    const intentPath = `${INTENTS_PATH}?intent=${intentId}`

    const completeLogin = async (): Promise<void> => {
      if (service.mode !== 'oidc') {
        leaveCallback(intentPath)
        setPhase('ready')
        return
      }
      const result = await service.handleCallback()
      if (result.ok) {
        leaveCallback(result.value.returnTo)
        setPhase('ready')
        return
      }
      leaveCallback(intentPath)
      if (result.error === 'login-required') {
        setPhase('login-required')
        return
      }
      if (result.error === 'missing-login-state') {
        // Reloaded callback: start over
        setPhase('ready')
        return
      }
      console.error('[auth] Login callback failed', result.detail)
      setPhase('failed')
    }
    void completeLogin()
  }, [callbackUrl, intentId, service])

  if (phase === 'callback' || phase === 'silent-login') {
    return <FullPageLoader />
  }
  if (phase === 'login-required') {
    return <IntentMessageScreen message="sessionExpired" />
  }
  if (phase === 'failed') return <IntentMessageScreen message="failed" />
  // The token of the stack comes from the ID token of the SSO
  if (service.mode !== 'oidc') {
    return <IntentMessageScreen message="unavailable" />
  }
  return <IntentsRouter intentId={intentId} />
}

/** Puts the path the login was for in the address, without a history entry */
function leaveCallback(path: string): void {
  window.history.replaceState(null, '', path)
}

interface IntentsRouterProps {
  intentId: string
}

/** Created once the address is the intents page: the router reads it */
function IntentsRouter({ intentId }: IntentsRouterProps): ReactElement {
  const [router] = useState(() =>
    createBrowserRouter(
      createRoutesFromElements(
        <Route element={<RequireAuth loading={<FullPageLoader />} />}>
          {/* The page loads the JMAP session itself, beside the intent */}
          <Route path="*" element={<IntentPage intentId={intentId} />} />
        </Route>
      )
    )
  )

  return <RouterProvider router={router} />
}
