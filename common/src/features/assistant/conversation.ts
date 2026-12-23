import type {
  AssistantError,
  AssistantResult,
  AssistantTurn,
  PendingCall
} from './harnessApi'

/**
 * A line of the conversation: what the user wrote (`user`), what the
 * assistant answered (`answer`), what it asks the user to allow (`request`),
 * or that the user refused it (`refused`, no text)
 */
export interface ChatItem {
  kind: 'user' | 'answer' | 'request' | 'refused'
  text: string
}

/**
 * What a failed call was, to send it again. `bubble` is what the user sees
 * as written (null for the question the card asks by itself); `typed` is
 * set when the user wrote the message, which a failure gives back.
 */
export type ChatAction =
  | { kind: 'send'; message: string; bubble: string | null; typed: boolean }
  | { kind: 'decide'; decision: 'approve' | 'refuse' }

export interface ChatFailure {
  error: AssistantError
  action: ChatAction
}

/** The conversation about one search: what the query cache keeps for it */
export interface Conversation {
  items: readonly ChatItem[]
  /** The session of the last answer, null before it */
  sessionId: string | null
  /** The action that waits for the user, if any */
  pending: PendingCall | null
  /** A follow-up is on its way (the first question is the query's own load) */
  isBusy: boolean
  failure: ChatFailure | null
  /** What is written in the reply field, kept with the conversation */
  draft: string
}

export const NEW_CONVERSATION: Conversation = {
  items: [],
  sessionId: null,
  pending: null,
  isBusy: false,
  failure: null,
  draft: ''
}

/** The state once a call leaves; `bubble` is what the user is shown saying */
export function startTurn(
  state: Conversation,
  bubble: string | null,
  typed: boolean
): Conversation {
  return {
    ...state,
    items:
      bubble === null
        ? state.items
        : [...state.items, { kind: 'user', text: bubble }],
    isBusy: true,
    failure: null,
    draft: typed ? '' : state.draft
  }
}

function withTurn(state: Conversation, turn: AssistantTurn): Conversation {
  const request = turn.pendingCall?.request ?? null
  return {
    ...state,
    items: [
      ...state.items,
      { kind: 'answer', text: turn.answer },
      ...(request === null ? [] : [{ kind: 'request' as const, text: request }])
    ],
    sessionId: turn.sessionId,
    pending: turn.pendingCall,
    isBusy: false
  }
}

function withRefusal(state: Conversation): Conversation {
  return {
    ...state,
    items: [...state.items, { kind: 'refused', text: '' }],
    pending: null,
    isBusy: false
  }
}

/**
 * A failed send takes what the user was shown saying off the list, and
 * gives their text back to the field when they typed it; a request that was
 * answered or expired cannot be answered any more
 */
function withFailure(
  state: Conversation,
  error: AssistantError,
  action: ChatAction
): Conversation {
  const isSend = action.kind === 'send'
  const hadBubble = isSend && action.bubble !== null
  return {
    ...state,
    items: hadBubble ? state.items.slice(0, -1) : state.items,
    draft: isSend && action.typed ? action.message : state.draft,
    pending: error === 'closed' ? null : state.pending,
    isBusy: false,
    failure: { error, action }
  }
}

/** The state after an answer, a refusal (no turn) or a failure */
export function settle(
  state: Conversation,
  result: AssistantResult<AssistantTurn | null>,
  action: ChatAction
): Conversation {
  if (!result.ok) return withFailure(state, result.error, action)
  return result.value === null
    ? withRefusal(state)
    : withTurn(state, result.value)
}
