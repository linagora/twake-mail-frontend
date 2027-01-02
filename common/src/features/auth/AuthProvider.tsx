import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode
} from 'react'

import { stopSentryReporting } from '@common/app/sentryReporting'

import { onSessionEndedElsewhere } from './localSession'
import type { AuthService, AuthState } from './types'

const AuthServiceContext = createContext<AuthService | null>(null)

export interface AuthProviderProps {
  service: AuthService
  children: ReactNode
}

/**
 * Provides the authentication service, ends the session of this tab when
 * another tab logs out, and drops the cached data of a session that ends.
 */
export function AuthProvider({
  service,
  children
}: AuthProviderProps): ReactElement {
  const queryClient = useQueryClient()

  // The basic service listens from its creation, before it asks the other
  // tabs for their session (`basicAuth.ts`)
  useEffect(
    () =>
      service.mode === 'basic' ? undefined : onSessionEndedElsewhere(service),
    [service]
  )

  useEffect(
    () =>
      service.subscribe(() => {
        if (service.getState().status === 'anonymous') {
          // The session ends: the reports stop, the user is forgotten
          stopSentryReporting()
          queryClient.clear()
        }
      }),
    [service, queryClient]
  )

  return (
    <AuthServiceContext.Provider value={service}>
      {children}
    </AuthServiceContext.Provider>
  )
}

export function useAuthService(): AuthService {
  const service = useContext(AuthServiceContext)
  if (!service) {
    throw new Error('useAuthService must be used within an AuthProvider')
  }
  return service
}

export function useAuthState(): AuthState {
  const service = useAuthService()
  return useSyncExternalStore(service.subscribe, service.getState)
}
