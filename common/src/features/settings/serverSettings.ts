import { queryOptions, useQuery } from '@tanstack/react-query'
import type { JmapClient, Session } from '@linagora/jmap-client-ts'
import {
  LINAGORA_CAPABILITIES,
  type KnownSettingKey,
  type SettingsCapability
} from '@linagora/jmap-client-ts/linagora'

import type { QueryOptionsFor } from '@common/app/queryOptionsTypes'
import { isSingletonUpdated } from '@common/jmap/isSingletonUpdated'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

/**
 * The settings of the account the client reads or writes: the ones the
 * library knows, and the ones of tmail-flutter it does not list yet
 */
export type ServerSettingKey =
  | KnownSettingKey
  | 'list.quick-actions'
  | 'sentry.user-opt-in'
  | typeof REMOTE_IMAGES_SETTING_KEY
  | typeof TEAM_MAILBOX_ANONYMOUS_SETTING_KEY
  | typeof SHORTCUTS_SETTING_KEY
  | typeof HOVER_SHORTCUTS_SETTING_KEY

/**
 * Whether the remote content of every email shows without asking ("Block
 * remote images" is its opposite; not in tmail-flutter, which always shows
 * them)
 */
export const REMOTE_IMAGES_SETTING_KEY = 'display.remote.images'

/**
 * Whether the messages sent from a team mailbox leave out the `Sender`
 * header naming the user (not in tmail-flutter): the composer starts with
 * "Send anonymously" on
 */
export const TEAM_MAILBOX_ANONYMOUS_SETTING_KEY =
  'team-mailbox.send.anonymously'

/**
 * Whether the single-key shortcuts are on (not in tmail-flutter): the
 * switch of Settings > Keyboard shortcuts, for every browser of the user
 */
export const SHORTCUTS_SETTING_KEY = 'shortcuts.enabled'

/**
 * Whether the shortcuts of the email list act on the row under the mouse
 * pointer ("Shortcuts on the hovered row", not in tmail-flutter)
 */
export const HOVER_SHORTCUTS_SETTING_KEY = 'shortcuts.hover.enabled'

/** The settings of the account kept by the server (Linagora `Settings`) */
export type ServerSettings = Readonly<Record<string, string>>

export type ServerSettingsKey = readonly ['settings', string, 'server']

export const serverSettingsKeys = {
  all: (accountId: string): readonly ['settings', string] => [
    'settings',
    accountId
  ],
  server: (accountId: string): ServerSettingsKey => [
    ...serverSettingsKeys.all(accountId),
    'server'
  ]
}

/** The `Settings` singleton of the account (`Settings/get`) */
export function serverSettingsQueryOptions(
  client: JmapClient,
  accountId: string
): QueryOptionsFor<ServerSettings, ServerSettingsKey> {
  return queryOptions({
    queryKey: serverSettingsKeys.server(accountId),
    queryFn: async ({ signal }) => {
      const response = await client.call(
        'Settings/get',
        { accountId, ids: null },
        { signal }
      )
      return response.list[0]?.settings ?? {}
    },
    staleTime: 5 * 60_000
  })
}

/** A boolean setting: its values are strings, `"true"` is the only true */
export function readBooleanSetting(
  settings: ServerSettings,
  key: ServerSettingKey,
  fallback: boolean
): boolean {
  const value = settings[key]
  return value === undefined ? fallback : value === 'true'
}

export interface ServerSettingsState {
  /** Null while loading; empty when the server has none (no capability) */
  settings: ServerSettings | null
  /** Read, failed, or not offered: what to use is known */
  isSettled: boolean
  /**
   * The settings were read from the server (not failed, not unsupported);
   * a read again that fails keeps the ones read last
   */
  isRead: boolean
}

/**
 * The server settings of the user's own account, when the server offers
 * them: the ones of the user, even in a mailbox delegated to them
 */
export function useServerSettings(): ServerSettingsState {
  const client = useJmapClient()
  const { ownAccountId, session } = useJmapSession()
  const isOffered = LINAGORA_CAPABILITIES.settings in session.capabilities
  const query = useQuery({
    ...serverSettingsQueryOptions(client, ownAccountId),
    enabled: isOffered
  })
  if (query.data !== undefined) {
    return { settings: query.data, isSettled: true, isRead: true }
  }
  if (!isOffered || query.isError) {
    return { settings: {}, isSettled: true, isRead: false }
  }
  return { settings: null, isSettled: false, isRead: false }
}

/**
 * "Always request read receipts" (tmail-flutter `read.receipts.always`,
 * off by default): new messages start with "Request read receipt" on
 */
export function isAlwaysRequestingReadReceipts(
  settings: ServerSettings
): boolean {
  return readBooleanSetting(settings, 'read.receipts.always', false)
}

/**
 * "Display sender-set important flag" (tmail-flutter
 * `display.sender.priority`, on by default and when unreadable)
 */
export function isShowingSenderPriority(settings: ServerSettings): boolean {
  return readBooleanSetting(settings, 'display.sender.priority', true)
}

export const AI_LABEL_CATEGORIZATION_KEY: KnownSettingKey =
  'ai.label-categorization.enabled'

/**
 * "Label categorisation" (tmail-flutter `ai.label-categorization.enabled`,
 * off by default): the server labels the incoming emails, and the "Action
 * required" folder is offered
 */
export function isLabelCategorizationOn(settings: ServerSettings): boolean {
  return readBooleanSetting(settings, AI_LABEL_CATEGORIZATION_KEY, false)
}

/** Whether to mark the emails their sender set important */
export function useShowsSenderPriority(): boolean {
  const { settings } = useServerSettings()
  return isShowingSenderPriority(settings ?? {})
}

/**
 * "Always send anonymously as a team mailbox" (off by default): a message
 * sent from a team mailbox does not name the user in `Sender`
 */
export function isSendingAnonymouslyAsTeam(settings: ServerSettings): boolean {
  return readBooleanSetting(settings, TEAM_MAILBOX_ANONYMOUS_SETTING_KEY, false)
}

/** Remote images show unless the user chose to block them */
export function isShowingRemoteImages(settings: ServerSettings): boolean {
  return readBooleanSetting(settings, REMOTE_IMAGES_SETTING_KEY, true)
}

/**
 * Whether to show the remote content of every email without asking: the
 * default while the user's choice is unknown (not read yet, the read failed,
 * no settings on the server)
 */
export function useShowsRemoteImages(): boolean {
  const { settings } = useServerSettings()
  return isShowingRemoteImages(settings ?? {})
}

/**
 * "Error reporting" (tmail-flutter `sentry.user-opt-in`): the choice of the
 * user to send error reports, null while they have not made one
 */
export function readSentryUserOptIn(settings: ServerSettings): boolean | null {
  const value = settings['sentry.user-opt-in']
  if (value === 'true') return true
  if (value === 'false') return false
  return null
}

/**
 * Changes one setting of the account (`Settings/set`, a `settings/<key>`
 * patch); false when refused
 */
export async function updateServerSetting(
  client: JmapClient,
  accountId: string,
  key: ServerSettingKey,
  value: string
): Promise<boolean> {
  const response = await client.call('Settings/set', {
    accountId,
    update: { singleton: { [`settings/${key}`]: value } }
  })
  return isSingletonUpdated(response)
}

/** Whether the server keeps this setting and lets the user change it */
export function canChangeServerSetting(
  session: Session,
  key: ServerSettingKey
): boolean {
  const capability = session.capabilities[LINAGORA_CAPABILITIES.settings] as
    SettingsCapability | undefined
  if (!capability) return false
  return !(capability.readOnlyProperties ?? []).includes(key)
}
