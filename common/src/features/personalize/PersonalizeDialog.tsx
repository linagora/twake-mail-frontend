import { PersonalizeDialog as TwakePersonalizeDialog } from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'

import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { useAppConfig } from '@common/config/AppConfigProvider'
import { useI18n } from '@common/i18n/useI18n'

import { usePersonalizeSteps } from './usePersonalizeSteps'
import {
  PERSONALIZED_STORAGE_KEY,
  seenStepsPreference
} from './personalizeSteps'

function canRemember(): boolean {
  try {
    window.localStorage.getItem(PERSONALIZED_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

/**
 * Opens "Make Twake Mail yours" on the first visit on a desktop, and again
 * for the steps a later version adds, when the deployment turns it on
 * (`PERSONALIZE_DIALOG_ENABLED`). Never without storage: it would open on
 * every visit.
 */
export function PersonalizeDialog(): ReactElement | null {
  const { t } = useI18n()
  const isEnabled = useAppConfig()?.personalizeDialogEnabled === true
  const isDesktop = useScreenSize() === 'desktop'
  const [isRemembered] = useState(canRemember)
  const seen = seenStepsPreference.useValue()
  const steps = usePersonalizeSteps()
  return (
    <TwakePersonalizeDialog
      title={t('personalize.title')}
      steps={isEnabled && isDesktop ? steps : []}
      seen={isRemembered ? seen : null}
      closeOnEscape
      onSeen={seenStepsPreference.write}
      data-testid="personalize-dialog"
    />
  )
}
