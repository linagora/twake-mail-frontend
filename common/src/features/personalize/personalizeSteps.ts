import { createLocalPreference } from '@common/features/settings/localPreference'

/** The steps the user went through, as a JSON list, in this browser */
export const PERSONALIZED_STORAGE_KEY = 'twake-mail.personalized'

export function parseSeenSteps(raw: string | null): string[] {
  if (raw === null) return []
  try {
    const list: unknown = JSON.parse(raw)
    return Array.isArray(list)
      ? list.filter((id): id is string => typeof id === 'string')
      : []
  } catch {
    return []
  }
}

export const seenStepsPreference = createLocalPreference<string[]>({
  key: PERSONALIZED_STORAGE_KEY,
  parse: parseSeenSteps,
  serialize: JSON.stringify
})
