/**
 * What the module of the Sentry SDK (`sentry.ts`) hands over once it is
 * loaded. Only the screens that can start the reporting load it (the layouts
 * of the webmail and of the facade, with `SentryReportingSync`): the intents
 * page, and the first render of every page, do without the SDK.
 */
export interface SentryReporter {
  captureRenderError: (error: unknown, componentStack: string) => void
  stop: () => Promise<void>
}

let reporter: SentryReporter | null = null

/** Called by `sentry.ts` when it loads */
export function registerSentryReporter(value: SentryReporter): void {
  reporter = value
}

/**
 * Stops the error reporting and forgets the user: the session ends. The
 * consent is read again from the server at the next sign-in. A no-op when
 * the SDK was never loaded: nothing was started.
 */
export function stopSentryReporting(): void {
  reporter?.stop().catch((error: unknown) => {
    console.warn('[sentry] Cannot stop', error)
  })
}

/**
 * Reports an error caught by a React error boundary. A no-op when the
 * reporting is not started (no client, or the SDK not even loaded).
 */
export function reportRenderError(
  error: unknown,
  componentStack: string
): void {
  reporter?.captureRenderError(error, componentStack)
}
