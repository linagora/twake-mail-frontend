import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactElement,
  type ReactNode
} from 'react'

import { useNotify } from '@common/features/notifications/NotificationsProvider'
import {
  canChangeServerSetting,
  HOVER_SHORTCUTS_SETTING_KEY,
  serverSettingsKeys,
  SHORTCUTS_SETTING_KEY,
  updateServerSetting,
  useServerSettings
} from '@common/features/settings/serverSettings'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import {
  hoverShortcutsPreference,
  readShortcutsEnabled,
  writeShortcutsEnabled
} from './shortcutsSetting'

export type ShortcutSettingKey =
  typeof SHORTCUTS_SETTING_KEY | typeof HOVER_SHORTCUTS_SETTING_KEY

/**
 * Saves a switch of the shortcuts on the account, when the server keeps it
 * and lets the user change it; `revert` puts back the previous value of
 * this browser when the server refuses it
 */
export type SaveShortcutSetting = (
  key: ShortcutSettingKey,
  isEnabled: boolean,
  revert: () => void
) => void

const SaveShortcutSettingContext = createContext<SaveShortcutSetting | null>(
  null
)

/** A boolean setting of the account, null when it says nothing */
function toBoolean(value: string | undefined): boolean | null {
  if (value === 'true') return true
  if (value === 'false') return false
  return null
}

/**
 * The switches of the shortcuts follow the account (`shortcuts.enabled`,
 * `shortcuts.hover.enabled` of the server settings) once read, for every
 * browser of the user; this browser keeps a copy, for the first keys
 * before the settings are read and when the server keeps none. An account
 * saying nothing leaves the copy as it is: the shortcuts on, the hovered
 * row off, unless the user chose otherwise in this browser.
 */
export function ServerShortcutsSettings({
  children
}: {
  children: ReactNode
}): ReactElement {
  const { t } = useI18n()
  const client = useJmapClient()
  const queryClient = useQueryClient()
  const { ownAccountId, session } = useJmapSession()
  const { notify } = useNotify()
  const { settings, isRead } = useServerSettings()
  const serverEnabled = isRead
    ? toBoolean(settings?.[SHORTCUTS_SETTING_KEY])
    : null
  const serverHover = isRead
    ? toBoolean(settings?.[HOVER_SHORTCUTS_SETTING_KEY])
    : null

  // The switches being saved, with the saves in flight: the user's choice
  // is newer than what the server says, which comes back once saved
  const saving = useRef(new Map<ShortcutSettingKey, number>())

  // Only when the server says something new
  useEffect(() => {
    if (
      serverEnabled !== null &&
      (saving.current.get(SHORTCUTS_SETTING_KEY) ?? 0) === 0 &&
      serverEnabled !== readShortcutsEnabled()
    ) {
      writeShortcutsEnabled(serverEnabled)
    }
  }, [serverEnabled])
  useEffect(() => {
    if (
      serverHover !== null &&
      (saving.current.get(HOVER_SHORTCUTS_SETTING_KEY) ?? 0) === 0 &&
      serverHover !== hoverShortcutsPreference.read()
    ) {
      hoverShortcutsPreference.write(serverHover)
    }
  }, [serverHover])

  const save = useCallback<SaveShortcutSetting>(
    (key, isEnabled, revert) => {
      if (!canChangeServerSetting(session, key)) return
      const pending = saving.current
      pending.set(key, (pending.get(key) ?? 0) + 1)
      updateServerSetting(client, ownAccountId, key, String(isEnabled))
        .then(async isSaved => {
          if (!isSaved) throw new Error(`Settings/set refused ${key}`)
          await queryClient.invalidateQueries({
            queryKey: serverSettingsKeys.all(ownAccountId)
          })
        })
        .catch((error: unknown) => {
          console.error('[shortcuts] Cannot save the setting', error)
          revert()
          notify({
            message: t('common.errorOccurredShort'),
            severity: 'error'
          })
        })
        .finally(() => {
          pending.set(key, (pending.get(key) ?? 1) - 1)
        })
    },
    [client, notify, ownAccountId, queryClient, session, t]
  )

  return (
    <SaveShortcutSettingContext.Provider value={save}>
      {children}
    </SaveShortcutSettingContext.Provider>
  )
}

/**
 * Saves a switch of the shortcuts on the account; nothing outside a
 * `ServerShortcutsSettings` (this browser only)
 */
export function useSaveShortcutSetting(): SaveShortcutSetting | null {
  return useContext(SaveShortcutSettingContext)
}
