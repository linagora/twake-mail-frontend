import type { Page } from '@playwright/test'

import { ComposerPage, LoginPage, MailboxPage } from '../pages'
import { expectNoA11yViolations } from '../support/a11y'
import { env } from '../support/env'
import { expect, test } from '../support/fixtures'

/**
 * The Twake Drive picker of the composer (`TDRIVE_ENABLED`), against the fake Twake Workplace of
 * the stack (docker/drive-picker.html and docker/nginx/sso.conf: token
 * exchange, apps with Drive, intent, a picker speaking the cozy-interapp
 * protocol, a file to download). The app signs in to the Workplace with the ID
 * token of the session: it must run in OIDC mode (Dex), with
 * docker/app-env-oidc.js and its WORKPLACE_FQDN_FALLBACK.
 *
 *   E2E_OIDC=1 E2E_APP_ENV=docker/app-env-oidc.js ./scripts/start.sh
 *   E2E_SUITE=oidc npx playwright test tests/drive.spec.ts
 *
 * The account is Dex's static alice: each spec deletes the draft it made.
 */

async function appRunsInOidcMode(): Promise<boolean> {
  try {
    const config = await (await fetch(`${env.baseUrl}/.env.js`)).text()
    return (
      /AUTH_MODE\s*=\s*'oidc'/.test(config) &&
      /WORKPLACE_FQDN_FALLBACK\s*=\s*'https:/.test(config) &&
      /TDRIVE_ENABLED\s*=\s*true/.test(config)
    )
  } catch {
    return false
  }
}

async function openDrivePicker(
  page: Page,
  mailbox: MailboxPage
): Promise<ComposerPage> {
  const composer = await mailbox.compose()
  await composer.root.getByTestId('composer-drive-button').click()
  const dialog = page.getByRole('dialog', { name: 'Twake Drive' })
  await expect(dialog).toBeVisible()
  const picker = page.frameLocator('[data-testid="drive-picker-frame"] iframe')
  await expect(
    picker.getByRole('button', { name: 'Add as link' })
  ).toBeEnabled()
  // One close button: Drive's, in its header; the dialog's only while it loads
  await expect(
    picker.getByRole('button', { name: 'Close Drive' })
  ).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: 'Close', exact: true })
  ).toHaveCount(0)
  return composer
}

/** The options the app sent to the picker (Drive's FilePickerConfig) */
async function pickerOptions(page: Page): Promise<Record<string, unknown>> {
  const text = await page
    .frameLocator('[data-testid="drive-picker-frame"] iframe')
    .locator('#options')
    .textContent()
  const parsed: unknown = JSON.parse(text ?? '{}')
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    ? Object.fromEntries(Object.entries(parsed))
    : {}
}

async function deleteDraft(composer: ComposerPage): Promise<void> {
  if (await composer.deleteDraftButton.isVisible()) {
    await composer.deleteDraftButton.click()
  } else {
    // On a phone, no footer: "Delete draft" is in the More menu
    const items = await composer.openMoreMenu()
    await items.filter({ hasText: 'Delete draft' }).click()
  }
  await expect(composer.root).toBeHidden()
}

