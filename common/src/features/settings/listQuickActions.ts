import { useMemo } from 'react'

import { useServerSettings } from './serverSettings'

/**
 * The buttons a row of the email list shows on hover, before "More" (not in
 * tmail-flutter): an account setting, the ids in their order, separated by
 * commas (`"toggle-seen,archive,remove"`), empty for none
 */
export const LIST_QUICK_ACTIONS_SETTING_KEY = 'list.quick-actions'

/** The actions the user picks from, in the order the settings offer them */
export const LIST_QUICK_ACTION_IDS = [
  'open-in-new-tab',
  'toggle-seen',
  'toggle-star',
  'archive',
  'move',
  'remove',
  'spam',
  'label-as'
] as const

export type ListQuickActionId = (typeof LIST_QUICK_ACTION_IDS)[number]

/** "More" always follows them */
export const MAX_LIST_QUICK_ACTIONS = 4

/** Without a choice of the user: the buttons the list had before */
export const DEFAULT_LIST_QUICK_ACTIONS: readonly ListQuickActionId[] = [
  'open-in-new-tab',
  'toggle-seen',
  'move',
  'remove'
]

export function isListQuickActionId(value: string): value is ListQuickActionId {
  return (LIST_QUICK_ACTION_IDS as readonly string[]).includes(value)
}

/**
 * The stored value, read leniently: an unknown id (another version of the
 * app) and a repeated one are skipped, the first 4 kept; never stored, the
 * defaults
 */
export function parseListQuickActions(
  raw: string | undefined
): readonly ListQuickActionId[] {
  if (raw === undefined) return DEFAULT_LIST_QUICK_ACTIONS
  const ids: ListQuickActionId[] = []
  for (const part of raw.split(',')) {
    const id = part.trim()
    if (isListQuickActionId(id) && !ids.includes(id)) ids.push(id)
  }
  return ids.slice(0, MAX_LIST_QUICK_ACTIONS)
}

/**
 * The value to store for `ids`. The ids of `previous` this version does
 * not know (written by a newer one) stay after them, rather than being
 * lost as soon as this version writes the setting back
 */
export function serializeListQuickActions(
  ids: readonly ListQuickActionId[],
  previous?: string
): string {
  const unknown = (previous ?? '')
    .split(',')
    .map(part => part.trim())
    .filter(id => id !== '' && !isListQuickActionId(id))
  return [...ids.slice(0, MAX_LIST_QUICK_ACTIONS), ...new Set(unknown)].join(
    ','
  )
}

/**
 * The quick actions of the user; the defaults while the settings load, or
 * when the server keeps none
 */
export function useListQuickActions(): readonly ListQuickActionId[] {
  const { settings } = useServerSettings()
  const raw = settings?.[LIST_QUICK_ACTIONS_SETTING_KEY]
  return useMemo(() => parseListQuickActions(raw), [raw])
}
