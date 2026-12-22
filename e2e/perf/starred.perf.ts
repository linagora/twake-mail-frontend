import { expect, test, type Page } from '@playwright/test'

import { INSTRUMENT_SCRIPT, JmapRecorder, RUNS, login, readPerfUser, report, waitInPage } from './support'

const LIST_ROW = '[data-testid="email-list-item"]'

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

/** Scrolls the list to its end, until a scroll loads no more rows */
async function scrollToEnd(page: Page, jmap: JmapRecorder): Promise<void> {
  let previousHeight = -1
  for (;;) {
    const height = await page.evaluate(() => {
      const scroller = document.querySelector('[data-testid="email-list"]')
      if (!(scroller instanceof HTMLElement)) throw new Error('No list')
      scroller.scrollTop = scroller.scrollHeight
      return scroller.scrollHeight
    })
    await jmap.idle(page, 1000)
    if (height === previousHeight) return
    previousHeight = height
  }
}

/** Rows the list holds (loaded), read from the height of its scroller */
async function loadedRows(page: Page): Promise<number> {
  return page.evaluate(rowSelector => {
    const scroller = document.querySelector('[data-testid="email-list"]')
    const row = document.querySelector(rowSelector)
    if (!(scroller instanceof HTMLElement) || !(row instanceof HTMLElement)) return 0
    return Math.round(scroller.scrollHeight / row.getBoundingClientRect().height)
  }, LIST_ROW)
}

/**
 * Starred with conversations on, on the perf user seeded with `PERF_THREADS=1` (about 8 % of
 * its 5 500 emails starred, 30 % of them replies): from the click on Starred to its first row,
 * then the whole list loaded by scrolling. Measures what grouping these views by conversation
 * costs (every page also reads the members of its threads). Each run in a fresh page.
 */
test('PERF-08 Starred with conversations on: first page and the whole list', async ({ browser }) => {
  const user = readPerfUser()
  test.skip(user.threads !== true, 'Needs the perf user seeded with PERF_THREADS=1')
  const m: Record<string, number[]> = {}
  const add = (name: string, value: number): void => {
    ;(m[`8. Starred: ${name}`] ??= []).push(value)
  }
  for (let run = 0; run < RUNS; run += 1) {
    const context = await browser.newContext()
    await context.addInitScript({ path: INSTRUMENT_SCRIPT })
    await context.addInitScript(() => {
      window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    })
    const page = await context.newPage()
    const jmap = new JmapRecorder(page)
    await login(page, user)
    await expect(page.locator(LIST_ROW).first()).toBeVisible()
    await jmap.idle(page)

    const beforeOpen = jmap.calls.length
    // The rows of the Inbox are marked: the first row of Starred is a new one
    await page.evaluate(rowSelector => {
      for (const row of document.querySelectorAll(rowSelector)) row.setAttribute('data-perf-old', '')
    }, LIST_ROW)
    const start = await page.evaluate(() => performance.now())
    const shown = waitInPage(page, `${LIST_ROW}:not([data-perf-old])`)
    // In the app: a reload would lose the session, kept in memory
    await page.evaluate(() => {
      window.history.pushState(null, '', '/starred')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    add('click → first row (ms)', (await shown) - start)
    await jmap.idle(page)
    const first = jmap.since(beforeOpen)
    add('first page: JMAP requests', first.length)
    add('first page: JMAP time, summed (ms)', sum(first.map(call => call.duration)))
    add('first page: response bytes (kB)', sum(first.map(call => call.responseBytes)) / 1024)

    const beforeScroll = jmap.calls.length
    await scrollToEnd(page, jmap)
    const all = jmap.since(beforeScroll)
    add('whole list: JMAP requests', all.length)
    add('whole list: JMAP time, summed (ms)', sum(all.map(call => call.duration)))
    add('whole list: response bytes (kB)', sum(all.map(call => call.responseBytes)) / 1024)
    add('whole list: rows', await loadedRows(page))
    await context.close()
  }
  report(m)
})
