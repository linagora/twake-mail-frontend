import { Pen } from '@linagora/twake-icons'
import { Box, Layout } from '@linagora/twake-mui'
import { useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Outlet, useLocation, useMatch } from 'react-router'

import { FlatContent, FlatMain } from '@/ds/FlatPanes/FlatPanes'
import { FloatingActionButton } from '@/ds/FloatingActionButton/FloatingActionButton'
import {
  ResizableList,
  SplitOnDesktop,
  useIsSplitLayout
} from '@/ds/ListDetailLayout/ListDetailLayout'
import { SCRIPT_FOCUS_TARGET } from '@/ds/FocusIndicator/focusIndicator'
import { SearchRow } from '@/ds/SearchRow/SearchRow'
import { SkipLink } from '@/ds/SkipLink/SkipLink'
import { TouchTargets } from '@/ds/TouchTargets/TouchTargets'
import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import {
  ComposerProvider,
  useComposer
} from '@common/features/composer/ComposerProvider'
import { MailboxContextBanner } from '@common/features/delegation/MailboxContextBanner'
import { MailboxSwitcherButton } from '@common/features/delegation/MailboxSwitcherButton'
import { DelegatedAccessGuard } from '@common/features/delegation/DelegatedAccessGuard'
import { TeamViewGuard } from '@common/features/delegation/TeamViewGuard'
import { OfflineNotice } from '@common/features/network/OfflineNotice'
import { LoadingAnnouncer } from '@common/features/loading/LoadingAnnouncer'
import { LabelActionsProvider } from '@common/features/labels/LabelActionsProvider'
import {
  ListFilterProvider,
  useIsSelectingEmails
} from '@common/features/thread/ListFilterProvider'
import { InboxUnreadTitle } from '@common/features/mailbox/InboxUnreadTitle'
import { MailboxPickerProvider } from '@common/features/mailbox/MailboxPickerProvider'
import { FolderActionProgressProvider } from '@common/features/mailboxActions/FolderActionProgress'
import { FolderActionProgressBanner } from '@common/features/mailboxActions/FolderActionProgressBanner'
import { FolderActionsProvider } from '@common/features/mailboxActions/FolderActionsProvider'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import {
  isSettingsPath,
  SettingsExitProvider
} from '@common/features/settings/SettingsExitProvider'
import { SearchFiltersHeader } from '@common/features/search/SearchFiltersRow'
import { FeedbackWidget } from '@common/features/sentry/FeedbackWidget'
import { SentryReportingSync } from '@common/features/sentry/SentryReportingSync'
import { ServerLanguageSync } from '@common/features/settings/ServerLanguageSync'
import { ServerThemeSync } from '@common/features/settings/ServerThemeSync'
import { SettingsSidebar } from '@common/features/settings/SettingsSidebar'
import { listWidthPreference } from '@common/features/settings/listWidthPreference'
import { splitViewPreference } from '@common/features/settings/splitViewPreference'
import { ServerShortcutsSettings } from '@common/features/shortcuts/ServerShortcutsSettings'
import {
  ShortcutsProvider,
  useShortcuts
} from '@common/features/shortcuts/ShortcutsProvider'
import { QuotaBanner } from '@common/features/quota/QuotaBanner'
import {
  RecoveryBanner,
  RecoveryProvider
} from '@common/features/recovery/RecoveryProvider'
import { VacationBanner } from '@common/features/vacation/VacationBanner'
import { useAuthService } from '@common/features/auth/AuthProvider'
import { useDismissSplash } from '@common/app/splash'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import {
  PlatformProvider,
  usePlatformSdk,
  usePlatformStatus
} from '@common/features/platform/PlatformProvider'
import { useI18n } from '@common/i18n/useI18n'

import { AppHeader } from './AppHeader'
import { MailSidebar } from './MailSidebar'
import { MailSearchRow } from './MailSearchRow'
import { SettingsButton } from './SettingsButton'
import { useFocusMainOnNavigation } from './useFocusMainOnNavigation'
import { useLogout } from './useLogout'

/** The target of the skip link and of the focus after a navigation */
export const MAIN_CONTENT_ID = 'main-content'

/**
 * Frame of the signed-in pages: the platform bar of Twake Workplace (and
 * the bar of the mail below the desktop size), sidebar, and the routed
 * content.
 * Below the desktop size the sidebar is a drawer, closed as soon as the user
 * goes somewhere, and "New message" a floating button, hidden while an email
 * fills the screen. In the settings, a desktop shows their sections in
 * the sidebar. The keyboard shortcuts, the folder picker, the folder
 * actions and the composers work in all of it.
 */
export function AppLayout(): ReactElement {
  return (
    <MailProviders>
      <AppFrame />
    </MailProviders>
  )
}

function rememberListWidth(width: number): void {
  listWidthPreference.write(width)
}

/**
 * What the mail screens need around them: the Twake Workplace of the user
 * (its bar, the Drive picker of the composers), shortcuts, folder picker,
 * recovery, folder and label actions, composers, list filter, the list
 * beside the open email on desktops when the user chose it, and the width
 * of that list, which the user drags
 */
