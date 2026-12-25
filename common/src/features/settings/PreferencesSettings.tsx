import {
  Assistant,
  BugReport,
  CloudPlusOutlined,
  DeviceLaptop,
  Discuss,
  EmailNotification,
  Eye,
  FlagOutlined,
  Hand,
  Image,
  LabelOutlined,
  Team,
  WarningCircle
} from '@linagora/twake-icons'
import { useQueryClient } from '@tanstack/react-query'
import { LINAGORA_CAPABILITIES } from '@linagora/jmap-client-ts/linagora'
import { useState, type ReactElement } from 'react'

import { LabelImportantOutlineIcon } from '@/ds/SettingsIcons/SettingsIcons'
import {
  SettingsChoiceOption,
  SettingsOptionGroup,
  type SettingsOptionLink
} from '@/ds/SettingsOption/SettingsOption'

import { useAppConfig } from '@common/config/AppConfigProvider'
import { hasAiCapability } from '@common/features/ai/aiNeedsAction'
import { useDriveSdk } from '@common/features/drive/useDrivePicker'
import { useLabelVisibility } from '@common/features/labels/labelVisibility'
import { isTeamMailbox } from '@common/features/mailbox/mailboxTree'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { scribeEndpoint } from '@common/features/scribe/scribe'
import { useScribePreference } from '@common/features/scribe/scribePreference'
import { useSentryReporting } from '@common/features/sentry/useSentryReporting'
import { useI18n, type TranslationKey } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { PreferenceOption } from './PreferenceOption'
import { ListQuickActionsSetting } from './ListQuickActionsSetting'
import {
  LIST_QUICK_ACTIONS_SETTING_KEY,
  parseListQuickActions,
  serializeListQuickActions
} from './listQuickActions'
import type { SettingsSection } from './sections'
import { useAccessibilityPreference } from './accessibilityPreference'
import { SettingsSectionLayout } from './SettingsSectionLayout'
import {
  canChangeServerSetting,
  AI_LABEL_CATEGORIZATION_KEY,
  isAlwaysRequestingReadReceipts,
  isLabelCategorizationOn,
  isSendingAnonymouslyAsTeam,
  isShowingRemoteImages,
  isShowingSenderPriority,
  REMOTE_IMAGES_SETTING_KEY,
  serverSettingsKeys,
  TEAM_MAILBOX_ANONYMOUS_SETTING_KEY,
  type ServerSettingKey,
  updateServerSetting,
  useServerSettings
} from './serverSettings'
import { useDriveAttachmentPreference } from './driveAttachmentPreference'
import { useReadBackgroundPreference } from './readBackgroundPreference'
import { useSpamReportPreference } from './spamReportPreference'
import { useSplitViewPreference } from './splitViewPreference'
import {
  THEME_PREFERENCES,
  THEME_SETTING_KEY,
  type ThemePreference,
  useThemePreference
} from './themePreference'
import { useThreadPreference } from './threadPreference'

const THEME_LABELS: Record<ThemePreference, TranslationKey> = {
  light: 'settings.preferences.themeLight',
  dark: 'settings.preferences.themeDark',
  auto: 'settings.preferences.themeAuto'
}

export interface PreferencesSettingsProps {
  section: SettingsSection
}

/**
 * Settings > Preferences, as tmail-flutter: the read receipts asked for
 * every message, the important flag set by senders, the remote images
 * shown without asking (not in tmail-flutter) and the error reports
 * (settings of the account on the server, when it keeps them; the reports
 * only when error reporting is configured), the conversation view, the
 * list beside the open email on desktops (not in tmail-flutter), the
 * spam report, the AI assistant, the labels and the Drive button of the
 * composer (kept in this browser), and, with the AI capability, the label
 * categorisation (setting of the account). Then the accessibility mode
 * (kept in this browser, not in tmail-flutter). First of all, the theme
 * (`appearance.theme` of the account, not in tmail-flutter), when the
 * server lets it change. The switches are grouped as the Figma's
 * Preferences: privacy, inbox, smart features, writing, accessibility.
 * The AI options say what they send to the AI service, and link to the
 * privacy notice of the deployment when it has one (`PRIVACY_NOTICE_URL`).
 */
