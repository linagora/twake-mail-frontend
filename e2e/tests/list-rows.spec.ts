import { ComposerPage, ConversationPage, LoginPage } from '../pages'
import { expectNoA11yViolations } from '../support/a11y'
import { addReplyInInbox } from '../support/conversation'
import { expect, test } from '../support/fixtures'

test.describe('LST email list rows', () => {
  test('LST-01 a row with labels stays on one line, chips before the subject', async ({
    page,
    user,
    jmap
  }) => {
    const label = await jmap.createLabel('Design', '#1f9d3a')
    await jmap.sendEmail({
      to: user.email,
      subject: 'Labelled row',
      text: 'A body that gives the row a preview'
    })
    const email = await jmap.waitForEmail({ subject: 'Labelled row' })
    await jmap.setKeywords(email.id, { [label.keyword]: true })
    const mailbox = await new LoginPage(page).loginAs(user)
    const row = mailbox.emailRow('Labelled row')
    await expect(row.getByTestId('label-chip')).toBeVisible()

    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'compact rows have several lines'
    )
    const rowBox = await row.boundingBox()
    const chipBox = await row.getByTestId('label-chip').boundingBox()
    const subjectBox = await row
      .getByTestId('email-list-item-subject')
      .boundingBox()
    const previewBox = await row
      .getByTestId('email-list-item-preview')
      .boundingBox()
    expect(rowBox?.height).toBeLessThan(60)
    expect(chipBox?.x).toBeLessThan(subjectBox?.x ?? 0)
    expect(Math.abs((chipBox?.y ?? 0) - (subjectBox?.y ?? 99))).toBeLessThan(12)
    expect(Math.abs((previewBox?.y ?? 0) - (subjectBox?.y ?? 99))).toBeLessThan(
      8
    )
    await expectNoA11yViolations(page)
  })

  test('LST-02 the actions replace the date on hover and on keyboard focus', async ({
    page,
    user,
    jmap
  }) => {
    await jmap.sendEmail({ to: user.email, subject: 'Hover me', text: 'Hi' })
    await jmap.waitForEmail({ subject: 'Hover me' })
    const mailbox = await new LoginPage(page).loginAs(user)
    const row = mailbox.emailRow('Hover me')
    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'compact rows have no hover actions'
    )
    // The opacity is on the group of actions, and on the box around the date
    const remove = row.locator('[data-row-actions]')
    const date = row.getByTestId('email-list-item-date').locator('..')

    await page.mouse.move(0, 0)
    await expect(remove).toHaveCSS('opacity', '0')
    await expect(date).toHaveCSS('opacity', '1')
    await row.hover()
    await expect(remove).toHaveCSS('opacity', '1')
    await expect(date).toHaveCSS('opacity', '0')
    await expect(row.getByTestId('email-list-item-toggle-seen')).toBeVisible()
    await expect(row.getByTestId('email-list-item-more')).toBeVisible()

    await page.mouse.move(0, 0)
    await expect(remove).toHaveCSS('opacity', '0')
    // Lazy: the actions leave the DOM with the pointer, and come back as
    // soon as the row takes the keyboard focus
    await expect(row.getByTestId('email-list-item-toggle-seen')).toHaveCount(0)
    await row.getByTestId('email-list-item-star').focus()
    await row.getByTestId('email-list-item-toggle-seen').focus()
    await expect(remove).toHaveCSS('opacity', '1')
  })

  test('LST-03 a row says, as tmail-flutter, that its email was answered', async ({
    page,
    user,
    jmap
  }) => {
    await jmap.sendEmail({ to: user.email, subject: 'Answer me', text: 'Hi' })
    const email = await jmap.waitForEmail({ subject: 'Answer me' })
    await jmap.setKeywords(email.id, { $answered: true })
    const mailbox = await new LoginPage(page).loginAs(user)
    const row = mailbox.emailRow('Answer me')
    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'compact rows show no answered state'
    )

    const answered = row.getByTestId('email-list-item-answered')
    await expect(answered).toHaveAccessibleName('Replied message')
    // Above the link stretched over the row: the pointer reaches its tooltip
    await answered.hover()
    await expect(page.getByRole('tooltip')).toHaveText('Replied message')
  })

  test('LST-04 the hover actions open the email in a tab of its own, and move it', async ({
    page,
    user,
    jmap
  }) => {
    await jmap.sendEmail({ to: user.email, subject: 'Elsewhere', text: 'Hi' })
    const email = await jmap.waitForEmail({ subject: 'Elsewhere' })
    const mailbox = await new LoginPage(page).loginAs(user)
    const row = mailbox.emailRow('Elsewhere')
    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'compact rows have no hover actions'
    )

    await row.hover()
    const popup = page.waitForEvent('popup')
    await row.getByTestId('email-list-item-open-in-new-tab').click()
    const tab = await popup
    await expect(tab).toHaveURL(new RegExp(`/email/${email.id}$`))
    // The credentials of a basic login live in the memory of the first tab,
    // which hands them over to the new one: it lands on the email (shown with
    // its conversation, the default), no sign-in
    await new ConversationPage(tab).expectLoaded('Elsewhere')
    await expect(tab.getByRole('form', { name: 'Sign In' })).toHaveCount(0)
    await tab.close()

    await row.hover()
    await row.getByTestId('email-list-item-move').click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test('LST-05 the toolbar and the rows have the measures of twake-mui', async ({
    page,
    user,
    jmap
  }) => {
    await jmap.sendEmail({ to: user.email, subject: 'Measured', text: 'Hi' })
    await jmap.waitForEmail({ subject: 'Measured' })
    const mailbox = await new LoginPage(page).loginAs(user)
    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'compact rows have other measures'
    )
    const row = mailbox.emailRow('Measured')
    const box = async (locator: ReturnType<typeof row.locator>) => {
      const found = await locator.boundingBox()
      expect(found).not.toBeNull()
      return found ?? { x: 0, y: 0, width: 0, height: 0 }
    }

    const toolbar = page.getByTestId('list-toolbar')
    const rowBox = await box(row)
    const toolbarBox = await box(toolbar)
    const refresh = await box(page.getByTestId('list-refresh-button'))
    const selectAll = await box(page.getByTestId('list-select-all-button'))
    // The toolbar and the rows span the card, 16 px above the buttons (a 32 px
    // refresh, 32 px text buttons as wide as "Select all", ~100 px in the
    // Figma), 16 px apart
    expect(rowBox.x).toBe(toolbarBox.x)
    expect(refresh.width).toBe(32)
    expect(refresh.height).toBe(32)
    expect(selectAll.height).toBe(32)
    expect(selectAll.width).toBeLessThan(110)
    expect(selectAll.y - toolbarBox.y).toBe(16)
    expect(selectAll.x - (refresh.x + refresh.width)).toBe(16)
    // 44 px rows, the checkbox and the star in 32 px areas
    expect(rowBox.height).toBe(44)
    const checkbox = await box(row.getByTestId('email-list-item-checkbox'))
    expect(checkbox.width).toBeCloseTo(32, 0)
    expect(checkbox.height).toBeCloseTo(32, 0)
    const star = await box(row.getByTestId('email-list-item-star'))
    expect([star.width, star.height]).toEqual([32, 32])
    // The 20 px avatar of the sender
    const avatar = await box(row.getByTestId('email-list-item-avatar'))
    expect([avatar.width, avatar.height]).toEqual([20, 20])
  })

  test('LST-11 selecting emails keeps the height of the toolbar and the place of the list', async ({
    page,
    user,
    jmap
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop toolbar')
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const subject of ['Kept in place', 'Kept in place too']) {
      await jmap.sendEmail({ to: user.email, subject, text: 'Hi' })
    }
    await jmap.waitForEmail({ subject: 'Kept in place too' })
    const mailbox = await new LoginPage(page).loginAs(user)
    const row = mailbox.emailRow('Kept in place too')
    await expect(row).toBeVisible()

    const expectInPlace = async (toolbarId: string): Promise<void> => {
      const toolbar = await page.getByTestId(toolbarId).boundingBox()
      const rowBox = await row.boundingBox()
      expect(toolbar?.height).toBe(65)
      expect(rowBox?.y).toBe((toolbar?.y ?? 0) + 65)
    }
    const clear = page.getByTestId('selection-toolbar-clear')

    await expectInPlace('list-toolbar')
    await row.getByTestId('email-list-item-checkbox').click()
    await expectInPlace('selection-toolbar')
    await clear.click()
    await expectInPlace('list-toolbar')
    await page.getByTestId('list-select-all-button').click()
    await expectInPlace('selection-toolbar')
    await clear.click()
    await expectInPlace('list-toolbar')
  })
})

