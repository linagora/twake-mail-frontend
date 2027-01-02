import { useState, type ComponentType, type ReactElement } from 'react'

import { AppServices } from '@common/app/AppServices'
import type { AppConfig } from '@common/config/config'
import {
  connectToSpace,
  type SpaceBridge
} from '@common/features/teamMailboxEmbed/spaceBridge'

import type { LoadedScreen } from './loadScreen'
import { ScreenLoadFailed } from './ScreenLoadFailed'
import type {
  TeamMailboxEmbed,
  TeamMailboxEmbedAppProps
} from './TeamMailboxEmbedApp'

export type TeamMailboxEmbedAppComponent =
  ComponentType<TeamMailboxEmbedAppProps>

/**
 * What the page serves, with the chunk of its screen that `AppBootstrap`
 * loaded: no page loads the screens of the other
 */
export type PageScreen =
  | { kind: 'webmail'; app: LoadedScreen<ComponentType> }
  | {
      kind: 'embed'
      embed: TeamMailboxEmbed
      app: LoadedScreen<TeamMailboxEmbedAppComponent>
    }

export interface AppProps {
  config: AppConfig
  /** Decided by `AppBootstrap` before the configuration was complete */
  screen: PageScreen
}

/** The app, under the providers `AppBootstrap` mounts for the whole page */
export function App({ config, screen }: AppProps): ReactElement {
  const [spaceBridge] = useState(() =>
    screen.kind === 'embed' ? connectToSpace(screen.embed.target) : null
  )

  return (
    <AppServices
      config={config}
      auth={{
        framed: screen.kind === 'embed' && window.parent !== window
      }}
      // Not in Twake Space
      notesAtLoad={screen.kind === 'webmail'}
    >
      <Screen screen={screen} spaceBridge={spaceBridge} />
    </AppServices>
  )
}

interface ScreenProps {
  screen: PageScreen
  spaceBridge: SpaceBridge | null
}

/** A chunk that did not load shows the crash screen, whose Retry reloads */
function Screen({ screen, spaceBridge }: ScreenProps): ReactElement {
  if (!screen.app.ok) return <ScreenLoadFailed error={screen.app.error} />
  switch (screen.kind) {
    case 'webmail': {
      const { value: WebmailRouter } = screen.app
      return <WebmailRouter />
    }
    case 'embed': {
      const { value: TeamMailboxEmbedApp } = screen.app
      return (
        <TeamMailboxEmbedApp embed={screen.embed} spaceBridge={spaceBridge} />
      )
    }
  }
}
