/**
 * Client of the chat API of the Twake Harness (`POST /v1/chat`,
 * `POST /v1/pending-calls/:id/approve|refuse`): every call is authorised with
 * the bearer token of the signed-in user.
 */

/**
 * Why a call failed: `busy` (429), `forbidden` (403, no assistant for the
 * account), `closed` (409, or 404 on a decision: the request was answered,
 * expired or is gone), `expired` (404 on a message: the Harness no longer
 * knows the session), `failed` (anything else: network, other status,
 * unreadable answer)
 */
export type AssistantError =
  'busy' | 'forbidden' | 'closed' | 'expired' | 'failed'

export type AssistantResult<T> =
  { ok: true; value: T } | { ok: false; error: AssistantError }

/** An action of the assistant that waits for the user's decision */
export interface PendingCall {
  id: string
  /** What the assistant wants to do, in words; null when it did not say */
  request: string | null
}

/** One answer of the assistant */
export interface AssistantTurn {
  sessionId: string
  answer: string
  pendingCall: PendingCall | null
}

export interface HarnessOptions {
  /** The `fetch` to use, the one of the browser by default */
  fetchFunction?: typeof fetch
  /** Cancels the call, e.g. when the search it answers is left */
  signal?: AbortSignal
}

const STATUS_ERRORS: Record<number, AssistantError> = {
  429: 'busy',
  403: 'forbidden',
  409: 'closed'
}

function endpoint(baseUrl: string, path: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
  return `${base}${path}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function toPendingCall(value: unknown): PendingCall | null {
  if (!isRecord(value) || typeof value.id !== 'string') return null
  return {
    id: value.id,
    request:
      typeof value.request === 'string' && value.request !== ''
        ? value.request
        : null
  }
}

function toTurn(body: unknown): AssistantTurn | null {
  if (
    !isRecord(body) ||
    typeof body.session_id !== 'string' ||
    typeof body.answer !== 'string'
  ) {
    return null
  }
  return {
    sessionId: body.session_id,
    answer: body.answer,
    pendingCall: toPendingCall(body.pending_call)
  }
}

/** POSTs `body` and gives the JSON of a 2xx answer, or why it failed */
async function post(
  url: string,
  authorization: string,
  body: Record<string, string>,
  options: HarnessOptions,
  notFound: AssistantError
): Promise<AssistantResult<unknown>> {
  try {
    const response = await (options.fetchFunction ?? fetch)(url, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body),
      signal: options.signal
    })
    if (!response.ok) {
      const error =
        response.status === 404 ? notFound : STATUS_ERRORS[response.status]
      return { ok: false, error: error ?? 'failed' }
    }
    const json: unknown = await response.json()
    return { ok: true, value: json }
  } catch {
    return { ok: false, error: 'failed' }
  }
}

function readTurn(
  result: AssistantResult<unknown>
): AssistantResult<AssistantTurn> {
  if (!result.ok) return result
  const turn = toTurn(result.value)
  return turn === null
    ? { ok: false, error: 'failed' }
    : { ok: true, value: turn }
}

/**
 * Sends a message of the user to the assistant. `sessionId` is the one of the
 * last answer, null for the first message of a conversation.
 */
export async function sendAssistantMessage(
  baseUrl: string,
  authorization: string,
  { message, sessionId }: { message: string; sessionId: string | null },
  options: HarnessOptions = {}
): Promise<AssistantResult<AssistantTurn>> {
  return readTurn(
    await post(
      endpoint(baseUrl, '/v1/chat'),
      authorization,
      sessionId === null ? { message } : { message, session_id: sessionId },
      options,
      'expired'
    )
  )
}

/**
 * Allows or refuses an action that waits for the user. An approval runs
 * again the turn of the assistant, whose answer it returns; a refusal has no
 * answer (null).
 */
export async function answerPendingCall(
  baseUrl: string,
  authorization: string,
  callId: string,
  decision: 'approve' | 'refuse',
  options: HarnessOptions = {}
): Promise<AssistantResult<AssistantTurn | null>> {
  const result = await post(
    endpoint(
      baseUrl,
      `/v1/pending-calls/${encodeURIComponent(callId)}/${decision}`
    ),
    authorization,
    {},
    options,
    'closed'
  )
  if (decision === 'approve') return readTurn(result)
  return result.ok ? { ok: true, value: null } : result
}
