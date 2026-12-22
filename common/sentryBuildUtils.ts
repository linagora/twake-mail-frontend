import type { RsbuildPlugin, Rspack } from '@rsbuild/core'
import { sentryWebpackPlugin } from '@sentry/webpack-plugin'

// shortcut: pluginSentrySourceMaps of @linagora/twake-feedback/rsbuild (2.1+)
// does the same on @sentry/bundler-plugins 11.27+, whose `sourcemaps.delete`
// replaces the glob below; this app cannot load it while on twake-feedback 1.x,
// import it from there when the app moves to 2.x
const SENTRY_UPLOAD_ENV = [
  'SENTRY_URL',
  'SENTRY_ORG',
  'SENTRY_PROJECT',
  'SENTRY_AUTH_TOKEN'
] as const

/**
 * Uploads the hidden source maps of a production build to Sentry under
 * `release`, the one the app gives to `Sentry.init`, then deletes them. Without
 * one of the `SENTRY_*` variables the build makes no map and warns.
 */
export function pluginSentrySourceMaps({
  release,
  env = process.env
}: {
  release: string
  env?: Record<string, string | undefined>
}): RsbuildPlugin {
  return {
    name: 'twake-feedback:sentry-source-maps',
    setup(api): void {
      if (api.context.action !== 'build') return
      const missing = SENTRY_UPLOAD_ENV.filter(name => !env[name])
      if (missing.length > 0) {
        api.logger.warn(
          `Source maps not uploaded to Sentry: ${missing.join(', ')} not set`
        )
        return
      }
      // Hidden: the served bundle never names its map
      api.modifyRsbuildConfig((config, { mergeRsbuildConfig }) =>
        mergeRsbuildConfig(config, {
          output: { sourceMap: { js: 'hidden-source-map' } }
        })
      )
      api.modifyRspackConfig((_, { appendPlugins }) => {
        appendPlugins(
          sentryWebpackPlugin({
            url: env.SENTRY_URL,
            org: env.SENTRY_ORG,
            project: env.SENTRY_PROJECT,
            authToken: env.SENTRY_AUTH_TOKEN,
            telemetry: false,
            // A Sentry out of reach must not block the image: it ships without maps
            errorHandler: error => {
              api.logger.warn(
                `Source maps not uploaded to Sentry: ${error.message}`
              )
            },
            release: { name: release },
            sourcemaps: {
              filesToDeleteAfterUpload: `${api.context.distPath}/**/*.map`
            }
          }) as Rspack.RspackPluginInstance
        )
      })
    }
  }
}
