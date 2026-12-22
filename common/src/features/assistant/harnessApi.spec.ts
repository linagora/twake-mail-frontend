import { answerPendingCall, sendAssistantMessage } from './harnessApi'

const BASE = 'https://assistant.example.com'
const AUTHORIZATION = 'Bearer token-alice'

const PENDING_CALL = {
  id: 'call-1',
  tool: 'mail_move',
  contract: 'mail.move',
  domain: 'mail',
  level: 'write',
  reasons: ['moves emails'],
  request: 'Move 3 emails to Archive?',
  created_at: '2026-12-17T10:00:00Z',
  expires_at: '2026-12-17T10:10:00Z'
}

type FetchFunction = jest.MockedFunction<typeof fetch>

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

function fetchReturning(response: Response | Error): FetchFunction {
  return jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(() =>
    response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve(response)
  )
}

function lastRequest(fetchFunction: FetchFunction): {
  url: string
  init: RequestInit
} {
  const [input, init] = fetchFunction.mock.calls[0] ?? []
  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : (input?.url ?? '')
  return { url, init: init ?? {} }
}

function bodyOf(init: RequestInit): unknown {
  return JSON.parse(typeof init.body === 'string' ? init.body : '{}')
}

describe('sendAssistantMessage', () => {
  it('posts the first message to /v1/chat with the authorization of the user', async () => {
    const fetchFunction = fetchReturning(
      json({ session_id: 's1', answer: 'Hello', model: 'm' })
    )

    await sendAssistantMessage(
      BASE,
      AUTHORIZATION,
      { message: 'Find the invoices', sessionId: null },
      { fetchFunction }
    )

    const { url, init } = lastRequest(fetchFunction)
    const headers = new Headers(init.headers)
    expect(url).toBe(`${BASE}/v1/chat`)
    expect(init.method).toBe('POST')
    expect(headers.get('Authorization')).toBe(AUTHORIZATION)
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(bodyOf(init)).toEqual({ message: 'Find the invoices' })
  })

  it('sends the session of the last answer with the following messages', async () => {
    const fetchFunction = fetchReturning(
      json({ session_id: 's1', answer: 'ok', model: 'm' })
    )

    await sendAssistantMessage(
      BASE,
      AUTHORIZATION,
      { message: 'And the receipts', sessionId: 's1' },
      { fetchFunction }
    )

    expect(bodyOf(lastRequest(fetchFunction).init)).toEqual({
      message: 'And the receipts',
      session_id: 's1'
    })
  })

  it('does not double the slash of a base URL that ends with one', async () => {
    const fetchFunction = fetchReturning(
      json({ session_id: 's1', answer: 'ok', model: 'm' })
    )

    await sendAssistantMessage(
      `${BASE}/`,
      AUTHORIZATION,
      { message: 'Hi', sessionId: null },
      { fetchFunction }
    )

    expect(lastRequest(fetchFunction).url).toBe(`${BASE}/v1/chat`)
  })

  it('returns the session, the answer and no pending call', async () => {
    const result = await sendAssistantMessage(
      BASE,
      AUTHORIZATION,
      { message: 'Hi', sessionId: null },
      {
        fetchFunction: fetchReturning(
          json({ session_id: 's1', answer: 'Hello', model: 'm' })
        )
      }
    )

    expect(result).toEqual({
      ok: true,
      value: { sessionId: 's1', answer: 'Hello', pendingCall: null }
    })
  })

  it('returns the pending call that waits for the user', async () => {
    const result = await sendAssistantMessage(
      BASE,
      AUTHORIZATION,
      { message: 'Archive them', sessionId: null },
      {
        fetchFunction: fetchReturning(
          json({
            session_id: 's1',
            answer: 'I need your approval',
            model: 'm',
            pending_call: PENDING_CALL
          })
        )
      }
    )

    expect(result).toMatchObject({
      ok: true,
      value: {
        sessionId: 's1',
        pendingCall: { id: 'call-1', request: 'Move 3 emails to Archive?' }
      }
    })
  })

  it.each<[string, Response | Error, { ok: false; error: string }]>([
    ['429', json({}, 429), { ok: false, error: 'busy' }],
    ['403', json({}, 403), { ok: false, error: 'forbidden' }],
    ['401', json({}, 401), { ok: false, error: 'failed' }],
    [
      '404, a session the Harness no longer knows',
      json({}, 404),
      { ok: false, error: 'expired' }
    ],
    ['502', json({}, 502), { ok: false, error: 'failed' }],
    [
      'a network error',
      new TypeError('Failed to fetch'),
      { ok: false, error: 'failed' }
    ],
    [
      'a 200 that is not JSON',
      new Response('<html>', { status: 200 }),
      { ok: false, error: 'failed' }
    ],
    [
      'a 200 without an answer',
      json({ session_id: 's1' }),
      { ok: false, error: 'failed' }
    ]
  ])('fails on %s', async (_name, response, expected) => {
    const result = await sendAssistantMessage(
      BASE,
      AUTHORIZATION,
      { message: 'Hi', sessionId: null },
      { fetchFunction: fetchReturning(response) }
    )

    expect(result).toEqual(expected)
  })
})

