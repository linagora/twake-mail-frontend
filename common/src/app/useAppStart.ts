import { useEffect, useState } from 'react'

export type AppStartFailure = 'sso-unreachable' | 'unexpected'

export type AppStartResult<T> =
  { ok: true; value: T } | { ok: false; error: 'sso-unreachable' }

export interface AppStart<T> {
  /** Null until the app can start */
  started: T | null
  /** Why it cannot; it stays while the next attempt runs */
  failure: AppStartFailure | null
  retry: () => void
}

/**
 * Runs what an app needs before its first render (`completeConfig`, the chunk
 * of its screen…), again on `retry`.
 *
 * @param start stable between renders: another one starts over
 */
export function useAppStart<T>(
  start: () => Promise<AppStartResult<T>>
): AppStart<T> {
  const [started, setStarted] = useState<{ value: T } | null>(null)
  const [failure, setFailure] = useState<AppStartFailure | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [isRetrying, setIsRetrying] = useState(false)

  useEffect(() => {
    let isCurrent = true
    start()
      .then(result => {
        if (!isCurrent) return
        if (result.ok) setStarted({ value: result.value })
        else setFailure(result.error)
      })
      .catch(() => {
        // The issuer is still a guess: no sign-in can start from it
        if (isCurrent) setFailure('unexpected')
      })
      .finally(() => {
        if (isCurrent) setIsRetrying(false)
      })
    return () => {
      isCurrent = false
    }
  }, [start, attempt])

  // The error screen stays while the next attempt runs: Retry keeps the focus
  function retry(): void {
    if (isRetrying) return
    setIsRetrying(true)
    setAttempt(previous => previous + 1)
  }

  return { started: started?.value ?? null, failure, retry }
}
