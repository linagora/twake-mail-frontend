import type { Page } from '@playwright/test'

import { LoginPage } from '../pages'
import { expect, test } from '../support/fixtures'

/**
 * The boxes between the open conversation and the main content that scroll
 * without being positioned: the absolute children of the conversation (the
 * text of a warning kept for screen readers) are then placed by the main
 * content, which they stretch, and it scrolls the whole page past the end
 */
async function unanchoredScrollers(page: Page): Promise<string[]> {
  return page.getByTestId('conversation-view').evaluate(view => {
    const found: string[] = []
    for (
      let element = view.parentElement;
      element !== null && element.dataset.testid !== 'main-content';
      element = element.parentElement
    ) {
      const style = getComputedStyle(element)
      if (
        /(auto|scroll)/.test(style.overflowY) &&
        style.position === 'static'
      ) {
        found.push(String(element.className).slice(0, 60))
      }
    }
    return found
  })
}

const LONG_TEXT = Array.from(
  { length: 60 },
  (_, index) => `Line ${String(index + 1)} of a long message.`
).join('\n')

for (const layout of [
  { name: 'alone', viewport: { width: 1280, height: 720 } },
  { name: 'beside the list', viewport: { width: 1024, height: 768 } }
]) {
  test.describe(`the reading pane ${layout.name}`, () => {
    test.use({ viewport: layout.viewport })

    test(
      'THR-23 places the absolute content of a conversation in the scrolling pane, not the page',
      { tag: '@desktop-only' },
      async ({ page, user, jmap }) => {
        // Unread messages, so expanded, with the warning of a suspicious
        // sender, whose level is text kept for screen readers, absolutely
        // positioned
        for (let number = 1; number <= 4; number += 1) {
          const previous = `long-${String(number - 1)}@example.com`
          const mime = [
            'From: Bob Martin <bob@example.com>',
            `To: ${user.email}`,
            `Subject: ${number === 1 ? '' : 'Re: '}Long message`,
            `Date: 0${String(number)} Dec 2024 10:00:00 +0000`,
            `Message-ID: <long-${String(number)}@example.com>`,
            ...(number === 1
              ? []
              : [`In-Reply-To: <${previous}>`, `References: <${previous}>`]),
            'X-TWP-Message: level:warn code:suspicious-sender Check the sender',
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            '',
            LONG_TEXT
          ].join('\r\n')
          await jmap.importEmlContent(Buffer.from(mime), 'inbox', {
            keywords: {},
            receivedAt: `2024-12-0${String(number)}T10:00:00Z`
          })
        }
        const mailbox = await new LoginPage(page).loginAs(user)
        await mailbox.emailRowLink('Re: Long message').click()
        await expect(
          page.getByText('This email is from an external sender', {
            exact: false
          })
        ).not.toHaveCount(0)

        expect.soft(await unanchoredScrollers(page)).toEqual([])
        const main = page.getByTestId('main-content')
        const mainScroll = (): Promise<number[]> =>
          main.evaluate(element => [
            element.scrollHeight - element.clientHeight,
            element.scrollTop
          ])
        expect.soft(await mainScroll()).toEqual([0, 0])

        // The wheel at the bottom of the pane leaves the page where it is
        const box = await main.boundingBox()
        if (box === null) throw new Error('No main content')
        await page.mouse.move(box.x + box.width - 60, box.y + box.height / 2)
        for (let turn = 0; turn < 20; turn += 1) {
          await page.mouse.wheel(0, 800)
        }
        await expect(
          page.getByTestId('conversation-view').getByRole('group').last()
        ).toBeInViewport()
        expect(await mainScroll()).toEqual([0, 0])
      }
    )
  })
}
