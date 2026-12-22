import { Icon } from '@linagora/twake-icons'
import { ListItemIcon, ListItemText, MenuItem } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import {
  SettingsOptionGroup,
  SettingsSelectOption
} from '@/ds/SettingsOption/SettingsOption'
import { useI18n } from '@common/i18n/useI18n'

import { LIST_QUICK_ACTION_ITEMS } from './listQuickActionItems'

import {
  isListQuickActionId,
  LIST_QUICK_ACTION_IDS,
  MAX_LIST_QUICK_ACTIONS,
  type ListQuickActionId
} from './listQuickActions'

/** The value of an empty slot ("None") */
const NONE = 'none'

export interface ListQuickActionsSettingProps {
  value: readonly ListQuickActionId[]
  isDisabled?: boolean
  onChange: (value: readonly ListQuickActionId[]) => void
}

/**
 * Settings > Preferences: the buttons a row of the email list shows on
 * hover before "More", one list of choices per button, in their order. An
 * action picked for a button is not offered to the others; "None" empties
 * a button, the next ones move up.
 */
export function ListQuickActionsSetting({
  value,
  isDisabled = false,
  onChange
}: ListQuickActionsSettingProps): ReactElement {
  const { t } = useI18n()
  const slots = Array.from(
    { length: MAX_LIST_QUICK_ACTIONS },
    (_, index) => value[index] ?? null
  )

  const handleChange = (index: number, picked: string): void => {
    const next = slots.map((id, slot) =>
      slot !== index ? id : isListQuickActionId(picked) ? picked : null
    )
    onChange(next.filter(id => id !== null))
  }

  // The action shown as in its list: its icon, then its name
  const valueOf = (picked: unknown): ReactNode => {
    if (typeof picked !== 'string' || !isListQuickActionId(picked)) {
      return t('settings.preferences.quickActionNone')
    }
    const item = LIST_QUICK_ACTION_ITEMS[picked]
    return (
      <span className="u-flex u-flex-items-center">
        <Icon
          icon={item.icon}
          aria-hidden="true"
          className="u-mr-1 u-flex-shrink-0"
        />
        {/* Cut with an ellipsis before the arrow of the list */}
        <span className="u-ellipsis">{t(item.label)}</span>
      </span>
    )
  }

  return (
    <SettingsOptionGroup title={t('settings.preferences.groups.quickActions')}>
      {slots.map((id, index) => (
        <SettingsSelectOption
          // The buttons are numbered: a key per position
          key={`slot-${index + 1}`}
          label={t('settings.preferences.quickActionSlot', {
            number: index + 1
          })}
          value={id ?? NONE}
          isDisabled={isDisabled}
          onChange={picked => {
            handleChange(index, picked)
          }}
          renderValue={valueOf}
          data-testid={`list-quick-action-${index + 1}`}
        >
          <MenuItem value={NONE} data-testid="list-quick-action-option-none">
            {t('settings.preferences.quickActionNone')}
          </MenuItem>
          {LIST_QUICK_ACTION_IDS.map(option => (
            <MenuItem
              key={option}
              value={option}
              // Already the action of another button
              disabled={option !== id && slots.includes(option)}
              data-testid={`list-quick-action-option-${option}`}
            >
              <ListItemIcon>
                <Icon
                  icon={LIST_QUICK_ACTION_ITEMS[option].icon}
                  aria-hidden="true"
                />
              </ListItemIcon>
              <ListItemText
                primary={t(LIST_QUICK_ACTION_ITEMS[option].label)}
              />
            </MenuItem>
          ))}
        </SettingsSelectOption>
      ))}
    </SettingsOptionGroup>
  )
}
