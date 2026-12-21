import {
  OptionCards,
  useColorScheme,
  type PersonalizeStep
} from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { useReadBackgroundPreference } from '@common/features/settings/readBackgroundPreference'
import { useSplitViewPreference } from '@common/features/settings/splitViewPreference'
import { useI18n } from '@common/i18n/useI18n'

/** Made by e2e/scripts/personalize-previews.mjs, 560 × 350 */
const PREVIEWS = '/assets/images/personalize'

function Preview({ src, alt }: { src: string; alt: string }): ReactElement {
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      width={560}
      height={350}
      className="u-w-100 u-h-auto"
    />
  )
}

/**
 * The steps of "Make Twake Mail yours": the preferences of Settings, each
 * option with a picture of the list in the colours of the app
 */
export function usePersonalizeSteps(): PersonalizeStep[] {
  const { t } = useI18n()
  const { colorScheme } = useColorScheme()
  const scheme = colorScheme === 'dark' ? 'dark' : 'light'
  const readBackground = useReadBackgroundPreference()
  const splitView = useSplitViewPreference()
  const preview = (name: string, alt: string): ReactElement => (
    <Preview src={`${PREVIEWS}/${name}-${scheme}.webp`} alt={alt} />
  )
  const toggle = (
    name: string,
    label: string,
    isOn: boolean,
    setOn: (isOn: boolean) => void,
    alts: { off: string; on: string }
  ): ReactElement => (
    <OptionCards
      label={label}
      value={isOn ? 'on' : 'off'}
      choices={[
        {
          value: 'off',
          label: t('personalize.off'),
          preview: preview(`${name}-off`, alts.off),
          'data-testid': `personalize-${name}-off`
        },
        {
          value: 'on',
          label: t('personalize.on'),
          preview: preview(`${name}-on`, alts.on),
          'data-testid': `personalize-${name}-on`
        }
      ]}
      onChange={value => {
        setOn(value === 'on')
      }}
    />
  )
  return [
    {
      id: 'highlight-unread',
      title: t('settings.preferences.highlightUnreadToggle'),
      description: t('settings.preferences.highlightUnreadDescription'),
      content: toggle(
        'highlight-unread',
        t('settings.preferences.highlightUnreadToggle'),
        readBackground.isEnabled,
        readBackground.setEnabled,
        {
          off: t('personalize.highlightUnreadOffAlt'),
          on: t('personalize.highlightUnreadOnAlt')
        }
      )
    },
    {
      id: 'split-view',
      title: t('settings.preferences.splitViewToggle'),
      description: t('settings.preferences.splitViewDescription'),
      content: toggle(
        'split-view',
        t('settings.preferences.splitViewToggle'),
        splitView.isEnabled,
        splitView.setEnabled,
        {
          off: t('personalize.splitViewOffAlt'),
          on: t('personalize.splitViewOnAlt')
        }
      )
    }
  ]
}
