// Makes the pictures of "Make Twake Mail yours"
// (public/assets/images/personalize/*.webp): the email list with and without
// the background of the read emails, an open email with and without the
// reading pane, in light and dark, with fictional emails.
//
//   E2E_APP_DIR=../apps/private/dist ./scripts/start.sh
//   node scripts/personalize-previews.mjs
//
// E2E_APP_URL and E2E_WEBADMIN_URL point at another stack (defaults: the
// ports of start.sh). The account it creates is removed at the end.
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

const APP = process.env.E2E_APP_URL ?? 'http://127.0.0.1:18302'
const WEBADMIN = process.env.E2E_WEBADMIN_URL ?? 'http://127.0.0.1:18301'
const OUT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/assets/images/personalize'
)
const USER = `previews-${Date.now()}@example.com`
const PASSWORD = 'secret'
const AUTH = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`
// 8:5, twice the width a card of the dialog takes
const WIDTH = 560
const HEIGHT = 350

const EMAILS = [
  ['Bob Dupont', 'bob@example.com', 'Sprint 48 planning', 'Hi Alice, here is the plan for next week.', false],
  ['Claire Petit', 'claire@example.com', 'Product meeting notes', 'The notes are attached, tell me if I missed anything.', true],
  ['David Leroy', 'david@example.com', 'Re: Home page mockups', 'The new mockups are ready for review.', false],
  ['Emma Moreau', 'emma@example.com', 'Design workshop on Thursday', 'Join us on Thursday at 2 pm, room Lumière.', true],
  ['Fabien Roux', 'fabien@example.com', 'November invoice', 'Please find the November invoice attached.', false],
  ['Gaëlle Simon', 'gaelle@example.com', 'Access to the shared Drive', 'I cannot open the shared folder of the team.', true],
  ['Hugo Laurent', 'hugo@example.com', 'Lunch on Friday?', 'Shall we have lunch with the team on Friday?', false],
  ['Inès Garnier', 'ines@example.com', 'Feedback on version 2.3', 'A few notes after a week with version 2.3.', false]
]

async function jmap(methodCalls) {
  const response = await fetch(`${APP}/jmap`, {
    method: 'POST',
    headers: { Authorization: AUTH, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      using: ['urn:ietf:params:jmap:core', 'urn:ietf:params:jmap:mail'],
      methodCalls
    })
  })
  if (!response.ok) throw new Error(`JMAP ${response.status}`)
  return (await response.json()).methodResponses
}

async function seed() {
  const created = await fetch(`${WEBADMIN}/users/${USER}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: PASSWORD })
  })
  if (!created.ok) throw new Error(`WebAdmin ${created.status}`)
  const session = await (
    await fetch(`${APP}/jmap/session`, { headers: { Authorization: AUTH } })
  ).json()
  const accountId = Object.keys(session.accounts)[0]
  const [[, { list }]] = await jmap([['Mailbox/get', { accountId }, '0']])
  const inbox = list.find(mailbox => mailbox.role === 'inbox').id
  const now = Date.now()
  const create = Object.fromEntries(
    EMAILS.map(([name, email, subject, text, isUnread], index) => [
      `m${index}`,
      {
        mailboxIds: { [inbox]: true },
        keywords: isUnread ? {} : { $seen: true },
        from: [{ name, email }],
        to: [{ name: 'Alice Martin', email: USER }],
        subject,
        receivedAt: new Date(now - (3 * index + 1) * 3_600_000).toISOString().replace(/\.\d+Z$/, 'Z'),
        bodyValues: { b: { value: text } },
        textBody: [{ partId: 'b', type: 'text/plain' }]
      }
    ])
  )
  await jmap([['Email/set', { accountId, create }, '0']])
}

async function toWebp(page, png) {
  const data = await page.evaluate(
    async ({ base64, width, height }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${base64}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, 0, 0, width, height)
      return canvas.toDataURL('image/webp', 0.82).split(',')[1]
    },
    { base64: png.toString('base64'), width: WIDTH, height: HEIGHT }
  )
  return Buffer.from(data, 'base64')
}

async function shoot(browser, scheme, { readBackground, splitView, openEmail }) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'en-US' })
  await page.addInitScript(
    ([theme, read, split]) => {
      localStorage.setItem('twake-mail.preferences.theme', theme)
      localStorage.setItem('twake-mail.preferences.readBackground', String(read))
      localStorage.setItem('twake-mail.preferences.splitView', String(split))
      localStorage.setItem('twake-mail.personalized', JSON.stringify(['highlight-unread', 'split-view']))
    },
    [scheme, readBackground, splitView]
  )
  await page.goto(APP)
  await page.getByTestId('login-username-input').fill(USER)
  await page.getByTestId('login-password-input').fill(PASSWORD)
  await page.getByTestId('login-submit-button').click()
  await page.getByTestId('email-list-item').first().waitFor()
  await page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), scheme)
  if (openEmail) await page.getByTestId('email-list-item').nth(1).click()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1500)
  // The list alone for the background; the whole window for the pane
  const clip = openEmail
    ? { x: 0, y: 0, width: 1280, height: 800 }
    : await page.getByTestId('email-list').boundingBox().then(box => ({ x: box.x, y: box.y, width: 640, height: 400 }))
  const webp = await toWebp(page, await page.screenshot({ clip }))
  await page.close()
  return webp
}

await seed()
await mkdir(OUT, { recursive: true })
const browser = await chromium.launch()
try {
  for (const scheme of ['light', 'dark']) {
    const shots = {
      'highlight-unread-off': { readBackground: false, splitView: false, openEmail: false },
      'highlight-unread-on': { readBackground: true, splitView: false, openEmail: false },
      'split-view-off': { readBackground: false, splitView: false, openEmail: true },
      'split-view-on': { readBackground: false, splitView: true, openEmail: true }
    }
    for (const [name, options] of Object.entries(shots)) {
      const file = path.join(OUT, `${name}-${scheme}.webp`)
      await writeFile(file, await shoot(browser, scheme, options))
      console.log(file)
    }
  }
} finally {
  await browser.close()
  await fetch(`${WEBADMIN}/users/${USER}`, { method: 'DELETE' })
}
