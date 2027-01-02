import type { IntentServiceAPI } from 'cozy-interapp'
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'
import { ErrorBoundary } from 'react-error-boundary'

import { ErrorScreen } from '@/ds/ErrorScreen/ErrorScreen'
import { FullPageLoader } from '@common/components/FullPageLoader'
import { useIdentities } from '@common/features/identities/useIdentities'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useServerSettings } from '@common/features/settings/serverSettings'
import { useI18n, type TranslationKey } from '@common/i18n/useI18n'
import { JmapSessionProvider } from '@common/jmap/JmapSessionProvider'

import { ComposeIntentPage } from './ComposeIntentPage'
import { isComposeIntent, parseComposeData } from './composeIntent'
import { checkFrameAncestors, readAncestorOrigins } from './frameAncestors'
import { useIntentService, type IntentServiceError } from './useIntentService'

/** What the page says when it cannot serve the intent */
export type IntentMessage =
  | IntentServiceError
  | 'sessionExpired'
  | 'unsupported'
  | 'invalidData'
  | 'untrustedFrame'

const MESSAGES: Record<
  IntentMessage,
  { title: TranslationKey; description: TranslationKey }
> = {
  unavailable: {
    title: 'intents.unavailable.title',
    description: 'intents.unavailable.description'
  },
  forbidden: {
    title: 'intents.forbidden.title',
    description: 'intents.forbidden.description'
  },
  failed: {
    title: 'intents.failed.title',
    description: 'intents.failed.description'
  },
  sessionExpired: {
    title: 'intents.sessionExpired.title',
    description: 'intents.sessionExpired.description'
  },
  unsupported: {
    title: 'intents.unsupported.title',
    description: 'intents.unsupported.description'
  },
  invalidData: {
    title: 'intents.invalidData.title',
    description: 'intents.invalidData.description'
  },
  untrustedFrame: {
    title: 'intents.untrustedFrame.title',
    description: 'intents.untrustedFrame.description'
  }
}

/** `sessionExpired` → `session-expired`, for the test ids */
function kebabCase(text: string): string {
  return text.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)
}

export interface IntentMessageScreenProps {
  message: IntentMessage
}

/**
 * Why the intent cannot be served, in the frame: the app that framed it
 * keeps its own close button
 */
export function IntentMessageScreen({
  message
}: IntentMessageScreenProps): ReactElement {
  const { t } = useI18n()
  const { title, description } = MESSAGES[message]

  return (
    <ErrorScreen
      title={t(title)}
      headingLevel="h1"
      description={t(description)}
      data-testid={`intent-error-${kebabCase(message)}`}
    />
  )
}

/** The client gets the error; called again, it is ignored */
function failIntent(service: IntentServiceAPI, error: Error): void {
  try {
    service.throw(error)
  } catch {
    // Already answered
  }
}

/** Cancels the intent; called again, it is ignored */
function cancelIntent(service: IntentServiceAPI): void {
  try {
    service.cancel()
  } catch {
    // Already answered
  }
}

interface RejectedIntentProps {
  service: IntentServiceAPI
  message: 'unsupported' | 'invalidData' | 'untrustedFrame'
  /** What the client gets; null: the intent is cancelled */
  error: string | null
}

/** Tells the client the intent fails or is cancelled, and the user why */
function RejectedIntent({
  service,
  message,
  error
}: RejectedIntentProps): ReactElement {
  const answeredRef = useRef(false)

  useEffect(() => {
    if (answeredRef.current) return
    answeredRef.current = true
    if (error === null) cancelIntent(service)
    else failIntent(service, new Error(error))
  }, [service, error])

  return <IntentMessageScreen message={message} />
}

/**
 * Reads what the composer waits for before it shows a new message
 * (identities, mailboxes, the server settings) as soon as
 * the JMAP session is there, while the intent is being read: the composer
 * finds them in the cache. It stays mounted once the intent is ready: a query
 * nobody observes any more is cancelled, and the composer would send it again.
 */
function ComposerDataPrefetch(): null {
  useIdentities()
  useMailboxes()
  useServerSettings()
  return null
}

/**
 * The JMAP session and the data of the composer, at the same place while the
 * intent loads and once ready
 */
function IntentSession({ children }: { children: ReactNode }): ReactElement {
  return (
    <JmapSessionProvider loading={<FullPageLoader />}>
      <ComposerDataPrefetch />
      {children}
    </JmapSessionProvider>
  )
}

export interface IntentPageProps {
  intentId: string
}

/**
 * The `/intents?intent=<id>` page: the service of an intent another app
 * (Twake Chat…) started with cozy-interapp. Twake Mail serves one:
 * `CREATE io.cozy.mails`, a new message (`composeIntent.ts`). The intent is
 * read while the JMAP session loads, not after it.
 */
export function IntentPage({ intentId }: IntentPageProps): ReactElement {
  const state = useIntentService(intentId)

  if (state.status === 'failed') {
    return <IntentMessageScreen message={state.error} />
  }
  if (state.status === 'loading') {
    return (
      <IntentSession>
        <FullPageLoader />
      </IntentSession>
    )
  }

  const { service, workplaceSdk } = state
  const { action, type, frameAncestors } = service.getIntent().attributes
  // The client answered the handshake: is the page framed by it only?
  if (
    checkFrameAncestors(frameAncestors, readAncestorOrigins()) === 'untrusted'
  ) {
    return (
      <RejectedIntent service={service} message="untrustedFrame" error={null} />
    )
  }
  if (!isComposeIntent(action, type)) {
    return (
      <RejectedIntent
        service={service}
        message="unsupported"
        error={`Twake Mail does not handle ${action} ${type}`}
      />
    )
  }
  const fields = parseComposeData(service.getData())
  if (fields === null) {
    return (
      <RejectedIntent
        service={service}
        message="invalidData"
        error="The data of the new message has another shape"
      />
    )
  }
  return (
    <IntentSession>
      <ErrorBoundary
        fallback={<IntentMessageScreen message="failed" />}
        onError={error => {
          console.error('[intents] The composer failed', error)
          // Nothing of the error leaves the app
          failIntent(service, new Error('The composer of Twake Mail failed'))
        }}
      >
        <ComposeIntentPage
          service={service}
          fields={fields}
          workplaceSdk={workplaceSdk}
        />
      </ErrorBoundary>
    </IntentSession>
  )
}
