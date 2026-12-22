import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeEach, describe, it, mock } from 'node:test'

import { createRsbuild } from '@rsbuild/core'

const SENTRY_PLUGIN = { name: 'sentry-webpack-plugin', apply: () => undefined }
const sentryOptions = []
mock.module('@sentry/webpack-plugin', {
  namedExports: {
    sentryWebpackPlugin: options => {
      sentryOptions.push(options)
      return SENTRY_PLUGIN
    }
  }
})
const { pluginSentrySourceMaps } = await import('./sentryBuildUtils.ts')

const fullEnv = {
  SENTRY_URL: 'https://sentry.example.com',
  SENTRY_ORG: 'example',
  SENTRY_PROJECT: 'mail',
  SENTRY_AUTH_TOKEN: 'token'
}

async function resolve(env, action = 'build') {
  const warnings = []
  const spyLogger = {
    name: 'spy-logger',
    setup: api => {
      api.logger.warn = message => warnings.push(message)
    }
  }
  const rsbuild = await createRsbuild({
    cwd: fs.mkdtempSync(path.join(os.tmpdir(), 'sentry-build-')),
    rsbuildConfig: {
      mode: 'production',
      plugins: [spyLogger, pluginSentrySourceMaps({ release: '1.2.3', env })]
    }
  })
  const [config] = await rsbuild.initConfigs({ action })
  return {
    config,
    warnings,
    hasSentry: config.plugins.includes(SENTRY_PLUGIN)
  }
}

describe('pluginSentrySourceMaps', () => {
  beforeEach(() => {
    sentryOptions.length = 0
  })

  it('makes hidden maps and uploads them under the release', async () => {
    const { config, warnings, hasSentry } = await resolve(fullEnv)

    assert.equal(config.devtool, 'hidden-source-map')
    assert.equal(hasSentry, true)
    assert.equal(sentryOptions.length, 1)
    assert.deepEqual(sentryOptions[0].release, { name: '1.2.3' })
    assert.equal(sentryOptions[0].url, 'https://sentry.example.com')
    assert.equal(sentryOptions[0].project, 'mail')
    assert.equal(sentryOptions[0].authToken, 'token')
    assert.deepEqual(warnings, [])
  })

  it('warns instead of failing the build when the upload fails', async () => {
    const { warnings } = await resolve(fullEnv)

    sentryOptions[0].errorHandler(new Error('401 Unauthorized'))

    assert.deepEqual(warnings, [
      'Source maps not uploaded to Sentry: 401 Unauthorized'
    ])
  })

  it('makes no map and warns when a variable is missing', async () => {
    const { config, warnings, hasSentry } = await resolve({
      ...fullEnv,
      SENTRY_AUTH_TOKEN: ''
    })

    assert.equal(config.devtool, false)
    assert.equal(hasSentry, false)
    assert.deepEqual(warnings, [
      'Source maps not uploaded to Sentry: SENTRY_AUTH_TOKEN not set'
    ])
  })

  it('does nothing outside a build', async () => {
    const { config, warnings, hasSentry } = await resolve(fullEnv, 'dev')

    assert.notEqual(config.devtool, 'hidden-source-map')
    assert.equal(hasSentry, false)
    assert.deepEqual(warnings, [])
  })
})
