import {
  NEW_CONVERSATION,
  settle,
  startTurn,
  type ChatAction,
  type Conversation
} from './conversation'
import type { AssistantResult, AssistantTurn } from './harnessApi'

const TYPED: ChatAction = {
  kind: 'send',
  message: 'only the unpaid',
  bubble: 'only the unpaid',
  typed: true
}
const QUICK: ChatAction = {
  kind: 'send',
  message: 'the long prompt',
  bubble: 'Add a label',
  typed: false
}
const DECIDE: ChatAction = { kind: 'decide', decision: 'approve' }

function turn(
  extra: Partial<AssistantTurn> = {}
): AssistantResult<AssistantTurn> {
  return {
    ok: true,
    value: { sessionId: 's2', answer: 'An answer', pendingCall: null, ...extra }
  }
}

const ANSWERED: Conversation = {
  ...NEW_CONVERSATION,
  items: [
    { kind: 'answer', text: 'First' },
    { kind: 'user', text: 'Earlier reply' },
    { kind: 'answer', text: 'Second' }
  ],
  sessionId: 's1',
  draft: 'half written'
}

describe('startTurn', () => {
  it('shows what the user said, and is busy', () => {
    const state = startTurn(ANSWERED, 'Add a label', false)

    expect(state.items.at(-1)).toEqual({ kind: 'user', text: 'Add a label' })
    expect(state.isBusy).toBe(true)
    expect(state.failure).toBe(null)
  })

  it('shows nothing for a call that is not a message', () => {
    expect(startTurn(ANSWERED, null, false).items).toEqual(ANSWERED.items)
  })

  it('empties the field when the text was typed, and keeps it otherwise', () => {
    expect(startTurn(ANSWERED, 'x', true).draft).toBe('')
    expect(startTurn(ANSWERED, 'x', false).draft).toBe('half written')
  })
})

describe('settle', () => {
  it('adds the answer, the request, the session, and is not busy any more', () => {
    const state = settle(
      startTurn(ANSWERED, 'x', true),
      turn({ pendingCall: { id: 'c1', request: 'Archive?' } }),
      TYPED
    )

    expect(state.items.slice(-2)).toEqual([
      { kind: 'answer', text: 'An answer' },
      { kind: 'request', text: 'Archive?' }
    ])
    expect(state.sessionId).toBe('s2')
    expect(state.pending).toEqual({ id: 'c1', request: 'Archive?' })
    expect(state.isBusy).toBe(false)
  })

  it('adds no request line for a call that has no text', () => {
    const state = settle(
      ANSWERED,
      turn({ pendingCall: { id: 'c1', request: null } }),
      TYPED
    )

    expect(state.items.at(-1)).toEqual({ kind: 'answer', text: 'An answer' })
    expect(state.pending).toEqual({ id: 'c1', request: null })
  })

  it('notes a refusal, drops the pending call, and keeps the session', () => {
    const waiting = { ...ANSWERED, pending: { id: 'c1', request: 'Archive?' } }

    const state = settle(
      startTurn(waiting, null, false),
      { ok: true, value: null },
      DECIDE
    )

    expect(state.items.at(-1)).toEqual({ kind: 'refused', text: '' })
    expect(state.pending).toBe(null)
    expect(state.sessionId).toBe('s1')
    expect(state.isBusy).toBe(false)
  })

  it('takes a failed typed reply off the list and gives it back to the field', () => {
    const state = settle(
      startTurn(ANSWERED, 'only the unpaid', true),
      { ok: false, error: 'failed' },
      TYPED
    )

    expect(state.items).toEqual(ANSWERED.items)
    expect(state.draft).toBe('only the unpaid')
    expect(state.isBusy).toBe(false)
    expect(state.failure).toEqual({ error: 'failed', action: TYPED })
  })

  it('takes a failed quick action off the list and does not put its prompt in the field', () => {
    const state = settle(
      startTurn(ANSWERED, 'Add a label', false),
      { ok: false, error: 'busy' },
      QUICK
    )

    expect(state.items).toEqual(ANSWERED.items)
    expect(state.draft).toBe('half written')
    expect(state.failure).toEqual({ error: 'busy', action: QUICK })
  })

  it('takes nothing off the list for a failed question of the card, which showed no bubble', () => {
    const ask: ChatAction = {
      kind: 'send',
      message: 'q',
      bubble: null,
      typed: false
    }

    const state = settle(
      startTurn(ANSWERED, null, false),
      { ok: false, error: 'failed' },
      ask
    )

    expect(state.items).toEqual(ANSWERED.items)
  })

  it('leaves the list and the field as they were when a decision fails', () => {
    const waiting = { ...ANSWERED, pending: { id: 'c1', request: 'Archive?' } }

    const state = settle(
      startTurn(waiting, null, false),
      { ok: false, error: 'failed' },
      DECIDE
    )

    expect(state.items).toEqual(waiting.items)
    expect(state.draft).toBe('half written')
    expect(state.pending).toEqual(waiting.pending)
  })

  it('drops a pending call that is closed, and keeps one that failed otherwise', () => {
    const waiting = { ...ANSWERED, pending: { id: 'c1', request: 'Archive?' } }

    expect(
      settle(waiting, { ok: false, error: 'closed' }, DECIDE).pending
    ).toBe(null)
    expect(
      settle(waiting, { ok: false, error: 'busy' }, DECIDE).pending
    ).toEqual(waiting.pending)
  })
})
