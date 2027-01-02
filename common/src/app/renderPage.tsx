import { StrictMode, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'

import type { AppConfig, ConfigResult } from '@common/config/config'
import { ignoreFileDropsOnPage } from '@/ds/FileDropZone/FileDropZone'

import { ConfigErrorApp } from './ConfigErrorApp'

/**
 * Renders the app of the page in `#root`, or what is wrong with the runtime
 * configuration. The error reporting does not start here: it needs the
 * consent of the signed-in user (`SentryReportingSync`).
 */
export function renderPage(
  configResult: ConfigResult,
  renderApp: (config: AppConfig) => ReactElement
): void {
  ignoreFileDropsOnPage(window)

  const container = document.getElementById('root')
  if (!container) throw new Error('Root element #root not found')

  if (!configResult.ok) {
    console.error('[config] Invalid runtime configuration', configResult.errors)
  }

  createRoot(container).render(
    <StrictMode>
      {configResult.ok ? (
        renderApp(configResult.value)
      ) : (
        <ConfigErrorApp errors={configResult.errors} />
      )}
    </StrictMode>
  )
}