export function PreferencesSettings({
  section
}: PreferencesSettingsProps): ReactElement {
  const { t } = useI18n()
  const client = useJmapClient()
  const queryClient = useQueryClient()
  const { accountId, session } = useJmapSession()
  const { notify } = useNotify()
  const threadPreference = useThreadPreference()
  const splitView = useSplitViewPreference()
  const readBackground = useReadBackgroundPreference()
  const spamReport = useSpamReportPreference()
  const driveAttachment = useDriveAttachmentPreference()
  const accessibility = useAccessibilityPreference()
  // Without a Drive for the user there is no button to show or hide
  const hasDrive = useDriveSdk() !== null
  const [isLabelVisible, setLabelVisible] = useLabelVisibility()
  const hasLabels = LINAGORA_CAPABILITIES.labels in session.capabilities
  const [isScribeOn, setScribeOn] = useScribePreference()
  const hasScribe = scribeEndpoint(session, accountId) !== null
  const { settings: savedSettings } = useServerSettings()
  // The values being saved show at once, not the previous ones until the
  // server answers (the switch went back, then forth: it blinked); the
  // switches stay enabled meanwhile (greyed, the whole row blinked)
  const [pending, setPending] = useState<Readonly<Record<string, string>>>({})
  const settings =
    savedSettings === null ? null : { ...savedSettings, ...pending }
  const errorReporting = useSentryReporting()
  const theme = useThemePreference()
  // Offered to the users who can send as a team mailbox
  const { data: mailboxes = [] } = useMailboxes()
  const hasTeamMailboxes = mailboxes.some(isTeamMailbox)
  const [saving, setSaving] = useState<ServerSettingKey | null>(null)
  const privacyNoticeUrl = useAppConfig()?.privacyNoticeUrl ?? null
  const privacyNoticeLabel = t('settings.preferences.aiPrivacyNotice')
  const aiPrivacyNotice = (testId: string): SettingsOptionLink | null =>
    privacyNoticeUrl === null
      ? null
      : {
          href: privacyNoticeUrl,
          label: privacyNoticeLabel,
          accessibleName: `${privacyNoticeLabel} (${t('common.opensInNewTab')})`,
          'data-testid': testId
        }

  const changeServerSetting = (
    key: ServerSettingKey,
    value: string,
    onRefused?: () => void
  ): void => {
    setSaving(key)
    setPending(current => ({ ...current, [key]: value }))
    updateServerSetting(client, accountId, key, value)
      .then(async isSaved => {
        if (!isSaved) throw new Error(`Settings/set refused ${key}`)
        await queryClient.invalidateQueries({
          queryKey: serverSettingsKeys.all(accountId)
        })
      })
      .catch((error: unknown) => {
        console.error('[settings] Cannot change a preference', error)
        onRefused?.()
        notify({ message: t('common.errorOccurredShort'), severity: 'error' })
      })
      .finally(() => {
        setSaving(null)
        // Read again, or refused: the server's value from now on, unless
        // the user changed it again meanwhile
        setPending(current => {
          if (current[key] !== value) return current
          const { [key]: _saved, ...others } = current
          return others
        })
      })
  }

  const serverOption = (key: ServerSettingKey): boolean =>
    settings !== null && canChangeServerSetting(session, key)

  // Shown at once; back to the previous theme if the server refuses it
  const changeTheme = (next: ThemePreference): void => {
    const previous = theme.preference
    if (next === previous) return
    theme.setPreference(next)
    changeServerSetting(THEME_SETTING_KEY, next, () => {
      theme.setPreference(previous)
    })
  }

  const hasReadReceipts = serverOption('read.receipts.always')
  const hasRemoteImages = serverOption(REMOTE_IMAGES_SETTING_KEY)
  const hasErrorReporting =
    errorReporting.isConfigured && errorReporting.canChoose
  const hasLabelCategorization =
    serverOption(AI_LABEL_CATEGORIZATION_KEY) &&
    hasAiCapability(session, accountId)

  return (
    <SettingsSectionLayout section={section}>
      {serverOption(THEME_SETTING_KEY) ? (
        <SettingsChoiceOption
          title={t('settings.preferences.theme')}
          description={t('settings.preferences.themeDescription')}
          value={theme.preference}
          choices={THEME_PREFERENCES.map(value => ({
            value,
            label: t(THEME_LABELS[value])
          }))}
          isDisabled={saving === THEME_SETTING_KEY}
          onChange={changeTheme}
          data-testid="theme-setting"
        />
      ) : null}
      {hasReadReceipts || hasRemoteImages || hasErrorReporting ? (
        <SettingsOptionGroup title={t('settings.preferences.groups.privacy')}>
          {hasReadReceipts && settings !== null ? (
            <PreferenceOption
              description={t('settings.preferences.readReceiptsDescription')}
              toggleLabel={t('settings.preferences.readReceiptsToggle')}
              isChecked={isAlwaysRequestingReadReceipts(settings)}
              onChange={isOn => {
                changeServerSetting('read.receipts.always', String(isOn))
              }}
              icon={Eye}
              data-testid="read-receipts-setting-toggle"
            />
          ) : null}
          {hasRemoteImages && settings !== null ? (
            <PreferenceOption
              description={t('settings.preferences.remoteImagesDescription')}
              toggleLabel={t('settings.preferences.remoteImagesToggle')}
              // "Block remote images", kept in "Show remote images": a
              // value the user chose before stays
              isChecked={!isShowingRemoteImages(settings)}
              onChange={isBlocking => {
                changeServerSetting(
                  REMOTE_IMAGES_SETTING_KEY,
                  String(!isBlocking)
                )
              }}
              icon={Image}
              data-testid="remote-images-setting-toggle"
            />
          ) : null}
          {hasErrorReporting ? (
            <PreferenceOption
              description={t('settings.preferences.errorReportingDescription')}
              toggleLabel={t('settings.preferences.errorReportingToggle')}
              isChecked={errorReporting.isOptedIn}
              onChange={isOn => {
                changeServerSetting('sentry.user-opt-in', String(isOn))
              }}
              icon={BugReport}
              data-testid="error-reporting-setting-toggle"
            />
          ) : null}
        </SettingsOptionGroup>
      ) : null}
      {hasTeamMailboxes &&
      serverOption(TEAM_MAILBOX_ANONYMOUS_SETTING_KEY) &&
      settings !== null ? (
        <SettingsOptionGroup
          title={t('settings.preferences.groups.teamMailboxes')}
        >
          <PreferenceOption
            description={t('settings.preferences.anonymousTeamDescription')}
            toggleLabel={t('settings.preferences.anonymousTeamToggle')}
            isChecked={isSendingAnonymouslyAsTeam(settings)}
            onChange={isOn => {
              changeServerSetting(
                TEAM_MAILBOX_ANONYMOUS_SETTING_KEY,
                String(isOn)
              )
            }}
            icon={Team}
            data-testid="anonymous-team-setting-toggle"
          />
        </SettingsOptionGroup>
      ) : null}
      <SettingsOptionGroup title={t('settings.preferences.groups.inbox')}>
        <PreferenceOption
          description={t('settings.preferences.threadDescription')}
          toggleLabel={t('settings.preferences.threadToggle')}
          isChecked={threadPreference.isEnabled}
          onChange={threadPreference.setEnabled}
          icon={Discuss}
          data-testid="thread-setting-toggle"
        />
        <PreferenceOption
          description={t('settings.preferences.splitViewDescription')}
          toggleLabel={t('settings.preferences.splitViewToggle')}
          isChecked={splitView.isEnabled}
          onChange={splitView.setEnabled}
          icon={DeviceLaptop}
          data-testid="split-view-setting-toggle"
        />
        {hasLabels ? (
          <PreferenceOption
            description={t('settings.preferences.labelsDescription')}
            toggleLabel={t('settings.preferences.labelsToggle')}
            isChecked={isLabelVisible}
            onChange={setLabelVisible}
            icon={LabelOutlined}
            data-testid="label-visibility-setting-toggle"
          />
        ) : null}
        {serverOption('display.sender.priority') && settings !== null ? (
          <PreferenceOption
            description={t('settings.preferences.senderPriorityDescription')}
            toggleLabel={t('settings.preferences.senderPriorityToggle')}
            isChecked={isShowingSenderPriority(settings)}
            onChange={isOn => {
              changeServerSetting('display.sender.priority', String(isOn))
            }}
            icon={FlagOutlined}
            data-testid="sender-priority-setting-toggle"
          />
        ) : null}
        <PreferenceOption
          description={t('settings.preferences.spamReportsDescription')}
          toggleLabel={t('settings.preferences.spamReportsToggle')}
          isChecked={spamReport.isEnabled}
          onChange={spamReport.setEnabled}
          icon={WarningCircle}
          data-testid="spam-report-setting-toggle"
        />
      </SettingsOptionGroup>
      <SettingsOptionGroup title={t('settings.preferences.groups.messageList')}>
        <PreferenceOption
          description={t('settings.preferences.highlightUnreadDescription')}
          toggleLabel={t('settings.preferences.highlightUnreadToggle')}
          isChecked={readBackground.isEnabled}
          onChange={readBackground.setEnabled}
          icon={EmailNotification}
          data-testid="highlight-unread-setting-toggle"
        />
      </SettingsOptionGroup>
      {serverOption(LIST_QUICK_ACTIONS_SETTING_KEY) && settings !== null ? (
        <ListQuickActionsSetting
          value={parseListQuickActions(
            settings[LIST_QUICK_ACTIONS_SETTING_KEY]
          )}
          onChange={ids => {
            changeServerSetting(
              LIST_QUICK_ACTIONS_SETTING_KEY,
              serializeListQuickActions(
                ids,
                settings[LIST_QUICK_ACTIONS_SETTING_KEY]
              )
            )
          }}
        />
      ) : null}
      {hasScribe || hasLabelCategorization ? (
        <SettingsOptionGroup
          title={t('settings.preferences.groups.smartFeatures')}
        >
          {hasScribe ? (
            <PreferenceOption
              description={t('settings.preferences.aiScribeDescription')}
              toggleLabel={t('settings.preferences.aiScribeToggle')}
              isChecked={isScribeOn}
              onChange={setScribeOn}
              icon={Assistant}
              link={aiPrivacyNotice('ai-scribe-privacy-notice-link')}
              data-testid="ai-scribe-setting-toggle"
            />
          ) : null}
          {hasLabelCategorization && settings !== null ? (
            <PreferenceOption
              description={t(
                'settings.preferences.aiLabelCategorizationDescription'
              )}
              toggleLabel={t(
                'settings.preferences.aiLabelCategorizationToggle'
              )}
              isChecked={isLabelCategorizationOn(settings)}
              onChange={isOn => {
                changeServerSetting(AI_LABEL_CATEGORIZATION_KEY, String(isOn))
              }}
              icon={LabelImportantOutlineIcon}
              link={aiPrivacyNotice(
                'ai-label-categorization-privacy-notice-link'
              )}
              data-testid="ai-label-categorization-setting-toggle"
            />
          ) : null}
        </SettingsOptionGroup>
      ) : null}
      {hasDrive ? (
        <SettingsOptionGroup title={t('settings.preferences.groups.writing')}>
          <PreferenceOption
            description={t('settings.preferences.driveAttachmentDescription')}
            toggleLabel={t('settings.preferences.driveAttachmentToggle')}
            isChecked={driveAttachment.isEnabled}
            onChange={driveAttachment.setEnabled}
            icon={CloudPlusOutlined}
            data-testid="drive-attachment-setting-toggle"
          />
        </SettingsOptionGroup>
      ) : null}
      <SettingsOptionGroup title={t('settings.preferences.accessibility')}>
        <PreferenceOption
          description={t('settings.preferences.accessibilityDescription')}
          toggleLabel={t('settings.preferences.accessibilityToggle')}
          isChecked={accessibility.isEnabled}
          onChange={accessibility.setEnabled}
          icon={Hand}
          data-testid="accessibility-setting-toggle"
        />
      </SettingsOptionGroup>
    </SettingsSectionLayout>
  )
}
