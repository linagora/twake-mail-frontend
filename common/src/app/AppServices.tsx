import { createClient } from '@linagora/jmap-client-ts'
import { useState, type ReactElement, type ReactNode } from 'react'
import { ErrorBoundary } from 'react-error-boundary'

import { CrashScreen } from '@common/components/CrashScreen'
import { AppConfigProvider } from '@common/config/AppConfigProvider'
import type { AppConfig } from '@common/config/config'
import { AuthProvider } from '@common/features/auth/AuthProvider'
import {
  createAuthService,
  type AuthServiceOptions
} from '@common/features/auth/createAuthService'
import { JmapClientProvider } from '@common/jmap/JmapClientProvider'

import { NewVersionCheck } from './NewVersionCheck'
import { reportRenderError } from './sentryReporting'

function handleRenderError(
  error: unknown,
  info: { componentStack?: string | null }
): void {
  reportRenderError(error, info.componentStack ?? '')
}

export interface AppServicesProps {
  config: AppConfig
  /** Read once, with the configuration, when the app starts */
  auth: AuthServiceOptions
  /** Shows what is new when the page loads: not over the page of another app */
  notesAtLoad: boolean
  children: ReactNode
}

/**
 * What every app runs under once its configuration is complete: the
 * configuration, the authentication and the JMAP client
 */
export function AppServices({
  config,
  auth,
  notesAtLoad,
  children
}: AppServicesProps): ReactElement {
  const [authService] = useState(() => createAuthService(config, auth))

  return (
    <AppConfigProvider config={config}>
      <ErrorBoundary
        FallbackComponent={CrashScreen}
        onError={handleRenderError}
      >
        <AuthProvider service={authService}>
          <JmapClientProvider
            createClient={createClient}
            sessionUrl={config.jmapSessionUrl}
          >
            <NewVersionCheck notesAtLoad={notesAtLoad} />
            {children}
          </JmapClientProvider>
        </AuthProvider>
      </ErrorBoundary>
    </AppConfigProvider>
  )
}
