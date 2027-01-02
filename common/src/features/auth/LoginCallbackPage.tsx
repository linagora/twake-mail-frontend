import { useEffect, useRef, useState, type ReactElement } from 'react'
import { Navigate, useNavigate } from 'react-router'

import { ErrorScreen } from '@/ds/ErrorScreen/ErrorScreen'
import { useDismissSplash } from '@common/app/splash'
import { FullPageLoader } from '@common/components/FullPageLoader'
import { useI18n } from '@common/i18n/useI18n'

import { useAuthService } from './AuthProvider'
import type { OidcAuthService } from './types'

/**
 * `/callback`: the SSO comes back here with the authorization code.
 */
export function LoginCallbackPage(): ReactElement {
  const service = useAuthService()

  if (service.mode !== 'oidc') return <Navigate to="/" replace />

  return <OidcCallback service={service} />
}

function OidcCallback({ service }: { service: OidcAuthService }): ReactElement {
  const { t } = useI18n()
  const navigate = useNavigate()
  const hasRun = useRef(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    // The code can be exchanged once only: React strict mode runs effects twice
    if (hasRun.current) return
    hasRun.current = true

    const completeLogin = async (): Promise<void> => {
      const result = await service.handleCallback()
      if (result.ok) {
        await navigate(result.value.returnTo, { replace: true })
        return
      }
      if (result.error === 'login-required') {
        // Only a framed app logs in silently, and it handles its callback
        // itself (`TeamMailboxEmbed`): start over with a regular login
        await navigate(result.returnTo, { replace: true })
        return
      }
      if (result.error === 'missing-login-state') {
        // Reloaded or bookmarked callback: start over
        await navigate('/', { replace: true })
        return
      }
      console.error('[auth] Login callback failed', result.detail)
      setFailed(true)
    }
    void completeLogin()
  }, [service, navigate])

  useDismissSplash(failed)

  const handleReconnect = (): void => {
    void navigate('/', { replace: true })
  }

  if (failed) {
    return (
      <ErrorScreen
        title={t('common.errorOccurred')}
        headingLevel="h1"
        actionLabel={t('common.reconnect')}
        onAction={handleReconnect}
        data-testid="callback-error"
      />
    )
  }

  return <FullPageLoader />
}
