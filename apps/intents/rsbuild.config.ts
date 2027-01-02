import {
  defineConfig,
  mergeRsbuildConfig,
  type RsbuildConfig
} from '@rsbuild/core'

import { makeRsbuildConfig } from '../../common/rsbuildConfig'
import { injectedAliases } from './injectedAliases'

// The build is copied under /intents/ of the image of the webmail, and the
// development server sits behind the one of the webmail (proxy of
// apps/private): the assets are under /intents/static/ in both
const assetPrefix = '/intents/'
const port = Number(process.env.PORT ?? 5002)

const sharedConfig: RsbuildConfig = makeRsbuildConfig(
  import.meta.dirname,
  injectedAliases
)

export default defineConfig(
  mergeRsbuildConfig(sharedConfig, {
    server: {
      host: process.env.HOST ?? 'localhost',
      port,
      // As nginx: /intents and every path under it is the page
      historyApiFallback: {
        rewrites: [{ from: /^\/intents(\/|$)/i, to: '/index.html' }]
      },
      // The runtime files and the fonts are those of the webmail, at the root:
      // its build ships them
      publicDir: { name: '../../public', copyOnBuild: false }
    },
    // The page is opened on the port of the webmail, its reloads come from here
    dev: { assetPrefix, client: { port } },
    output: { assetPrefix }
  })
)
