import { useCallback, useState, type ReactElement } from 'react'

import { AppProviders } from '@common/app/AppProviders'
import { AppServices } from '@common/app/AppServices'
import { makeQueryClient } from '@common/app/queryClient'
import { useAppStart } from '@common/app/useAppStart'
import { FullPageLoader } from '@common/components/FullPageLoader'
import { SsoUnreachableScreen } from '@common/components/SsoUnreachableScreen'
import {
  completeConfig,
  type CompleteConfigResult
} from '@common/config/completeConfig'
import type { AppConfig } from '@common/config/config'
import { peekPendingLoginReturnTo } from '@common/features/auth/oidcAuth'
import { LoadingAnnouncer } from '@common/features/loading/LoadingAnnouncer'
import { findPreferredLanguage } from '@common/i18n/languages'

import {
  intentsRedirectUri,
  isIntentsCallbackPath,
  parseIntentPath
} from './features/intentPath'
import { IntentsApp, type IntentsPage } from './IntentsApp'

/**
 * The intent of the address: every path under `/intents` is the intents page,
 * never the webmail (no other app may frame it). Its login callback is
 * `/intents/callback`, with the intent of the login it started.
 */
function readIntentsPage(): IntentsPage {
  const { pathname, search, href } = window.location
  if (isIntentsCallbackPath(pathname)) {
    const returnTo = peekPendingLoginReturnTo()
    return {
      intentId: returnTo === null ? null : parseIntentPath(returnTo),
      callbackUrl: new URL(href)
    }
  }
  return {
    intentId: parseIntentPath(`${pathname}${search}`),
    callbackUrl: null
  }
}

export interface IntentsBootstrapProps {
  config: AppConfig
}

/**
 * Starts the intents page once the configuration is complete
 * (`completeConfig`), under providers that stay mounted from the first render:
 * the "Loading" live region carries on through the sign-in.
 */
export function IntentsBootstrap({
  config
}: IntentsBootstrapProps): ReactElement {
  const [queryClient] = useState(makeQueryClient)
  const [lang] = useState(() =>
    findPreferredLanguage(config.defaultLanguage, config.allowedLanguages)
  )
  const [page] = useState(readIntentsPage)
  const start = useCallback(
    (): Promise<CompleteConfigResult> => completeConfig(config),
    [config]
  )
  const { started, failure, retry } = useAppStart(start)

  return (
    <AppProviders
      lang={lang}
      allowedLanguages={config.allowedLanguages}
      queryClient={queryClient}
      debug={config.debug}
    >
      <LoadingAnnouncer>
        {started !== null ? (
          <AppServices
            config={started}
            auth={{
              framed: window.parent !== window,
              // Its own callback, that the apps framing it may frame too
              ...(started.oidc === null
                ? {}
                : { redirectUri: intentsRedirectUri(started.oidc.redirectUri) })
            }}
            // Not over the composer another app opens
            notesAtLoad={false}
          >
            <IntentsApp page={page} />
          </AppServices>
        ) : failure !== null ? (
          <SsoUnreachableScreen reason={failure} onRetry={retry} />
        ) : (
          <FullPageLoader />
        )}
      </LoadingAnnouncer>
    </AppProviders>
  )
}
