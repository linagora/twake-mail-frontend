import {
  Email,
  Paperplane,
  FileOutline,
  type IconProps
} from '@linagora/twake-icons'
import { Box } from '@linagora/twake-mui'
import { useId, useState, type ReactElement } from 'react'

import { CategoryTabs } from '@/ds/CategoryTabs/CategoryTabs'
import { SecondaryText } from '@/ds/SecondaryText/SecondaryText'
import { SettingsSubheading } from '@/ds/SettingsHeading/SettingsHeading'
import { SettingsSwitchRow } from '@/ds/SettingsOption/SettingsOption'
import { SHORTCUTS_WIDTH, ShortcutList } from '@/ds/ShortcutList/ShortcutList'
import {
  HOVER_SHORTCUTS_SETTING_KEY,
  SHORTCUTS_SETTING_KEY
} from '@common/features/settings/serverSettings'
import { useI18n } from '@common/i18n/useI18n'

import {
  COMPOSER_SHORTCUTS,
  modifierKeyName,
  SHORTCUT_CATEGORIES,
  SHORTCUTS,
  type ShortcutCategory
} from './shortcuts'
import { useSaveShortcutSetting } from './ServerShortcutsSettings'
import {
  hoverShortcutsPreference,
  readShortcutsEnabled,
  useHoverShortcuts,
  useShortcutsEnabled
} from './shortcutsSetting'

/** tmail-flutter's icons of the categories, on phones and tablets */
const CATEGORY_ICONS: Record<ShortcutCategory, IconProps['icon']> = {
  navigation: Paperplane,
  reading: FileOutline,
  management: Email
}

export interface ShortcutsPanelProps {
  /**
   * Id of the description, for the dialog showing the panel; without it the
   * page around says what the shortcuts do
   */
  descriptionId?: string
  /** Id of the heading naming the table */
  labelledBy: string
}

/**
 * The keyboard shortcuts and the switch turning them off (WCAG 2.1.4), in
 * the `?` dialog and in Settings > Keyboard shortcuts.
 */
export function ShortcutsPanel({
  descriptionId,
  labelledBy
}: ShortcutsPanelProps): ReactElement {
  const { t } = useI18n()
  const [isEnabled, setEnabled] = useShortcutsEnabled()
  const [isHoverOn, setHoverOn] = useHoverShortcuts()
  const saveSetting = useSaveShortcutSetting()
  // Shown at once, saved on the account for the user's other browsers;
  // back to the previous value if the server refuses it, unless changed
  // again meanwhile
  const changeEnabled = (next: boolean): void => {
    setEnabled(next)
    saveSetting?.(SHORTCUTS_SETTING_KEY, next, () => {
      if (readShortcutsEnabled() === next) setEnabled(!next)
    })
  }
  const changeHover = (next: boolean): void => {
    setHoverOn(next)
    saveSetting?.(HOVER_SHORTCUTS_SETTING_KEY, next, () => {
      if (hoverShortcutsPreference.read() === next) setHoverOn(!next)
    })
  }
  const composerTitleId = useId()
  const modifier = modifierKeyName(navigator.userAgent)
  // As tmail-flutter: one tab per category
  const [category, setCategory] = useState<ShortcutCategory>('navigation')

  return (
    <>
      {descriptionId === undefined ? null : (
        <div id={descriptionId}>
          <SecondaryText variant="body2" component="p" className="u-mb-1">
            {t('shortcuts.description')}
          </SecondaryText>
        </div>
      )}
      <SettingsSwitchRow
        title={t('shortcuts.enable')}
        isChecked={isEnabled}
        onChange={changeEnabled}
        endWidth={SHORTCUTS_WIDTH}
        data-testid="shortcuts-enabled-switch"
      />
      <SettingsSwitchRow
        title={t('shortcuts.hoverEnable')}
        description={t('shortcuts.hoverDescription')}
        isChecked={isHoverOn}
        // Nothing to act on the hovered row without the shortcuts
        isDisabled={!isEnabled}
        onChange={changeHover}
        endWidth={SHORTCUTS_WIDTH}
        data-testid="shortcuts-hover-switch"
      />
      <Box className="u-mt-1">
        <CategoryTabs
          tabs={SHORTCUT_CATEGORIES.map(tab => ({
            id: tab.id,
            label: t(tab.label),
            shortLabel: t(tab.shortLabel),
            icon: CATEGORY_ICONS[tab.id]
          }))}
          value={category}
          onChange={id => {
            setCategory(id as ShortcutCategory)
          }}
          label={t('shortcuts.categories.label')}
          barWidth={SHORTCUTS_WIDTH}
          data-testid="shortcuts-categories"
        >
          <ShortcutList
            labelledBy={labelledBy}
            actionHeader={t('shortcuts.action')}
            keyHeader={t('shortcuts.key')}
            orLabel={t('shortcuts.or')}
            rows={SHORTCUTS.filter(
              shortcut => shortcut.category === category
            ).map(shortcut => ({
              keys: shortcut.keys ?? shortcut.key,
              alternatives: (shortcut.alternatives ?? []).map(
                alternative => alternative.keys
              ),
              label: t(shortcut.label)
            }))}
          />
        </CategoryTabs>
      </Box>
      <SettingsSubheading id={composerTitleId} component="h3">
        {t('shortcuts.composerTitle')}
      </SettingsSubheading>
      <ShortcutList
        labelledBy={composerTitleId}
        actionHeader={t('shortcuts.action')}
        keyHeader={t('shortcuts.key')}
        orLabel={t('shortcuts.or')}
        rows={COMPOSER_SHORTCUTS.map(shortcut => ({
          keys: shortcut.keys.replace('Mod', modifier),
          label: t(shortcut.label)
        }))}
      />
    </>
  )
}
