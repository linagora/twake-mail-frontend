import { createLocalPreference } from '@common/features/settings/localPreference'

/** Whether the user folded the assistant card, kept in this browser */
export const ASSISTANT_COLLAPSED_STORAGE_KEY =
  'twake-mail.search-assistant.collapsed'

export const assistantCollapsedPreference = createLocalPreference<boolean>({
  key: ASSISTANT_COLLAPSED_STORAGE_KEY,
  parse: raw => raw === 'true',
  serialize: String
})
