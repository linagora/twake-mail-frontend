import { queryOptions } from '@tanstack/react-query'

import type { QueryOptionsFor } from '@common/app/queryOptionsTypes'
import type { AuthService } from '@common/features/auth/types'
import {
  DEFAULT_SORT_ORDER,
  toSearchParams,
  type SearchFilter
} from '@common/features/search/searchFilter'

import {
  NEW_CONVERSATION,
  settle,
  type ChatAction,
  type Conversation
} from './conversation'
import {
  sendAssistantMessage,
  type AssistantResult,
  type AssistantTurn
} from './harnessApi'

/** How long the search stands still before the card asks, in ms */
export const ASK_DELAY = 600

/** How long a conversation outlives the card that showed it, in ms */
const CONVERSATION_GC_TIME = 30 * 60 * 1000

/**
 * The conversation of a search is keyed by the account and the search
 * without its order: another order of the same results is the same search.
 */
export const assistantKeys = {
  all: (accountId: string): readonly ['assistant', string] => [
    'assistant',
    accountId
  ],
  search: (
    accountId: string,
    filter: SearchFilter
  ): readonly ['assistant', string, string] => [
    'assistant',
    accountId,
    toSearchParams({ ...filter, sort: DEFAULT_SORT_ORDER }).toString()
  ]
}

/** The key of the conversation of a search */
export type ConversationKey = ReturnType<typeof assistantKeys.search>

function logError(error: unknown): void {
  console.error('[assistant] Cannot reach the assistant', error)
}

/**
 * A `fetch` that renews a token the Harness refuses (401) and sends the call
 * once more, as the JMAP client does for its own calls
 */
function renewingFetch(auth: AuthService): typeof fetch {
  return async (input, init) => {
    const response = await fetch(input, init)
    if (response.status !== 401 || !(await auth.onUnauthorized())) {
      return response
    }
    const authorization = await auth.getAuthorizationHeader()
    if (authorization === null) return response
    const headers = new Headers(init?.headers)
    headers.set('Authorization', authorization)
    return fetch(input, { ...init, headers })
  }
}

/**
 * Calls the Harness with the user's token, a failure as a result. `request`
 * must use the `fetchFunction` it is given, which renews an expired token.
 *
 * Used by: the first question of the query, useAssistantConversation
 */
export async function callHarness(
  auth: AuthService,
  request: (
    authorization: string,
    fetchFunction: typeof fetch
  ) => Promise<AssistantResult<AssistantTurn | null>>
): Promise<AssistantResult<AssistantTurn | null>> {
  try {
    const authorization = await auth.getAuthorizationHeader()
    return authorization === null
      ? { ok: false, error: 'failed' }
      : await request(authorization, renewingFetch(auth))
  } catch (error) {
    logError(error)
    return { ok: false, error: 'failed' }
  }
}

/** Waits `ms`, and stops waiting (rejects) as soon as the signal aborts */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(new DOMException('The wait was aborted', 'AbortError'))
      },
      { once: true }
    )
  })
}

/** The question the card asks, as an action to send again after a failure */
export function askAction(question: string): ChatAction {
  return { kind: 'send', message: question, bubble: null, typed: false }
}

export interface ConversationParams {
  apiUrl: string
  auth: AuthService
  accountId: string
  filter: SearchFilter
  /** The message that opens the conversation */
  question: string
  enabled: boolean
}

/**
 * The function of the query: it waits for the search to stand still, then
 * asks once. A failure is data of the conversation, not an error, so that
 * nothing retries on its own. The Harness, the sign-in and the wording are
 * not what the conversation is about (the key says that: the account and
 * the search), so they are given to the function here, not read from the
 * key.
 */
function askFirstQuestion({
  apiUrl,
  auth,
  question
}: Pick<ConversationParams, 'apiUrl' | 'auth' | 'question'>): (context: {
  signal: AbortSignal
}) => Promise<Conversation> {
  return async ({ signal }) => {
    await pause(ASK_DELAY, signal)
    const result = await callHarness(auth, (authorization, fetchFunction) =>
      sendAssistantMessage(
        apiUrl,
        authorization,
        { message: question, sessionId: null },
        { signal, fetchFunction }
      )
    )
    return settle(NEW_CONVERSATION, result, askAction(question))
  }
}

/**
 * The conversation of a search, whose first answer is the query itself: a
 * key that changes ends the wait, and the call, through the abort signal.
 * The answer is kept until the card has been gone for 30 minutes and never
 * goes stale: follow-ups are written into the cache by the hook.
 */
export function conversationQueryOptions(
  params: ConversationParams
): QueryOptionsFor<Conversation, ConversationKey> {
  return queryOptions({
    queryKey: assistantKeys.search(params.accountId, params.filter),
    queryFn: askFirstQuestion(params),
    enabled: params.enabled,
    // A question is not asked twice behind the user's back: Retry is theirs
    retry: false,
    staleTime: Infinity,
    gcTime: CONVERSATION_GC_TIME
  })
}
