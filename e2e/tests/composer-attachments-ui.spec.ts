import type { Page } from '@playwright/test'

import { LoginPage } from '../pages'
import { expectNoA11yViolations } from '../support/a11y'
import { expect, test } from '../support/fixtures'
import type { JmapClient } from '../support/jmap'

function textFile(name: string): {
  name: string
  mimeType: string
  buffer: Buffer
} {
  return { name, mimeType: 'text/plain', buffer: Buffer.from(name) }
}

/** Holds the uploads of the page until `release()` */
async function holdUploads(page: Page): Promise<() => void> {
  let release = (): void => undefined
  const gate = new Promise<void>(resolve => {
    release = resolve
  })
  await page.route('**/upload/**', async route => {
    await gate
    await route.continue()
  })
  return release
}

async function setSignature(jmap: JmapClient, html: string): Promise<void> {
  const accountId = await jmap.accountId()
  const [identities] = await jmap.request([
    ['Identity/get', { accountId, ids: null }, 'i']
  ])
  const id = (identities?.[1].list as { id: string }[])[0]?.id ?? ''
  await jmap.request([
    [
      'Identity/set',
      { accountId, update: { [id]: { htmlSignature: html } } },
      's'
    ]
  ])
}

test.describe('CMP: attachments, signature and recipient chips of the composer', () => {
  test('CMP-71 the files are chips with their state; a long list folds and unfolds', async ({
    page,
    user
  }) => {
    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    for (const name of ['a.pdf', 'b.doc', 'c.zip', 'd.txt']) {
      await composer.attachFile(textFile(name))
    }
    await expect(composer.attachments.first()).toContainText('Uploaded')
    await expectNoA11yViolations(page)

    // All shown, with "Hide N" folding them to the files of one row, as a
    // received email
    await expect(composer.attachments).toHaveCount(4)
    const toggle = composer.root.getByTestId('composer-attachments-toggle')
    await expect(toggle).toHaveText(/^Hide \d$/)
    const hidden = Number((await toggle.textContent())?.slice(5))
    // The tooltip of the attach button, still under the mouse, covers the
    // toggle above it
    await page.mouse.move(0, 0)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await toggle.click()
    await expect(composer.attachments).toHaveCount(4 - hidden)
    await expect(toggle).toHaveText(`Show +${String(hidden)} more`)
    await expectNoA11yViolations(page)
    await toggle.click()
    await expect(composer.attachments).toHaveCount(4)
  })

  test('CMP-72 more than 9 files uploading at once are listed in a popup on a desktop', async ({
    page,
    user
  }) => {
    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    const release = await holdUploads(page)
    const names = Array.from(
      { length: 10 },
      (_, index) => `f${String(index)}.txt`
    )
    await composer.root
      .getByTestId('composer-file-input')
      .setInputFiles(names.map(textFile))

    const popup = page.getByRole('region', { name: 'Uploading 10 files' })
    await expect(popup).toBeVisible()
    await expect(popup.getByRole('progressbar')).toHaveCount(10)
    await expect(composer.attachments).toHaveCount(0)
    await expectNoA11yViolations(page)

    release()
    await expect(popup).toBeHidden({ timeout: 20_000 })
    // Folded to one row once uploaded: the list still names them all
    await expect(
      composer.root.getByRole('list', { name: 'Attachments (10)' })
    ).toBeVisible()
  })

  test('CMP-73 a failed upload says so and is sent again with its Retry button', async ({
    page,
    user
  }) => {
    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    let failures = 1
    await page.route('**/upload/**', async route => {
      if (failures > 0) {
        failures -= 1
        await route.fulfill({ status: 500, body: 'no' })
        return
      }
      await route.continue()
    })
    await composer.root
      .getByTestId('composer-file-input')
      .setInputFiles(textFile('retry.txt'))

    await expect(composer.attachments).toHaveAttribute('data-status', 'failed')
    await expect(composer.attachments).toContainText('Upload failed')
    await expectNoA11yViolations(page)
    await composer.root.getByRole('button', { name: 'Retry retry.txt' }).click()
    await expect(composer.attachments).toHaveAttribute('data-status', 'done', {
      timeout: 20_000
    })
  })

  test('CMP-74 the signature folds from the button of its --- line', async ({
    page,
    user,
    jmap
  }) => {
    await setSignature(jmap, '<p>CARD_SIGNATURE <b>Alice</b></p>')
    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()

    const toggle = composer.root.getByTestId('composer-signature-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(toggle).toHaveAccessibleName('Hide signature')
    await expect(composer.root.getByText('CARD_SIGNATURE')).toBeVisible()
    await expectNoA11yViolations(page)
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle).toHaveAccessibleName('Show signature')
    await expect(toggle).toBeFocused()
    await expect(composer.root.getByText('CARD_SIGNATURE')).toBeHidden()
    await expect(composer.root.getByText('---', { exact: true })).toBeVisible()
    await toggle.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(toggle).toBeFocused()
    await expect(composer.root.getByText('CARD_SIGNATURE')).toBeVisible()
    await toggle.click()
    // Folded in the view only: the message still carries it
    expect(await composer.editorHtml()).toContain('CARD_SIGNATURE')
  })

  test('CMP-75 the folded recipients are chips with a "+N" counter; a click unfolds them into To', async ({
    page,
    user
  }) => {
    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    const emails = Array.from(
      { length: 8 },
      (_, index) => `person.with.a.long.name.${String(index)}@example.com`
    )
    await composer.fill({ to: emails, subject: 'Chips' })
    await composer.subjectInput.click()

    await expect(composer.recipientsSummary).toBeVisible()
    await expect(composer.recipientsSummary).toContainText(/\+\d/)
    await expect(composer.recipientsSummary).toHaveAccessibleName(
      new RegExp(`Show all the recipients: ${emails[0] ?? ''}`)
    )
    await expectNoA11yViolations(page)

    await composer.recipientsSummary.click()
    await expect(composer.recipientInput('to')).toBeFocused()
    // Past three rows, "+N" stands for the others
    const shown = await composer.recipients('to').count()
    expect(shown).toBeLessThan(8)
    await expect(composer.root.getByTestId('composer-to-more')).toHaveText(
      `+${String(8 - shown)}`
    )
    // The chips are out of the tab order, the keyboard moves between them;
    // reaching one behind "+N" shows them all
    await page.keyboard.press('ArrowLeft')
    await expect(composer.recipients('to')).toHaveCount(8)
    await expect(composer.recipients('to').last()).toBeFocused()
    await expectNoA11yViolations(page)
  })

  test('CMP-76 on a phone, more than 9 uploads stay chips in the list, no popup', async ({
    page,
    user
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    const release = await holdUploads(page)
    const names = Array.from(
      { length: 10 },
      (_, index) => `p${String(index)}.txt`
    )
    await composer.root
      .getByTestId('composer-file-input')
      .setInputFiles(names.map(textFile))

    await expect(composer.attachments).toHaveCount(10)
    await expect(page.getByRole('region', { name: /Uploading/ })).toHaveCount(0)
    release()
    await expect(composer.attachments.last()).toHaveAttribute(
      'data-status',
      'done',
      { timeout: 20_000 }
    )
  })

  test('CMP-77 files dragged over the composer show the drop panel; dropping them attaches them', async ({
    page,
    user
  }) => {
    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    const zone = composer.root.getByTestId('composer-drop-zone')
    const dataTransfer = await page.evaluateHandle(() => {
      const transfer = new DataTransfer()
      transfer.items.add(new File(['dropped'], 'dropped.txt', { type: 'text/plain' }))
      return transfer
    })

    await zone.dispatchEvent('dragenter', { dataTransfer })
    await expect(zone.getByText('Drop file here to attach them')).toBeVisible()
    await zone.dispatchEvent('drop', { dataTransfer })
    await expect(zone.getByText('Drop file here to attach them')).toBeHidden()
    await expect(composer.attachments).toHaveCount(1)
    await expect(composer.attachments).toContainText('dropped.txt')
  })
})

/** Every optional line of the To line stays reachable, whatever the width */
for (const width of [360, 390, 820]) {
  test(
    `CMP-78 at ${String(width)} px the From, Cc, Bcc and Reply to lines can all be opened, inside the window`,
    { tag: '@mobile' },
    async ({ page, user, jmap }) => {
      const accountId = await jmap.accountId()
      await jmap.request([
        [
          'Identity/set',
          {
            accountId,
            create: { work: { name: 'Work', email: user.email } }
          },
          's'
        ]
      ])
      await page.setViewportSize({ width, height: width === 820 ? 1180 : 844 })
      const mailbox = await new LoginPage(page).loginAs(user)
      const composer = await mailbox.compose()
      await composer.addRecipient('to', 'a.very.long.recipient.name@example.com')

      const expectInside = async (
        locator: ReturnType<typeof composer.recipientInput>
      ): Promise<void> => {
        await expect(locator).toBeVisible()
        const box = await locator.boundingBox()
        expect(box).not.toBeNull()
        expect((box?.x ?? -1) >= 0).toBe(true)
        expect((box?.x ?? 0) + (box?.width ?? 0) <= width).toBe(true)
      }

      if (width < 600) {
        const more = composer.root.getByTestId('composer-show-more-fields-button')
        await expectInside(more)
        await expectNoA11yViolations(page)
        await more.focus()
        await page.keyboard.press('Enter')
        await expect(composer.recipientInput('cc')).toBeFocused()
        for (const field of ['cc', 'bcc', 'reply-to'] as const) {
          await expectInside(composer.recipientInput(field))
        }
        await expectInside(composer.identitySelect)
      } else {
        for (const id of ['from', 'cc', 'bcc', 'reply-to']) {
          await expectInside(composer.root.getByTestId(`composer-show-${id}-button`))
        }
        for (const id of ['cc', 'bcc', 'reply-to'] as const) {
          await composer.root.getByTestId(`composer-show-${id}-button`).click()
          await expectInside(composer.recipientInput(id))
        }
        await composer.showField('reply-to')
        await expectInside(composer.recipientInput('reply-to'))
        await composer.root.getByTestId('composer-show-from-button').click()
        await expectInside(composer.identitySelect)
      }
      await expectNoA11yViolations(page)
    }
  )
}