test.describe('LST labels in the list rows', () => {
  test(
    'LST-06 a row shows one label chip then "+N" naming the others at the end of the preview on a phone and a tablet, three chips before the subject without growing the row on a desktop',
    { tag: '@mobile' },
    async ({ page, user, jmap }) => {
      const design = await jmap.createLabel('Design', '#2196F3')
      const urgent = await jmap.createLabel('Urgent', '#F44336')
      const personal = await jmap.createLabel('Personal', '#4CAF50')
      for (const subject of ['Plain row', 'Three labels row']) {
        await jmap.sendEmail({
          to: user.email,
          subject,
          text: 'A body that gives the row a preview of some length'
        })
      }
      const email = await jmap.waitForEmail({ subject: 'Three labels row' })
      await jmap.waitForEmail({ subject: 'Plain row' })
      await jmap.setKeywords(email.id, {
        [design.keyword]: true,
        [urgent.keyword]: true,
        [personal.keyword]: true
      })
      const mailbox = await new LoginPage(page).loginAs(user)
      const row = mailbox.emailRow('Three labels row')

      // The desktop size of the app starts at 1200 px
      const isDesktop = (page.viewportSize()?.width ?? 0) >= 1200
      if (isDesktop) {
        // As tmail-flutter: up to 3 tags on a desktop
        await expect(row.getByTestId('label-chip')).toHaveText([
          'Design',
          'Personal',
          'Urgent'
        ])
        await expect(row.getByTestId('label-chip-more')).toHaveCount(0)
      } else {
        await expect(row.getByTestId('label-chip')).toHaveCount(1)
        await expect(row.getByTestId('label-chip')).toHaveText('Design')
        await expect(row.getByTestId('label-chip-more')).toHaveText('+2')
        // The hidden labels are named for assistive technologies
        await expect(
          row.getByRole('list', { name: 'Labels of the email' })
        ).toContainText('2 more labels: Personal, Urgent')
      }
      const rowBox = await row.boundingBox()
      const chipBox = await row
        .getByTestId('label-chip')
        .first()
        .boundingBox()
      const subjectBox = await row
        .getByTestId('email-list-item-subject')
        .boundingBox()
      const previewBox = await row
        .getByTestId('email-list-item-preview')
        .boundingBox()
      if (!isDesktop) {
        // Phones and tablets: the chips end the preview line, inside the row
        expect(chipBox?.y ?? 0).toBeGreaterThan(subjectBox?.y ?? 0)
        expect(chipBox?.y ?? 0).toBeGreaterThanOrEqual(previewBox?.y ?? 0)
        expect((chipBox?.x ?? 0) + (chipBox?.width ?? 0)).toBeLessThanOrEqual(
          (rowBox?.x ?? 0) + (rowBox?.width ?? 0)
        )
        expect((chipBox?.y ?? 0) + (chipBox?.height ?? 0)).toBeLessThanOrEqual(
          (rowBox?.y ?? 0) + (rowBox?.height ?? 0)
        )
      } else {
        // A desktop: the row is as high as one without labels
        const plainBox = await mailbox.emailRow('Plain row').boundingBox()
        expect(
          Math.abs((rowBox?.height ?? 0) - (plainBox?.height ?? 99))
        ).toBeLessThan(1)
        expect(chipBox?.x).toBeLessThan(subjectBox?.x ?? 0)
        // The three chips stay before the subject, on its line
        const lastChipBox = await row
          .getByTestId('label-chip')
          .last()
          .boundingBox()
        expect(
          (lastChipBox?.x ?? 0) + (lastChipBox?.width ?? 0)
        ).toBeLessThanOrEqual(subjectBox?.x ?? 0)
      }
      await expectNoA11yViolations(page)
    }
  )

  test('LST-07 the row of a conversation shows the labels of the email that stands for it (the last one), as tmail-flutter', async ({
    page,
    user,
    jmap
  }) => {
    const older = await jmap.createLabel('Older', '#2196F3')
    const latest = await jmap.createLabel('Latest', '#F44336')
    const original = await jmap.importEml(
      'reply_email/reply-thread.eml',
      'inbox',
      {
        keywords: { $seen: true, [older.keyword]: true },
        receivedAt: '2024-12-17T16:31:00Z'
      }
    )
    const replyId = await addReplyInInbox(jmap, original, {
      from: 'emma@example.com',
      to: user.email,
      text: 'the latest reply'
    })
    await jmap.setKeywords(replyId, { $seen: true, [latest.keyword]: true })
    const mailbox = await new LoginPage(page).loginAs(user)
    const row = mailbox.emailRow('Re: Reply thread')

    await expect(row.getByTestId('email-list-item-thread-count')).toBeVisible()
    await expect(row.getByTestId('label-chip')).toHaveCount(1)
    await expect(row.getByTestId('label-chip')).toHaveText('Latest')
    await expect(row).not.toContainText('Older')
  })

  test('LST-08 the rows of a label view show their labels on the same line as the inbox, and a long label name is cut', async ({
    page,
    user,
    jmap
  }) => {
    const long = await jmap.createLabel(
      'An extremely long label name that must be cut',
      '#FF9800'
    )
    await jmap.sendEmail({
      to: user.email,
      subject: 'Long label row',
      text: 'A body that gives the row a preview'
    })
    const email = await jmap.waitForEmail({ subject: 'Long label row' })
    await jmap.setKeywords(email.id, { [long.keyword]: true })
    const mailbox = await new LoginPage(page).loginAs(user)
    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'the label view is reached from the sidebar of a desktop'
    )
    const inboxHeight = (await mailbox.emailRow('Long label row').boundingBox())
      ?.height

    await page.getByRole('link', { name: long.displayName }).click()
    const row = mailbox.emailRow('Long label row').first()
    await expect(row).toBeVisible()

    const chip = row.getByTestId('label-chip')
    await expect(chip).toHaveCount(1)
    // Cut as tmail-flutter ("..."), the whole name in its tooltip and for
    // assistive technologies
    await expect(chip).toContainText('...')
    await expect(chip).toContainText(long.displayName)
    await chip.hover()
    // The one under the chip (the label of the sidebar may still show its own)
    await expect(
      page
        .getByRole('tooltip')
        .filter({ hasText: long.displayName })
        .and(page.locator('[data-popper-placement="bottom"]'))
    ).toBeVisible()
    expect(
      Math.abs(((await row.boundingBox())?.height ?? 0) - (inboxHeight ?? 99))
    ).toBeLessThan(1)
  })
})

