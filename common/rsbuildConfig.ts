import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import type { RsbuildPlugin } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'

import { getInjectedAliases } from './injectedAliases'
import { pluginSentrySourceMaps } from './sentryBuildUtils'

const PUBLIC_DIR = path.resolve(import.meta.dirname, '../public')
const ASSETS_DIR = 'static/assets'

const require = createRequire(import.meta.url)

interface CacheGroup {
  test: RegExp
  name: string
  chunks: 'all'
  priority: number
}

// Written out rather than picked from the `RsbuildConfig` of Rsbuild: npm
// installs two versions of it, the one of the apps and the one of rstack,
// whose types do not match
interface SharedRsbuildConfig {
  plugins: RsbuildPlugin[]
  html: { template: string; templateParameters: Record<string, string> }
  source: { entry: Record<string, string>; define: Record<string, string> }
  output: {
    distPath: { root: string; assets: string }
    copy: { from: string; to: string; info: { minimized: boolean } }[]
  }
  splitChunks: { preset: 'default'; cacheGroups: Record<string, CacheGroup> }
  resolve: { aliasStrategy: 'prefer-alias'; alias: Record<string, string> }
}

/**
 * What the builds of the webmail (`apps/private`) and of the intents page
 * (`apps/intents`) share: the HTML template, the chunks and the aliases.
 *
 * @param appDir root directory of the application (where rsbuild.config.ts lives)
 * @param injectedAliases the `@injected/*` paths the application overrides
 */
export function makeRsbuildConfig(
  appDir: string,
  injectedAliases: readonly string[]
): SharedRsbuildConfig {
  const { version: pdfjsVersion } = require('pdfjs-dist/package.json') as {
    version: string
  }
  // fonts.css keeps its name, and nginx caches it as immutable with the other
  // assets: index.html links it with the hash of its content, so a browser
  // fetches it again when it changes (from a TrueType font to WOFF2, say)
  const fontsCssHash = createHash('sha256')
    .update(readFileSync(path.join(PUBLIC_DIR, 'fonts/fonts.css')))
    .digest('hex')
    .slice(0, 10)
  // Also the Sentry release, and the version the app shows
  const buildVersion = process.env.BUILD_VERSION ?? 'dev'

  return {
    plugins: [pluginReact(), pluginSentrySourceMaps({ release: buildVersion })],
    html: {
      template: path.join(PUBLIC_DIR, 'index.html'),
      templateParameters: { fontsCssHash }
    },
    source: {
      entry: {
        index: './src/index.tsx'
      },
      // The build of this bundle, also in /version.json (Dockerfile): a tab
      // that reads another one there offers a reload
      define: {
        'process.env.BUILD_VERSION': JSON.stringify(buildVersion)
      }
    },
    output: {
      distPath: {
        root: 'dist',
        assets: ASSETS_DIR
      },
      // The JavaScript decoders of CCITT and JBIG2 (jbig2) and of JPX
      // (openjpeg) images, which pdf.js loads by their fixed names from
      // `wasmUrl`, next to the worker (see pdfjs.ts): the version in the path
      // keeps a cached file from serving another pdf.js
      copy: ['jbig2', 'openjpeg'].map(decoder => ({
        from: require.resolve(`pdfjs-dist/wasm/${decoder}_nowasm_fallback.js`),
        to: `${ASSETS_DIR}/pdfjs/${pdfjsVersion}/[name][ext]`,
        // Already minified by pdf.js
        info: { minimized: true }
      }))
    },
    splitChunks: {
      preset: 'default',
      cacheGroups: {
        mui: {
          test: /node_modules[\\/](@mui|@emotion|@linagora)[\\/]/,
          name: 'lib-ui',
          chunks: 'all',
          priority: 20
        },
        sentry: {
          test: /node_modules[\\/]@sentry[\\/]/,
          name: 'lib-sentry',
          chunks: 'all',
          priority: 20
        }
      }
    },
    resolve: {
      aliasStrategy: 'prefer-alias',
      alias: {
        // Before `@`: the first matching alias wins
        '@/ds': path.resolve(import.meta.dirname, 'src/ds'),
        ...getInjectedAliases(appDir, injectedAliases),
        '@': path.resolve(appDir, 'src'),
        '@common': path.resolve(import.meta.dirname, 'src')
      }
    }
  }
}
