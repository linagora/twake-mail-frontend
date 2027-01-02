import { Typography } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { ErrorScreen } from '@/ds/ErrorScreen/ErrorScreen'
import { useDismissSplash } from '@common/app/splash'
import { useI18n } from '@common/i18n/useI18n'

export interface ConfigErrorScreenProps {
  /** Technical details, meant for the administrator */
  errors: readonly string[]
}

export function ConfigErrorScreen({
  errors
}: ConfigErrorScreenProps): ReactElement {
  const { t } = useI18n()
  useDismissSplash()

  return (
    <ErrorScreen
      title={t('config.title')}
      headingLevel="h1"
      data-testid="config-error"
      description={
        <>
          {t('config.description')}
          {errors.map(error => (
            <Typography
              key={error}
              component="code"
              variant="body2"
              className="u-db u-mt-half"
            >
              {error}
            </Typography>
          ))}
        </>
      }
    />
  )
}