test.describe('LST list rows at every width', () => {
  test('LST-09 from 600 to 1440 px the date never overlaps the subject, which keeps room to read', async ({
    page,
    user,
    jmap
  }) => {
    const label = await jmap.createLabel('Design', '#2196F3')
    await jmap.sendEmail({
      to: user.email,
      subject: 'Width sweep subject',
      text: 'A body that gives the row a preview of some length to fill the row'
    })
    const email = await jmap.waitForEmail({
      subject: 'Width sweep subject'
    })
    await jmap.setKeywords(email.id, { [label.keyword]: true })
    const mailbox = await new LoginPage(page).loginAs(user)
    const row = mailbox.emailRow('Width sweep subject')
    await expect(row).toBeVisible()

    for (const width of [600, 720, 820, 1024, 1180, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      // The table measures itself again after a resize: look until it settles
      await expect(async () => {
        await expect(row.getByTestId('email-list-item-subject')).toBeVisible()
        await expect(row.getByTestId('email-list-item-date')).toBeVisible()
        const subject = await row
          .getByTestId('email-list-item-subject')
          .boundingBox()
        const date = await row.getByTestId('email-list-item-date').boundingBox()
        expect(subject, `subject at ${String(width)}`).not.toBeNull()
        expect(date, `date at ${String(width)}`).not.toBeNull()
        const overlaps =
          (subject?.x ?? 0) < (date?.x ?? 0) + (date?.width ?? 0) &&
          (date?.x ?? 0) < (subject?.x ?? 0) + (subject?.width ?? 0) &&
          (subject?.y ?? 0) < (date?.y ?? 0) + (date?.height ?? 0) &&
          (date?.y ?? 0) < (subject?.y ?? 0) + (subject?.height ?? 0)
        expect(overlaps, `date over the subject at ${String(width)}`).toBe(
          false
        )
        // Its cell keeps room to read (the subject itself is as wide as
        // its text)
        const cell = await row
          .getByTestId('email-list-item-subject')
          .locator('xpath=ancestor::td[1]')
          .boundingBox()
        expect(
          cell?.width ?? 0,
          `subject at ${String(width)}`
        ).toBeGreaterThan(150)
      }).toPass()
    }
  })

  test('LST-12 on a desktop the previews end in line with or without an attachment, 32 px after the name block', async ({
    page,
    user,
    jmap
  }) => {
    const text =
      'A preview long enough to be cut before the end of the row, whatever the width of the screen'
    await jmap.sendEmail({
      to: user.email,
      subject: 'With a file',
      text,
      attachments: [{ name: 'notes.txt', type: 'text/plain', content: 'hi' }]
    })
    await jmap.sendEmail({ to: user.email, subject: 'Without a file', text })
    await jmap.waitForEmail({ subject: 'With a file' })
    await jmap.waitForEmail({ subject: 'Without a file' })
    const mailbox = await new LoginPage(page).loginAs(user)
    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'compact rows have their own layout'
    )
    const edges = async (
      subject: string
    ): Promise<{ previewEnd: number; gap: number }> => {
      const row = mailbox.emailRow(subject)
      const preview = await row
        .getByTestId('email-list-item-preview')
        .locator('xpath=..')
        .boundingBox()
      const name = await row
        .getByTestId('email-list-item-sender')
        .locator('xpath=..')
        .boundingBox()
      const title = await row
        .getByTestId('email-list-item-subject')
        .locator('xpath=..')
        .boundingBox()
      return {
        previewEnd: (preview?.x ?? 0) + (preview?.width ?? 0),
        gap: (title?.x ?? 0) - (name?.x ?? 0) - (name?.width ?? 0)
      }
    }

    const withFile = await edges('With a file')
    const withoutFile = await edges('Without a file')
    expect(withFile.previewEnd).toBe(withoutFile.previewEnd)
    expect([withFile.gap, withoutFile.gap]).toEqual([32, 32])
    // The room of the attachment is kept, its icon drawn with a file only
    await expect(
      mailbox
        .emailRow('Without a file')
        .getByTestId('email-list-item-attachment-room')
        .locator('svg')
    ).toHaveCount(0)
  })

  test('LST-13 on a desktop a row shows its labels, then its state icons, then its subject', async ({
    page,
    user,
    jmap
  }) => {
    const label = await jmap.createLabel('Design', '#2196F3')
    await jmap.sendEmail({ to: user.email, subject: 'In order', text: 'Hi' })
    const email = await jmap.waitForEmail({ subject: 'In order' })
    await jmap.setKeywords(email.id, { $answered: true, [label.keyword]: true })
    const mailbox = await new LoginPage(page).loginAs(user)
    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'compact rows have their own layout'
    )
    const row = mailbox.emailRow('In order')
    await expect(row.getByTestId('label-chip')).toBeVisible()

    const left = async (testId: string): Promise<number> =>
      (await row.getByTestId(testId).boundingBox())?.x ?? 0
    const xs = [
      await left('label-chip'),
      await left('email-list-item-answered'),
      await left('email-list-item-subject')
    ]
    expect([...xs].sort((a, b) => a - b)).toEqual(xs)
  })
})

