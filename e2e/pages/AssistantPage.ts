import { type Locator, type Page } from '@playwright/test'

/** The origin `ASSISTANT_API_URL` has in docker/app-env-oidc.js: no real Harness */
export const HARNESS_ORIGIN = 'https://harness.assistant.test'

export interface HarnessReply {
  answer: string
  pending_call?: { id: string; request: string }
}

/** What the stub of the Harness saw of a call */
export interface HarnessRequest {
  path: string
  authorization: string
  /** The JSON body, `{}` when there was none */
  body: Record<string, unknown>
}

/**
 * The assistant card above the results of a search (`ASSISTANT_API_URL`, OIDC sign-in):
 * its answer, its quick actions, its reply field, and the Allow / Refuse of an action that
 * waits. The Harness is answered by `stubHarness`, no real one in the stack.
 * No Patrol counterpart (web app only).
 */
export class AssistantPage {
  readonly page: Page
  readonly card: Locator
  readonly toggle: Locator
  readonly replyInput: Locator
  readonly allowButton: Locator
  readonly refuseButton: Locator
  /** The calls the stub saw, in order */
  readonly requests: HarnessRequest[] = []
  /** While set, `/v1/chat` waits for it before it answers */
  #chatGate: Promise<void> | null = null

  constructor(page: Page) {
    this.page = page
    this.card = page.getByTestId('assistant-card')
    this.toggle = page.getByTestId('assistant-card-toggle')
    this.replyInput = page.getByTestId('assistant-input')
    this.allowButton = page.getByTestId('assistant-allow')
    this.refuseButton = page.getByTestId('assistant-refuse')
  }

  /** A quick action of the card, by its name ("Mark as read"…) */
  quickAction(name: string): Locator {
    return this.card.getByRole('button', { name })
  }

  /**
   * Makes the Harness slow: `/v1/chat` answers once the returned function is called
   * (the app is "working" until then)
   */
  holdChat(): () => void {
    let open: () => void = () => undefined
    this.#chatGate = new Promise<void>(resolve => {
      open = resolve
    })
    return open
  }

  /** The calls to `/v1/chat`, the ones that ask something */
  get chatRequests(): HarnessRequest[] {
    return this.requests.filter(request => request.path === '/v1/chat')
  }

  /**
   * Answers the Harness: CORS preflights, `/v1/chat` (the replies in order, the last one
   * again when there are more calls) and the decisions on the pending call `pc-1`
   */
  async stubHarness(replies: {
    chat: HarnessReply[]
    approve: HarnessReply
    refuse: HarnessReply
  }): Promise<void> {
    const cors = {
      'access-control-allow-origin': new URL(this.page.url() || 'about:blank')
        .origin,
      'access-control-allow-headers': 'authorization,content-type',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'content-type': 'application/json'
    }
    const byPath: Record<string, HarnessReply> = {
      '/v1/pending-calls/pc-1/approve': replies.approve,
      '/v1/pending-calls/pc-1/refuse': replies.refuse
    }
    let chats = 0
    await this.page.route(`${HARNESS_ORIGIN}/**`, async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      // The origin is the one of the app, which the browser sends itself
      const headers = {
        ...cors,
        'access-control-allow-origin':
          request.headers().origin ?? cors['access-control-allow-origin']
      }
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers })
        return
      }
      const body: unknown = request.postDataJSON()
      this.requests.push({
        path,
        authorization: request.headers().authorization ?? '',
        body: typeof body === 'object' && body !== null ? { ...body } : {}
      })
      const reply =
        path === '/v1/chat'
          ? replies.chat[Math.min(chats++, replies.chat.length - 1)]
          : byPath[path]
      if (path === '/v1/chat') await this.#chatGate
      if (reply === undefined) {
        await route.fulfill({ status: 404, headers, body: '{}' })
        return
      }
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({
          session_id: 'sess-1',
          model: 'twake-assistant',
          ...reply
        })
      })
    })
  }
}
