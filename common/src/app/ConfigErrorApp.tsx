import { useState, type ReactElement } from 'react'

import { ConfigErrorScreen } from '@common/components/ConfigErrorScreen'
import { findPreferredLanguage } from '@common/i18n/languages'

import { AppProviders } from './AppProviders'
import { makeQueryClient } from './queryClient'

export interface ConfigErrorAppProps {
  errors: string[]
}

/** The whole page when the runtime configuration (`.env.js`) is not valid */
export function ConfigErrorApp({ errors }: ConfigErrorAppProps): ReactElement {
  const [queryClient] = useState(makeQueryClient)

  return (
    <AppProviders lang={findPreferredLanguage(null)} queryClient={queryClient}>
      <ConfigErrorScreen errors={errors} />
    </AppProviders>
  )
}
