import {
  defineConfig,
  mergeRsbuildConfig,
  type RsbuildConfig
} from '@rsbuild/core'

import { makeRsbuildConfig } from '../../common/rsbuildConfig'
import { injectedAliases } from './injectedAliases'
import { makeJmapDevProxy } from './jmapDevProxy'

const sharedConfig: RsbuildConfig = makeRsbuildConfig(
  import.meta.dirname,
  injectedAliases
)

export default defineConfig(
  mergeRsbuildConfig(sharedConfig, {
    server: {
      host: process.env.HOST ?? 'localhost',
      port: Number(process.env.PORT ?? 5000),
      // /login-callback.html (DOMAIN_REDIRECT_URL) has a dot but is a route
      historyApiFallback: { disableDotRule: true },
      publicDir: { name: '../../public' },
      proxy: [
        // The intents page (npm run start:intents, port 5002) on the origin of
        // the webmail, as nginx serves it: its login comes back to
        // <origin>/intents/callback
        { pathFilter: '/intents', target: 'http://localhost:5002' },
        // e.g. JMAP_PROXY_TARGET=http://127.0.0.1:18300 (see the README)
        ...makeJmapDevProxy(process.env.JMAP_PROXY_TARGET)
      ]
    }
  })
)
