import { randomUUID } from 'node:crypto'

import type { Locator, Page } from '@playwright/test'

import { AssistantPage, LoginPage, SearchPage } from '../pages'
import { expectNoA11yViolations } from '../support/a11y'
import { expect, test } from '../support/fixtures'
import type { JmapClient } from '../support/jmap'

/**
 * The assistant card above the results of a search, against a Harness stubbed in the
 * browser (`page.route`): the `oidc` suite (support/suites.ts), where `ASSISTANT_API_URL` is
 * set (docker/app-env-oidc.js) and the sign-in gives the bearer token the Harness expects.
 *
 *   E2E_OIDC=1 E2E_APP_ENV=docker/app-env-oidc.js ./scripts/start.sh
 *   E2E_SUITE=oidc npx playwright test tests/assistant-search.spec.ts
 */

const ALICE = 'alice@example.com'
const ANSWER = 'I found 1 invoice from your accountant.'
const PENDING = { id: 'pc-1', request: 'Archive 1 email?' }

/** Mails one email to the Dex account, under a subject only this test searches for */
async function mailAlice(jmap: JmapClient): Promise<string> {
  const word = `invoice${randomUUID().slice(0, 8)}`
  await jmap.sendEmail({
    to: ALICE,
    subject: `Your ${word}`,
    text: `The ${word} is attached`
  })
  return word
}

/** Signs in with the SSO, stubs the Harness, and searches for `word` with the keyboard */
async function searchFor(
  page: Page,
  word: string
): Promise<{ assistant: AssistantPage; search: SearchPage }> {
  const assistant = new AssistantPage(page)
  // The app origin is known once a page is loaded: sign in first, then stub
  await new LoginPage(page).loginWithDex()
  await assistant.stubHarness({
    chat: [
      { answer: ANSWER },
      { answer: 'I can archive it.', pending_call: PENDING }
    ],
    approve: { answer: 'Done: 1 email archived.' },
    refuse: { answer: 'Fine, nothing was archived.' }
  })
  const search = await new SearchPage(page).search(word)
  return { assistant, search }
}