export function MailProviders({
  children
}: {
  children: ReactNode
}): ReactElement {
  const { t } = useI18n()
  const isSplitOnDesktop = splitViewPreference.useValue()
  const listWidth = listWidthPreference.useValue()
  return (
    <PlatformProvider>
      <ServerShortcutsSettings>
        <ShortcutsProvider>
          <MailboxPickerProvider>
            <RecoveryProvider>
              <FolderActionProgressProvider>
                <FolderActionsProvider>
                  <LabelActionsProvider>
                    <ComposerProvider>
                      <SettingsExitProvider>
                        <ListFilterProvider>
                          <SplitOnDesktop isEnabled={isSplitOnDesktop}>
                            <ResizableList
                              width={listWidth}
                              label={t('layout.resizeList')}
                              onResize={rememberListWidth}
                            >
                              <LoadingAnnouncer>{children}</LoadingAnnouncer>
                            </ResizableList>
                          </SplitOnDesktop>
                        </ListFilterProvider>
                      </SettingsExitProvider>
                    </ComposerProvider>
                  </LabelActionsProvider>
                </FolderActionsProvider>
              </FolderActionProgressProvider>
            </RecoveryProvider>
          </MailboxPickerProvider>
        </ShortcutsProvider>
      </ServerShortcutsSettings>
    </PlatformProvider>
  )
}

function AppFrame(): ReactElement {
  const { t } = useI18n()
  const { undoLast } = useNotify()
  const screenSize = useScreenSize()
  const isDesktop = screenSize === 'desktop'
  const location = useLocation()
  // The location the drawer was opened at: any navigation closes it
  const [drawerLocationKey, setDrawerLocationKey] = useState<string | null>(
    null
  )
  const isDrawerOpen = drawerLocationKey === location.key
  const isMailboxEmailOpen =
    useMatch('/mailbox/:mailboxId/email/:emailId/*') !== null
  const isSearchEmailOpen = useMatch('/search/email/:emailId/*') !== null
  const isSearchResults = useMatch('/search') !== null
  const isEmailOpen = isMailboxEmailOpen || isSearchEmailOpen
  const isSplit = useIsSplitLayout()
  const isSettings = isSettingsPath(location.pathname)
  // In basic mode, as tmail-flutter, the settings are behind the initial of
  // the user in the bar (`AccountMenu`) alone. After an SSO sign-in the gear
  // stays when the Workplace is out of reach, where users look for it
  const platformSdk = usePlatformSdk()
  const platformStatus = usePlatformStatus()
  const isBasicMode = useAuthService().mode !== 'oidc'
  const hasSettingsButton =
    platformSdk === null || platformStatus !== 'public' || !isBasicMode
  // As tmail-flutter, it makes way for the selection
  const isSelectingEmails = useIsSelectingEmails()
  const showComposeFab =
    !isDesktop &&
    !isSettings &&
    !isSelectingEmails &&
    // Nor on the search results, as tmail-flutter's search view
    !isSearchResults &&
    (!isEmailOpen || isSplit)

  // The list scrolls in it: the floating button folds while the user scrolls it
  const mainContentRef = useRef<HTMLDivElement>(null)

  const handleOpenFolders = (): void => {
    setDrawerLocationKey(location.key)
  }

  const handleCloseFolders = (): void => {
    setDrawerLocationKey(null)
  }

  const handleLogout = useLogout()
  const { openComposer } = useComposer()
  // Both "New message" buttons and the `c` shortcut
  const handleCompose = (): void => {
    openComposer()
  }

  useFocusMainOnNavigation(MAIN_CONTENT_ID)

  // The app is ready once its folders are there, or failed to come
  const mailboxes = useMailboxes()
  useDismissSplash(!mailboxes.isPending)

  useShortcuts({
    c: handleCompose,
    z: () => {
      undoLast()
    }
  })

  return (
    <Box className="u-flex u-flex-column u-h-100">
      <SkipLink
        label={t('app.skipToContent')}
        targetId={MAIN_CONTENT_ID}
        data-testid="skip-to-content"
      />
      <TouchTargets />
      <ServerLanguageSync />
      <ServerThemeSync />
      <InboxUnreadTitle />
      <TeamViewGuard />
      <DelegatedAccessGuard />
      <OfflineNotice />
      <SentryReportingSync />
      {/* The reply bar of an open email is at the bottom of the screen too */}
      <FeedbackWidget hasBottomAction={showComposeFab || isEmailOpen} />
      <AppHeader
        onOpenFolders={handleOpenFolders}
        isEmailFullScreen={isEmailOpen && !isSplit}
      />
      {/* The top bar is in the flow, not fixed over the layout: no room to
          reserve for it (docs/twake-mui-gaps.md) */}
      <Layout
        className="u-flex-auto u-ov-hidden"
        withTopBar={false}
        monoColumn={!isDesktop}
      >
        {isSettings && isDesktop ? (
          <SettingsSidebar onSignOut={handleLogout} />
        ) : (
          <MailSidebar
            isDrawerOpen={isDrawerOpen}
            onDrawerClose={handleCloseFolders}
            onCompose={handleCompose}
          />
        )}
        <FlatMain>
          {/* The search starts the page, level with the compose button */}
          {isDesktop && !isSettings ? (
            <SearchRow
              search={<MailSearchRow />}
              actions={
                <>
                  <MailboxSwitcherButton />
                  {hasSettingsButton ? <SettingsButton /> : null}
                </>
              }
              data-testid="search-row"
            />
          ) : null}
          {isDesktop && isSearchResults ? (
            <Box className="u-ph-1 u-pb-half">
              <SearchFiltersHeader />
            </Box>
          ) : null}
          <MailboxContextBanner />
          <VacationBanner />
          <RecoveryBanner />
          <FolderActionProgressBanner />
          <QuotaBanner />
          <FlatContent
            ref={mainContentRef}
            id={MAIN_CONTENT_ID}
            tabIndex={-1}
            {...SCRIPT_FOCUS_TARGET}
            data-testid="main-content"
          >
            <Outlet />
          </FlatContent>
        </FlatMain>
      </Layout>
      {showComposeFab ? (
        <FloatingActionButton
          label={t('sidebar.newMessage')}
          icon={Pen}
          follow={mainContentRef}
          onClick={handleCompose}
          data-testid="compose-email-button"
        />
      ) : null}
    </Box>
  )
}
