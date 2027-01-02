import type { ReactElement } from 'react'

import { CrashScreen } from '@common/components/CrashScreen'

function reloadPage(): void {
  window.location.reload()
}

export interface ScreenLoadFailedProps {
  error: unknown
  /** Loads the page again: its index.html, and so the chunks of the build served */
  reload?: () => void
}

/**
 * The crash screen of a page whose screen chunk did not load. Retry reloads
 * the page: rendering again would only meet the same failed import, and a
 * chunk that fails is most often one of a build no longer served.
 */
export function ScreenLoadFailed({
  error,
  reload = reloadPage
}: ScreenLoadFailedProps): ReactElement {
  return <CrashScreen error={error} resetErrorBoundary={reload} />
}