test.describe('ASSIST the assistant above the results of a search', () => {
  test('ASSIST-01 a search shows its results and, above them, the card with the answer of the assistant', async ({
    page,
    jmap
  }) => {
    const word = await mailAlice(jmap)

    const { assistant, search } = await searchFor(page, word)

    await expect(search.emailList.getByTestId('email-list-item')).toHaveCount(1)
    await expect(assistant.card).toBeVisible()
    await expect(assistant.card).toContainText(ANSWER)
    // The card is above the list, and the search field is the plain one
    const card = await assistant.card.boundingBox()
    const list = await search.emailList.boundingBox()
    expect(card?.y).toBeLessThan(list?.y ?? 0)
    await expect(page.getByTestId('assistant-button')).toHaveCount(0)
    // It does not take the focus from the user
    expect(
      await assistant.card.evaluate(el => el.contains(document.activeElement))
    ).toBe(false)
    await expect.poll(() => assistant.chatRequests.length).toBe(1)
    expect(assistant.chatRequests[0]).toEqual({
      path: '/v1/chat',
      authorization: expect.stringMatching(/^Bearer .+/),
      body: { message: expect.stringContaining(word) }
    })
    expect(assistant.chatRequests[0]?.body).not.toHaveProperty('session_id')
  })

  test('ASSIST-02 a quick action then Allow, with the keyboard only, approve the action of the assistant', async ({
    page,
    jmap
  }) => {
    const word = await mailAlice(jmap)
    const { assistant } = await searchFor(page, word)
    await expect(assistant.card).toContainText(ANSWER)

    await assistant.quickAction('What do I need to do?').focus()
    await page.keyboard.press('Enter')

    await expect(assistant.card).toContainText(PENDING.request)
    await expect(assistant.allowButton).toBeVisible()
    await expect(assistant.refuseButton).toBeVisible()
    await assistant.allowButton.focus()
    await page.keyboard.press('Enter')

    await expect(assistant.card).toContainText('Done: 1 email archived.')
    await expect(assistant.allowButton).toHaveCount(0)
    await expect(assistant.replyInput).toBeFocused()
    expect(assistant.requests.map(request => request.path)).toEqual([
      '/v1/chat',
      '/v1/chat',
      '/v1/pending-calls/pc-1/approve'
    ])
    // The second question goes on the session of the first
    expect(assistant.chatRequests[1]?.body).toEqual({
      message: expect.any(String),
      session_id: 'sess-1'
    })
  })

  test('ASSIST-03 a folded card stays folded after a reload, and sends nothing', async ({
    page,
    jmap
  }) => {
    const word = await mailAlice(jmap)
    const { assistant } = await searchFor(page, word)
    await expect(assistant.card).toContainText(ANSWER)

    await assistant.toggle.click()
    await expect(assistant.toggle).toHaveAttribute('aria-expanded', 'false')
    const before = assistant.requests.length

    // The SSO keeps no session over a reload: sign in and search again
    await page.reload()
    await new LoginPage(page).signInOnDexForm()
    const search = await new SearchPage(page).search(word)
    await expect(search.emailList.getByTestId('email-list-item')).toHaveCount(1)

    await expect(assistant.toggle).toHaveAttribute('aria-expanded', 'false')
    // More than the 600 ms the card waits before it asks
    await page.waitForTimeout(1000)
    expect(assistant.requests).toHaveLength(before)

    await assistant.toggle.click()
    await expect(assistant.toggle).toHaveAttribute('aria-expanded', 'true')
    // Unfolded, the card asks about the search it was not allowed to ask about
    await expect.poll(() => assistant.requests.length).toBe(before + 1)
  })

  test('ASSIST-04 axe on the results with the card, its quick actions and its request to approve', async ({
    page,
    jmap
  }) => {
    const word = await mailAlice(jmap)
    const { assistant } = await searchFor(page, word)
    await expect(assistant.card).toContainText(ANSWER)
    await expectNoA11yViolations(page)

    await assistant.quickAction('What do I need to do?').click()
    await expect(assistant.allowButton).toBeVisible()

    await expectNoA11yViolations(page)
  })

  for (const [name, width, height] of [
    ['phone', 390, 844],
    ['desktop', 1440, 900]
  ] as const) {
    test(`ASSIST-05 on a ${name} the results do not move when the answer comes, and Allow and Refuse are inside the card`, async ({
      page,
      jmap
    }) => {
      await page.setViewportSize({ width, height })
      const word = await mailAlice(jmap)
      const assistant = new AssistantPage(page)
      await new LoginPage(page).loginWithDex()
      const lines = Array.from({ length: 15 }, (_, i) => `Line ${i + 1}`)
      await assistant.stubHarness({
        chat: [
          { answer: lines.join('\n') },
          { answer: 'I can archive it.', pending_call: PENDING }
        ],
        approve: { answer: 'Done: 1 email archived.' },
        refuse: { answer: 'Fine, nothing was archived.' }
      })
      const answer = assistant.holdChat()

      const search = await new SearchPage(page).search(word)
      const row = search.emailList.getByTestId('email-list-item').first()
      await expect(row).toBeVisible()
      await expect(assistant.card).toContainText('Working')
      const working = await row.boundingBox()

      answer()
      await expect(assistant.card).toContainText('Line 15')
      const answered = await row.boundingBox()
      expect(working).not.toBe(null)
      expect.soft(answered?.y).toBeCloseTo(working?.y ?? -1, 0)

      // The reply field fills the card: equal margins, none of 16 px
      await expect(assistant.replyInput).toBeVisible()
      const pill = await assistant.replyInput.evaluate(input => {
        let node: Element | null = input
        while (
          node !== null &&
          parseFloat(getComputedStyle(node).borderTopWidth) === 0
        ) {
          node = node.parentElement
        }
        const box = node?.getBoundingClientRect()
        return { left: box?.left ?? 0, right: box?.right ?? 0 }
      })
      const around = await assistant.card.boundingBox()
      const before = pill.left - (around?.x ?? 0)
      const after = (around?.x ?? 0) + (around?.width ?? 0) - pill.right
      expect(Math.abs(before - after)).toBeLessThanOrEqual(1)
      expect(before).toBeGreaterThanOrEqual(0)
      expect(before).toBeLessThan(16)

      await assistant.quickAction('What do I need to do?').click()
      await expect(assistant.allowButton).toBeVisible()
      const card = await assistant.card.boundingBox()
      for (const button of [assistant.allowButton, assistant.refuseButton]) {
        const box = await button.boundingBox()
        expect(box).not.toBe(null)
        expect(box?.x).toBeGreaterThanOrEqual(card?.x ?? Infinity)
        expect(box?.y).toBeGreaterThanOrEqual(card?.y ?? Infinity)
        expect((box?.x ?? Infinity) + (box?.width ?? 0)).toBeLessThanOrEqual(
          (card?.x ?? 0) + (card?.width ?? 0)
        )
        expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual(
          (card?.y ?? 0) + (card?.height ?? 0)
        )
        expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual(
          height
        )
      }
    })
  }

  const SIZES = [
    ['phone', 390, 844],
    ['desktop', 1440, 900]
  ] as const

  /** Signs in, stubs the Harness and opens the card on the search for `word` */
  async function openCard(
    page: Page,
    jmap: JmapClient,
    options: {
      width: number
      height: number
      isEnhanced: boolean
      chat: { answer: string; pending_call?: typeof PENDING }[]
      holdFirstAnswer?: boolean
    }
  ): Promise<{
    assistant: AssistantPage
    search: SearchPage
    answer: () => void
  }> {
    await page.setViewportSize({ width: options.width, height: options.height })
    await page.addInitScript(isEnhanced => {
      try {
        window.localStorage.setItem(
          'twake-mail.preferences.enhancedFocus',
          String(isEnhanced)
        )
      } catch {
        // The SSO origin has no storage worth setting
      }
    }, options.isEnhanced)
    const word = await mailAlice(jmap)
    const assistant = new AssistantPage(page)
    await new LoginPage(page).loginWithDex()
    await assistant.stubHarness({
      chat: options.chat,
      approve: { answer: 'Done: 1 email archived.' },
      refuse: { answer: 'Fine, nothing was archived.' }
    })
    const answer =
      options.holdFirstAnswer === true ? assistant.holdChat() : () => undefined
    const search = await new SearchPage(page).search(word)
    return { assistant, search, answer }
  }

  /** Puts the keyboard focus on `target`, from the toggle of the card, with Tab */
  async function tabTo(
    page: Page,
    assistant: AssistantPage,
    target: Locator
  ): Promise<void> {
    await assistant.toggle.focus()
    for (let step = 0; step < 8; step += 1) {
      if (await target.evaluate(el => el === document.activeElement)) return
      await page.keyboard.press('Tab')
    }
    await expect(target).toBeFocused()
  }

  for (const [name, width, height] of SIZES) {
    for (const kind of ['answer', 'request'] as const) {
      test(`ASSIST-06 on a ${name} the focus ring of the buttons under the answer (${kind}) is whole inside their row, and the card keeps its height`, async ({
        page,
        jmap
      }) => {
        const { assistant, search, answer } = await openCard(page, jmap, {
          width,
          height,
          isEnhanced: true,
          chat: [
            kind === 'answer'
              ? { answer: 'Found 1 invoice.' }
              : { answer: 'I can archive it.', pending_call: PENDING }
          ],
          holdFirstAnswer: true
        })
        const row = search.emailList.getByTestId('email-list-item').first()
        await expect(row).toBeVisible()
        await expect(assistant.card).toContainText('Working')
        const heights = [(await assistant.card.boundingBox())?.height]
        const rowTops = [(await row.boundingBox())?.y]

        answer()
        const buttons =
          kind === 'answer'
            ? assistant.card.getByRole('button', {
                name: /^(What do|Add a|Move to)/
              })
            : assistant.card.getByTestId(/assistant-(allow|refuse)/)
        await expect(buttons.first()).toBeVisible()
        heights.push((await assistant.card.boundingBox())?.height)
        rowTops.push((await row.boundingBox())?.y)

        // Every state before the user sends something is as high as the first
        expect(heights).toEqual([230, 230])
        expect(rowTops[1]).toBeCloseTo(rowTops[0] ?? -1, 0)

        for (const index of [0, (await buttons.count()) - 1]) {
          const button = buttons.nth(index)
          await tabTo(page, assistant, button)
          const ring = await button.evaluate(element => {
            const style = getComputedStyle(element)
            const reach =
              parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
            let holder: HTMLElement | null = element.parentElement
            while (
              holder !== null &&
              getComputedStyle(holder).overflowY === 'visible' &&
              getComputedStyle(holder).overflowX === 'visible'
            ) {
              holder = holder.parentElement
            }
            const own = element.getBoundingClientRect()
            const row = (
              holder ?? element.parentElement!
            ).getBoundingClientRect()
            return {
              outline: style.outlineStyle,
              width: parseFloat(style.outlineWidth),
              top: own.top - reach - row.top,
              bottom: row.bottom - (own.bottom + reach)
            }
          })
          expect(ring.outline).not.toBe('none')
          expect(ring.width).toBe(3)
          expect(ring.top).toBeGreaterThanOrEqual(0)
          expect(ring.bottom).toBeGreaterThanOrEqual(0)
        }
      })
    }

    test(`ASSIST-07 on a ${name} the enhanced focus ring of the reply field follows its pill, and a click anywhere in the pill focuses the input`, async ({
      page,
      jmap
    }) => {
      const { assistant } = await openCard(page, jmap, {
        width,
        height,
        isEnhanced: true,
        chat: [{ answer: 'Found 1 invoice.' }]
      })
      await expect(assistant.replyInput).toBeVisible()

      await tabTo(page, assistant, assistant.replyInput)

      const carriers = await assistant.replyInput.evaluate(input => {
        const found: {
          isInput: boolean
          border: number
          radius: number
          width: number
          holdsInput: boolean
        }[] = []
        for (
          let node: Element | null = input;
          node !== null &&
          node.getAttribute('data-testid') !== 'assistant-card';
          node = node.parentElement
        ) {
          const style = getComputedStyle(node)
          if (
            style.outlineStyle !== 'none' &&
            parseFloat(style.outlineWidth) > 0
          ) {
            found.push({
              isInput: node === input,
              border: parseFloat(style.borderTopWidth),
              radius: parseFloat(style.borderTopLeftRadius),
              width: parseFloat(style.outlineWidth),
              holdsInput: node.contains(input)
            })
          }
        }
        return found
      })
      // One ring, drawn by the pill: it has the border and the rounded corners
      expect(carriers).toHaveLength(1)
      const [ring] = carriers
      expect(ring?.isInput).toBe(false)
      expect(ring?.holdsInput).toBe(true)
      expect(ring?.width).toBe(3)
      expect(ring?.border).toBeGreaterThan(0)
      expect(ring?.radius).toBeGreaterThanOrEqual(10)
    })

    test(`ASSIST-09 on a ${name} a click anywhere in the pill of the reply field focuses the input`, async ({
      page,
      jmap
    }) => {
      const { assistant } = await openCard(page, jmap, {
        width,
        height,
        isEnhanced: true,
        chat: [{ answer: 'Found 1 invoice.' }]
      })
      await expect(assistant.replyInput).toBeVisible()

      for (const side of ['left', 'right'] as const) {
        await assistant.toggle.focus()
        const pill = await assistant.replyInput.evaluate(input => {
          let node: Element | null = input
          while (
            node !== null &&
            parseFloat(getComputedStyle(node).borderTopWidth) === 0
          ) {
            node = node.parentElement
          }
          const box = node?.getBoundingClientRect()
          return {
            x: box?.x ?? 0,
            y: box?.y ?? 0,
            w: box?.width ?? 0,
            h: box?.height ?? 0
          }
        })
        const x = side === 'left' ? pill.x + 6 : pill.x + pill.w - 6
        await page.mouse.click(x, pill.y + pill.h / 2)
        await expect(assistant.replyInput).toBeFocused()
      }
    })
  }

  test('ASSIST-08 the discreet focus of the reply field draws no ring around its input nor its pill', async ({
    page,
    jmap
  }) => {
    const { assistant } = await openCard(page, jmap, {
      width: 1440,
      height: 900,
      isEnhanced: false,
      chat: [{ answer: 'Found 1 invoice.' }]
    })
    await expect(assistant.replyInput).toBeVisible()

    await tabTo(page, assistant, assistant.replyInput)

    const rings = await assistant.replyInput.evaluate(input => {
      let count = 0
      for (
        let node: Element | null = input;
        node !== null && node.getAttribute('data-testid') !== 'assistant-card';
        node = node.parentElement
      ) {
        const style = getComputedStyle(node)
        if (
          style.outlineStyle !== 'none' &&
          parseFloat(style.outlineWidth) > 0
        ) {
          count += 1
        }
      }
      return count
    })
    expect(rings).toBe(0)
  })
})
