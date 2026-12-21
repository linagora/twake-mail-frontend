import { useCallback } from 'react'

import { createLocalPreference } from './localPreference'

/**
 * The "Highlight unread emails" preference (Settings > Preferences > Message
 * list, not in tmail-flutter): on a desktop, the read rows of the email list
 * take the `background.mail.read` background, the unread ones stay on the
 * paper (#1292). Off by default, kept in this browser.
 */
export const READ_BACKGROUND_PREFERENCE_STORAGE_KEY =
  'twake-mail.preferences.readBackground'

export const readBackgroundPreference = createLocalPreference<boolean>({
  key: READ_BACKGROUND_PREFERENCE_STORAGE_KEY,
  parse: raw => raw === 'true',
  serialize: String
})

export interface ReadBackgroundPreference {
  isEnabled: boolean
  setEnabled: (isEnabled: boolean) => void
}

export function useReadBackgroundPreference(): ReadBackgroundPreference {
  const isEnabled = readBackgroundPreference.useValue()
  const setEnabled = useCallback((value: boolean) => {
    readBackgroundPreference.write(value)
  }, [])
  return { isEnabled, setEnabled }
}
