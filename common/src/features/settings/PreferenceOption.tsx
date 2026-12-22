import type { IconProps } from '@linagora/twake-icons'
import type { ReactElement } from 'react'

import {
  SettingsOption,
  type SettingsOptionLink
} from '@/ds/SettingsOption/SettingsOption'

export interface PreferenceOptionProps {
  /** Before the text, on a desktop only */
  icon: IconProps['icon']
  /** Label of the switch, e.g. "Enable thread" */
  toggleLabel: string
  description: string
  isChecked: boolean
  isDisabled?: boolean
  onChange: (isChecked: boolean) => void
  /** Under the text, in orange: what the choice made costs */
  warning?: string | null
  /** Under the text: a page that tells more, opened in a new tab */
  link?: SettingsOptionLink | null
  'data-testid': string
}

/**
 * An option of Settings > Preferences: the label of its switch, what it
 * does, and the switch (described by the text)
 */
export function PreferenceOption(props: PreferenceOptionProps): ReactElement {
  return <SettingsOption {...props} />
}