test.describe('LST compact rows', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('LST-10 a compact row draws its avatar at 40 px in its 48 px target', async ({
    page,
    user,
    jmap
  }) => {
    await jmap.sendEmail({ to: user.email, subject: 'Compact', text: 'Hi' })
    await jmap.waitForEmail({ subject: 'Compact' })
    const mailbox = await new LoginPage(page).loginAs(user)
    const row = mailbox.emailRow('Compact')

    const avatar = await row.getByTestId('email-list-item-avatar').boundingBox()
    expect([avatar?.width, avatar?.height]).toEqual([40, 40])
    const target = await row
      .getByTestId('email-list-item-checkbox')
      .boundingBox()
    expect([target?.width, target?.height]).toEqual([48, 48])
  })
})

// On a desktop: compact rows have no hover actions
test.describe('LST quick actions', () => {
  test('LST-15 the quick actions of a row are the ones picked in Settings > Preferences', async ({
    page,
    user,
    jmap
  }) => {
    await jmap.sendEmail({ to: user.email, subject: 'Quick spam', text: 'Hi' })
    const email = await jmap.waitForEmail({ subject: 'Quick spam' })
    const mailbox = await new LoginPage(page).loginAs(user)
    const viewport = page.viewportSize()
    test.skip(
      viewport === null || viewport.width < 1000,
      'compact rows have no hover actions'
    )

    const settings = await mailbox.openSettings()
    await settings.open('preferences')
    const first = page.getByRole('combobox', { name: 'Button 1' })
    await expect(first).toHaveText('Open in new tab')
    // Each list ends where the switches of the other options end
    const toggle = await page
      .getByTestId('thread-setting-toggle')
      .boundingBox()
    for (const number of [1, 2, 3, 4]) {
      const field = await page
        .getByTestId(`list-quick-action-${String(number)}`)
        .boundingBox()
      expect(
        Math.abs(
          (field?.x ?? 0) + (field?.width ?? 0) - ((toggle?.x ?? 0) + (toggle?.width ?? 0))
        )
      ).toBeLessThanOrEqual(2)
    }
    await first.click()
    await page.getByTestId('list-quick-action-option-spam').click()
    await expect(first).toHaveText('Mark as spam or not spam')
    await expectNoA11yViolations(page)
    await expect
      .poll(async () => {
        const result = await jmap.call('Settings/get', { ids: null }, [
          'com:linagora:params:jmap:settings'
        ])
        return (result.list as { settings: Record<string, string> }[])[0]
          ?.settings
      })
      .toMatchObject({
        'list.quick-actions': 'spam,toggle-seen,move,remove'
      })
    await settings.backToMail()

    const row = mailbox.emailRow('Quick spam')
    await row.hover()
    await expect(row.getByTestId('email-list-item-open-in-new-tab')).toHaveCount(0)
    await row.getByTestId('email-list-item-spam').click()
    await expect(row).toHaveCount(0)
    await expect
      .poll(async () => {
        const moved = await jmap.getEmail(email.id)
        const junk = await jmap.findMailboxByRole('junk')
        return moved.mailboxIds[junk.id] === true
      })
      .toBe(true)
  })
})