describe('answers that are not usable', () => {
  it('fails on a 200 without a session_id', async () => {
    const result = await sendAssistantMessage(
      BASE,
      AUTHORIZATION,
      { message: 'Hi', sessionId: null },
      { fetchFunction: fetchReturning(json({ answer: 'Hello', model: 'm' })) }
    )

    expect(result).toEqual({ ok: false, error: 'failed' })
  })

  it('fails on a 200 without a session_id when approving too', async () => {
    const result = await answerPendingCall(
      BASE,
      AUTHORIZATION,
      'call-1',
      'approve',
      { fetchFunction: fetchReturning(json({ answer: 'Done', model: 'm' })) }
    )

    expect(result).toEqual({ ok: false, error: 'failed' })
  })

  it('treats an empty request text as no request', async () => {
    const result = await sendAssistantMessage(
      BASE,
      AUTHORIZATION,
      { message: 'Hi', sessionId: null },
      {
        fetchFunction: fetchReturning(
          json({
            session_id: 's1',
            answer: 'Shall I?',
            model: 'm',
            pending_call: { ...PENDING_CALL, request: '' }
          })
        )
      }
    )

    expect(result).toMatchObject({
      ok: true,
      value: { pendingCall: { id: 'call-1', request: null } }
    })
  })
})

describe('answerPendingCall', () => {
  it('approves a call, and returns the answer of the new turn', async () => {
    const fetchFunction = fetchReturning(
      json({ session_id: 's1', answer: 'Done, 3 emails moved', model: 'm' })
    )

    const result = await answerPendingCall(
      BASE,
      AUTHORIZATION,
      'call-1',
      'approve',
      { fetchFunction }
    )

    const { url, init } = lastRequest(fetchFunction)
    expect(url).toBe(`${BASE}/v1/pending-calls/call-1/approve`)
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Authorization')).toBe(AUTHORIZATION)
    expect(result).toEqual({
      ok: true,
      value: {
        sessionId: 's1',
        answer: 'Done, 3 emails moved',
        pendingCall: null
      }
    })
  })

  it('returns another pending call that an approval raises', async () => {
    const result = await answerPendingCall(
      BASE,
      AUTHORIZATION,
      'call-1',
      'approve',
      {
        fetchFunction: fetchReturning(
          json({
            session_id: 's1',
            answer: 'One more',
            model: 'm',
            pending_call: { ...PENDING_CALL, id: 'call-2' }
          })
        )
      }
    )

    expect(result).toMatchObject({
      ok: true,
      value: { pendingCall: { id: 'call-2' } }
    })
  })

  it('refuses a call with an empty object', async () => {
    const fetchFunction = fetchReturning(json({ status: 'refused' }))

    const result = await answerPendingCall(
      BASE,
      AUTHORIZATION,
      'call-1',
      'refuse',
      { fetchFunction }
    )

    const { url, init } = lastRequest(fetchFunction)
    expect(url).toBe(`${BASE}/v1/pending-calls/call-1/refuse`)
    expect(bodyOf(init)).toEqual({})
    expect(result.ok).toBe(true)
  })

  it('encodes the id of the call in the path', async () => {
    const fetchFunction = fetchReturning(json({}))

    await answerPendingCall(BASE, AUTHORIZATION, 'a/b c', 'refuse', {
      fetchFunction
    })

    expect(lastRequest(fetchFunction).url).toBe(
      `${BASE}/v1/pending-calls/a%2Fb%20c/refuse`
    )
  })

  it.each([
    ['approve', 409],
    ['refuse', 409],
    ['approve', 404],
    ['refuse', 404]
  ] as const)(
    'reports a call that can no longer be answered on %s (%s)',
    async (decision, status) => {
      const result = await answerPendingCall(
        BASE,
        AUTHORIZATION,
        'call-1',
        decision,
        { fetchFunction: fetchReturning(json({}, status)) }
      )

      expect(result).toEqual({ ok: false, error: 'closed' })
    }
  )

  it.each([
    [429, 'busy'],
    [403, 'forbidden'],
    [401, 'failed'],
    [500, 'failed']
  ])('maps %s to %s', async (status, error) => {
    const result = await answerPendingCall(
      BASE,
      AUTHORIZATION,
      'call-1',
      'approve',
      { fetchFunction: fetchReturning(json({}, status)) }
    )

    expect(result).toEqual({ ok: false, error })
  })

  it.each([
    ['a network error', new TypeError('Failed to fetch')],
    ['a 200 that is not JSON', new Response('<html>', { status: 200 })]
  ])('fails to refuse on %s', async (_name, response) => {
    const result = await answerPendingCall(
      BASE,
      AUTHORIZATION,
      'call-1',
      'refuse',
      { fetchFunction: fetchReturning(response) }
    )

    expect(result).toEqual({ ok: false, error: 'failed' })
  })

  it('fails on a malformed approval answer and on a network error', async () => {
    const malformed = await answerPendingCall(
      BASE,
      AUTHORIZATION,
      'call-1',
      'approve',
      { fetchFunction: fetchReturning(json({ nothing: true })) }
    )
    const offline = await answerPendingCall(
      BASE,
      AUTHORIZATION,
      'call-1',
      'approve',
      { fetchFunction: fetchReturning(new TypeError('Failed to fetch')) }
    )

    expect(malformed).toEqual({ ok: false, error: 'failed' })
    expect(offline).toEqual({ ok: false, error: 'failed' })
  })
})
