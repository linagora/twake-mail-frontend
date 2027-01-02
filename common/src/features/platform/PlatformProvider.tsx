import { createSdk, type Sdk, type SdkStatus } from '@linagora/twake-sdk'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode
} from 'react'

import { useAppConfig } from '@common/config/AppConfigProvider'
import {
  useAuthService,
  useAuthState
} from '@common/features/auth/AuthProvider'
import { useIsEmbedded } from '@common/features/embedding/embedding'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { resolvePlatformUrl } from './platformUrl'

interface PlatformValue {
  sdk: Sdk
  /** Inside an iframe of Twake Workplace, whose bar is the one of the container */
  isEmbedded: boolean
}

const PlatformContext = createContext<PlatformValue | null>(null)

/**
 * Creates the client of the Twake Workplace of the user (`@linagora/twake-sdk`)
 * for the platform top bar and the Twake Drive picker. In OIDC mode, with a
 * workplace known from the SSO or `WORKPLACE_FQDN_FALLBACK`, the ID token of
 * the session is exchanged for a token of the platform, kept in memory by the
 * client and forgotten when the session ends. Otherwise (basic mode, no
 * workplace) the client stays `public`: the bar shows without the menus of
 * the platform, and Drive is not offered. Inside an iframe of the Workplace
 * the client still signs in, for Drive, but the bar is the container's.
 */
export interface PlatformProviderProps {
  children: ReactNode
  /**
   * A client the page already signed in (the intents page, which read the
   * intent with it): used as it is, with no token exchange of its own
   */
  signedInSdk?: Sdk | null
}

export function PlatformProvider({
  children,
  signedInSdk = null
}: PlatformProviderProps): ReactElement {
  const config = useAppConfig()
  const service = useAuthService()
  const state = useAuthState()
  const { session } = useJmapSession()
  const isEmbedded = useIsEmbedded()
  const claim =
    state.status === 'authenticated' ? state.user.workplaceFqdn : null
  const fallback = config?.workplaceFqdnFallback ?? null
  const platformUrl = useMemo(
    () =>
      service.mode === 'oidc' && signedInSdk === null
        ? resolvePlatformUrl({
            username: session.username,
            workplaceFqdn: claim,
            workplaceFqdnFallback: fallback
          })
        : null,
    [service.mode, session.username, claim, fallback, signedInSdk]
  )
  const sdk = useMemo(() => {
    if (signedInSdk !== null) return signedInSdk
    if (platformUrl !== null) {
      // `waiting` until the effect below exchanges the ID token
      return createSdk({ platformURL: platformUrl })
    }
    // No platform to ask: the bar has nothing to load
    const offline = createSdk({ platformURL: window.location.origin })
    offline.logout()
    return offline
  }, [platformUrl, signedInSdk])

  useEffect(() => {
    if (platformUrl === null || signedInSdk !== null) return
    const idToken = service.mode === 'oidc' ? service.getIdToken() : null
    if (idToken === null) {
      sdk.logout()
      return
    }
    sdk.login(idToken).catch((error: unknown) => {
      // The bar stays, without the menus of the platform
      console.warn('[platform] Token exchange failed', error)
    })
    return () => {
      sdk.logout()
    }
  }, [sdk, platformUrl, service, signedInSdk])

  const value = useMemo(() => ({ sdk, isEmbedded }), [sdk, isEmbedded])
  return <PlatformContext value={value}>{children}</PlatformContext>
}

function useSdkStatus(sdk: Sdk | null): SdkStatus {
  const subscribe = useCallback(
    (listener: () => void) =>
      sdk === null ? () => undefined : sdk.onStatusChange(listener),
    [sdk]
  )
  return useSyncExternalStore<SdkStatus>(
    subscribe,
    () => sdk?.status ?? 'public'
  )
}

/**
 * The client of the platform bar: null inside an iframe of Twake Workplace,
 * whose bar is the one of the container
 */
export function usePlatformSdk(): Sdk | null {
  const value = useContext(PlatformContext)
  return value === null || value.isEmbedded ? null : value.sdk
}

/** Where the platform bar is: `public` when the platform is out of reach */
export function usePlatformStatus(): SdkStatus {
  return useSdkStatus(usePlatformSdk())
}

/**
 * The client of the Twake Workplace of the user once signed in (`ready`),
 * framed by the Workplace or not; null otherwise
 */
export function useWorkplaceSdk(): Sdk | null {
  const sdk = useContext(PlatformContext)?.sdk ?? null
  return useSdkStatus(sdk) === 'ready' ? sdk : null
}
