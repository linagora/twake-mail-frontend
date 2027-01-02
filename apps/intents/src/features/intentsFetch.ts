import type { Sdk } from '@linagora/twake-sdk'
import type { FetchJSON } from 'cozy-interapp'

/** An answer of the stack that is no success: its HTTP status, if any */
export class CozyStackError extends Error {
  readonly status: number | null

  constructor(status: number | null) {
    super(
      status === null
        ? 'The cozy-stack cannot be reached'
        : `The cozy-stack answered ${status}`
    )
    this.name = 'CozyStackError'
    this.status = status
  }
}

/**
 * The `fetch` cozy-interapp calls the stack with (`GET /intents/:id`),
 * through the client of the Workplace of the user once signed in
 * (`@linagora/twake-sdk`): it adds its token, renewed on a 401, and the
 * Drive picker of the composer uses that same client. It rejects on a
 * failure, as cozy-interapp expects: a `CozyStackError` with the status.
 */
export function makeIntentsFetch(sdk: Pick<Sdk, 'fetch'>): FetchJSON {
  return async (method, path, body) => {
    let response: Response
    try {
      response = await sdk.fetch(`/${path.replace(/^\/+/, '')}`, {
        method,
        headers: {
          Accept: 'application/vnd.api+json',
          'Content-Type': 'application/vnd.api+json'
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'omit'
      })
    } catch {
      throw new CozyStackError(null)
    }
    if (!response.ok) throw new CozyStackError(response.status)
    const json: unknown = await response.json()
    return json
  }
}
