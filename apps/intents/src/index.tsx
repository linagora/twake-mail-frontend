import '@linagora/twake-css/dist/utils.css'

import { renderPage } from '@common/app/renderPage'
import { getConfigResult, type AppConfig } from '@common/config/config'
import { relaySilentLoginAnswer } from '@common/features/auth/oidcAuth'

import {
  isIntentsCallbackPath,
  intentsRedirectUri
} from './features/intentPath'
import { IntentsBootstrap } from './IntentsBootstrap'

// The entry of the intents page, its own app: nginx serves it for /intents and
// every path under it, so it never loads the webmail (apps/private), nor the
// webmail the intents page.

/**
 * The hidden frame of the silent login of the page, back from the SSO on its
 * callback: it hands the answer over, and the app does not boot
 */
function isSilentLoginFrame(config: AppConfig): boolean {
  if (config.oidc === null) return false
  if (!isIntentsCallbackPath(window.location.pathname)) return false
  return relaySilentLoginAnswer(
    config.oidc,
    intentsRedirectUri(config.oidc.redirectUri)
  )
}

const configResult = getConfigResult()
if (!configResult.ok || !isSilentLoginFrame(configResult.value)) {
  renderPage(configResult, config => <IntentsBootstrap config={config} />)
}
