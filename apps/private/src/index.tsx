import '@linagora/twake-css/dist/utils.css'

import { renderPage } from '@common/app/renderPage'
import { getConfigResult } from '@common/config/config'

import { AppBootstrap } from './AppBootstrap'

// The entry of the webmail. The intents page is another app (apps/intents):
// nginx serves it for /intents and every path under it.
renderPage(getConfigResult(), config => <AppBootstrap config={config} />)
