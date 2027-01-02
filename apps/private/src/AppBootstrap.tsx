import {
  useCallback,
  useState,
  type ComponentType,
  type ReactElement
} from 'react'

import { WithoutTablets } from '@/ds/useScreenSize/useScreenSize'
import { connectSpaceOverlay } from '@linagora/twake-mui'
import { AppProviders } from '@common/app/AppProviders'
import { makeQueryClient } from '@common/app/queryClient'
import { useAppStart, type AppStartResult } from '@common/app/useAppStart'
import { FullPageLoader } from '@common/components/FullPageLoader'
import { SsoUnreachableScreen } from '@common/components/SsoUnreachableScreen'
import { completeConfig } from '@common/config/completeConfig'
import type { AppConfig } from '@common/config/config'
import { peekPendingLoginReturnTo } from '@common/features/auth/oidcAuth'
import { LoadingAnnouncer } from '@common/features/loading/LoadingAnnouncer'
import { reportOverlayRegion } from '@common/features/teamMailboxEmbed/spaceBridge'
import { parseTeamMailboxEmbedPath } from '@common/features/teamMailboxEmbed/teamMailboxEmbedPath'
import { findPreferredLanguage } from '@common/i18n/languages'
import { TeamMailboxLoadingScreen } from '@common/layout/TeamMailboxLoadingScreen'

import { App, type PageScreen, type TeamMailboxEmbedAppComponent } from './App'
import { loadScreen } from './loadScreen'
import type { TeamMailboxEmbed } from './TeamMailboxEmbedApp'

/**
 * The facade of a team mailbox the page is for: its path, or the login
 * callback of a login it started (the callback path is outside its base)
 */
function findTeamMailboxEmbed(config: AppConfig): TeamMailboxEmbed | null {
  const { pathname, href } = window.location
  const target = parseTeamMailboxEmbedPath(pathname)
  if (target !== null) return { target, callbackUrl: null }
  if (config.oidc === null) return null
  if (pathname !== new URL(config.oidc.redirectUri).pathname) return null
  const returnTo = peekPendingLoginReturnTo()
  const pending = returnTo === null ? null : parseTeamMailboxEmbedPath(returnTo)
  return pending === null
    ? null
    : { target: pending, callbackUrl: new URL(href) }
}

async function loadTeamMailboxEmbedApp(): Promise<TeamMailboxEmbedAppComponent> {
  const module = await import('./TeamMailboxEmbedApp')
  return module.TeamMailboxEmbedApp
}

async function loadWebmailRouter(): Promise<ComponentType> {
  const module = await import('./WebmailRouter')
  return module.WebmailRouter
}

/**
 * The screen of the page, each in its own chunk: the facade does not load the
 * webmail, nor the webmail the facade
 */
async function loadPageScreen(
  embed: TeamMailboxEmbed | null
): Promise<PageScreen> {
  if (embed !== null) {
    return {
      kind: 'embed',
      embed,
      app: await loadScreen(loadTeamMailboxEmbedApp)
    }
  }
  return { kind: 'webmail', app: await loadScreen(loadWebmailRouter) }
}

interface Started {
  config: AppConfig
  screen: PageScreen
}

export interface AppBootstrapProps {
  config: AppConfig
}

/**
 * Starts the app once the configuration is complete (`completeConfig`),
 * under providers that stay mounted from the first render: the "Loading"
 * live region of the page (and, on the facade of a team mailbox, its
 * loading screen) carries on through the sign-in and the JMAP session into
 * the app instead of starting over.
 */
export function AppBootstrap({ config }: AppBootstrapProps): ReactElement {
  const [queryClient] = useState(makeQueryClient)
  const [lang] = useState(() =>
    findPreferredLanguage(config.defaultLanguage, config.allowedLanguages)
  )
  const [embed] = useState(() => findTeamMailboxEmbed(config))
  // Framed by TwakeSpace, the composer and the dialogs go onto its page
  const [overlay] = useState(() =>
    embed === null ? null : connectSpaceOverlay(reportOverlayRegion)
  )
  // The chunk of the screen downloads while the configuration completes, and
  // nothing suspends once the app renders
  const start = useCallback(async (): Promise<AppStartResult<Started>> => {
    const [result, screen] = await Promise.all([
      completeConfig(config),
      loadPageScreen(embed)
    ])
    return result.ok
      ? { ok: true, value: { config: result.value, screen } }
      : result
  }, [config, embed])
  const { started, failure, retry } = useAppStart(start)

  const app =
    started === null ? null : (
      <App config={started.config} screen={started.screen} />
    )
  const loading = failure ? (
    <SsoUnreachableScreen reason={failure} onRetry={retry} />
  ) : embed === null ? (
    <FullPageLoader />
  ) : (
    <TeamMailboxLoadingScreen />
  )
  const page = (
    <AppProviders
      lang={lang}
      allowedLanguages={config.allowedLanguages}
      queryClient={queryClient}
      debug={config.debug}
      overlay={overlay}
    >
      <LoadingAnnouncer>{app ?? loading}</LoadingAnnouncer>
    </AppProviders>
  )
  if (embed === null) return page
  // The facade is a desktop from 600 px: its frame is narrower than the
  // screen of TwakeSpace, where a tablet layout would surprise.
  return <WithoutTablets>{page}</WithoutTablets>
}