test.describe('DRIVE Twake Drive picker', () => {
  test.beforeAll(async () => {
    expect(
      await appRunsInOidcMode(),
      'needs the app in OIDC mode with the fake Workplace: E2E_OIDC=1 E2E_APP_ENV=docker/app-env-oidc.js ./scripts/start.sh'
    ).toBe(true)
  })

  test(
    'DRIVE-01 "Attach from Drive" opens the picker in a named dialog (full screen on phones); "Add as link" inserts a Drive card, the focus back in the message',
    { tag: '@mobile' },
    async ({ page }) => {
      const mailbox = await new LoginPage(page).loginWithDex()
      const composer = await openDrivePicker(page, mailbox)
      await expectNoA11yViolations(page)
      // Both actions, as tmail-flutter: the user chooses in Drive
      const options = await pickerOptions(page)
      expect(options.sharingLink).toEqual({ label: 'Add as link' })
      expect(options.downloadLink).toMatchObject({ label: 'Add as attachment' })
      expect(options).not.toHaveProperty('displayCloseButton')

      await page
        .frameLocator('[data-testid="drive-picker-frame"] iframe')
        .getByRole('button', { name: 'Add as link' })
        .click()

      await expect(
        page.getByRole('dialog', { name: 'Twake Drive' })
      ).toBeHidden()
      const card = composer.editor.locator('a.tmail-file-link-card')
      await expect(card).toHaveAttribute(
        'href',
        `${new URL(env.oidcIssuer).origin}/e2e/drive/share/report`
      )
      await expect(card).toContainText('report.txt')
      // Back in the message, after the card
      await expect(composer.editor).toBeFocused()
      await deleteDraft(composer)
    }
  )

  test('DRIVE-02 "Add as attachment" downloads the file and attaches it', async ({
    page
  }) => {
    const mailbox = await new LoginPage(page).loginWithDex()
    const composer = await openDrivePicker(page, mailbox)

    await page
      .frameLocator('[data-testid="drive-picker-frame"] iframe')
      .getByRole('button', { name: 'Add as attachment' })
      .click()

    await expect(composer.attachments).toHaveCount(1)
    await expect(composer.attachments.first()).toContainText('report.txt')
    await expect(composer.attachments.first()).toHaveAttribute(
      'data-status',
      'done'
    )
    await deleteDraft(composer)
  })

  test('DRIVE-03 The close button of the picker closes it, the message unchanged', async ({
    page
  }) => {
    const mailbox = await new LoginPage(page).loginWithDex()
    const composer = await openDrivePicker(page, mailbox)

    await page
      .frameLocator('[data-testid="drive-picker-frame"] iframe')
      .getByRole('button', { name: 'Close Drive' })
      .click()
    await expect(page.getByRole('dialog', { name: 'Twake Drive' })).toBeHidden()

    // With the keyboard: Drive does not handle Escape, but one Shift+Tab out
    // of its first control lands on the dialog, where Escape closes it
    await composer.root.getByTestId('composer-drive-button').click()
    const picker = page.frameLocator(
      '[data-testid="drive-picker-frame"] iframe'
    )
    await expect(
      picker.getByRole('button', { name: 'Add as link' })
    ).toBeEnabled()
    await page.keyboard.press('Tab')
    await expect(
      picker.getByRole('button', { name: 'Close Drive' })
    ).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Twake Drive' })).toBeHidden()
    await expect(
      composer.root.getByTestId('composer-drive-button')
    ).toBeFocused()

    await expect(page.getByRole('dialog', { name: 'Twake Drive' })).toBeHidden()
    await expect(composer.editor.locator('a.tmail-file-link-card')).toHaveCount(
      0
    )
    await expect(composer.attachments).toHaveCount(0)
    await composer.close()
  })
  test(
    'DRIVE-04 The picker fills a centred dialog at the size it asks for, within the screen (full screen on phones); it says when the dialog may close',
    { tag: '@mobile' },
    async ({ page }) => {
      const mailbox = await new LoginPage(page).loginWithDex()
      await openDrivePicker(page, mailbox)
      const dialog = page.getByRole('dialog', { name: 'Twake Drive' })
      // The picker says by a message whether the dialog may close: Escape
      // waits until the app has it
      const expectClosable = async (isClosable: boolean): Promise<void> => {
        await expect(page.getByTestId('drive-picker-dialog')).toHaveAttribute(
          'data-closable',
          String(isClosable)
        )
      }
      const frame = page.getByTestId('drive-picker-frame').locator('iframe')
      const picker = page.frameLocator(
        '[data-testid="drive-picker-frame"] iframe'
      )
      const viewport = page.viewportSize()
      if (viewport === null) throw new Error('No viewport')
      const isPhone = viewport.width < 600

      // The frame fills the dialog, which is inside the screen
      const expectFrameBox = async (
        width: number,
        height: number
      ): Promise<void> => {
        await expect
          .poll(async () => {
            const box = await frame.boundingBox()
            return box === null
              ? null
              : [Math.round(box.width), Math.round(box.height)]
          })
          .toEqual([width, height])
        const box = await frame.boundingBox()
        if (box === null) throw new Error('No frame')
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
        if (!isPhone) {
          // Centred
          expect(
            Math.abs(box.x + box.width / 2 - viewport.width / 2)
          ).toBeLessThanOrEqual(1)
          expect(
            Math.abs(box.y + box.height / 2 - viewport.height / 2)
          ).toBeLessThanOrEqual(1)
        }
      }

      // 900 × 800 by default, the screen minus 16 px around at most
      await expectFrameBox(
        isPhone ? viewport.width : Math.min(900, viewport.width - 32),
        isPhone ? viewport.height : Math.min(800, viewport.height - 32)
      )
      await picker.getByRole('button', { name: 'Ask for 640 × 480' }).click()
      await expectFrameBox(
        isPhone ? viewport.width : 640,
        isPhone ? viewport.height : 480
      )

      // Drive draws its own cross: allowing to close adds none
      await picker.getByRole('button', { name: 'Allow closing' }).click()
      await expect(
        dialog.getByRole('button', { name: 'Close', exact: true })
      ).toHaveCount(0)
      // Busy: Escape, outside the frame, leaves the dialog open
      await picker.getByRole('button', { name: 'Forbid closing' }).click()
      await expectClosable(false)
      await dialog.focus()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeVisible()
      await picker.getByRole('button', { name: 'Allow closing' }).click()
      await expectClosable(true)
      await dialog.focus()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(page.getByTestId('composer-drive-button')).toBeFocused()
    }
  )

  test('DRIVE-05 Until the picker is ready, the dialog shows its skeleton, which the picker then replaces in the same box', async ({
    page
  }) => {
    // The picker page waits until the test lets it through
    let release: () => void = () => undefined
    const released = new Promise<void>(resolve => {
      release = resolve
    })
    await page.route('**/e2e/drive/picker.html', async route => {
      await released
      await route.continue()
    })
    const mailbox = await new LoginPage(page).loginWithDex()
    const composer = await mailbox.compose()
    await composer.root.getByTestId('composer-drive-button').click()

    const dialog = page.getByRole('dialog', { name: 'Twake Drive' })
    const box = page.getByTestId('drive-picker-frame')
    const skeleton = page.getByTestId('drive-picker-skeleton')
    await expect(skeleton).toBeVisible()
    await expect(box).toHaveAttribute('aria-busy', 'true')
    await expect(
      dialog.getByRole('status').filter({ hasText: 'Opening Twake Drive' })
    ).toBeAttached()
    const loadingBox = await box.boundingBox()
    await expectNoA11yViolations(page)

    release()
    const picker = page.frameLocator(
      '[data-testid="drive-picker-frame"] iframe'
    )
    await expect(
      picker.getByRole('button', { name: 'Add as link' })
    ).toBeEnabled()
    await expect(skeleton).toHaveCount(0)
    await expect(box).toHaveAttribute('aria-busy', 'false')
    // No jump: the picker takes the box of the skeleton
    expect(await box.boundingBox()).toEqual(loadingBox)
    await picker.getByRole('button', { name: 'Close Drive' }).click()
    await expect(dialog).toBeHidden()
    await deleteDraft(composer)
  })
})
