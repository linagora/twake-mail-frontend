import type { Locator, Page } from '@playwright/test'

import { LoginPage, type MailboxPage, SettingsPage } from '../pages'
import { expectNoA11yViolations } from '../support/a11y'
import { openAccountMenuIfAny } from '../support/accountMenu'
import { env } from '../support/env'
import { expect, test } from '../support/fixtures'
import type { JmapClient } from '../support/jmap'
import type { E2EUser } from '../support/users'

/** The "Viewing …" pill of the mailbox switcher (tmail-flutter#4977) */
function switcher(page: Page): Locator {
  return page.getByTestId('mailbox-switcher-button')
}

/** Picks a mailbox in the switcher, by the address under its name */
async function switchTo(page: Page, address: string): Promise<void> {
  await switcher(page).click()
  const menu = page.getByRole('menu')
  await menu
    .getByTestId('mailbox-switcher-item')
    .filter({ hasText: address })
    .click()
  await expect(menu).toBeHidden()
}

async function openDelegation(mailbox: MailboxPage): Promise<SettingsPage> {
  const settings = await mailbox.openSettings()
  return settings.open('delegation')
}

function delegateItems(page: Page): Locator {
  return page.getByTestId('delegation-delegate-item')
}

const DELEGATION = 'urn:apache:james:params:jmap:delegation'

/** The text, matched as is in a pattern (an address may hold a `+`) */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The owner lets `delegate` send only on their behalf (`Delegate/set`) */
async function restrictToOnBehalf(
  owner: JmapClient,
  delegate: string
): Promise<void> {
  const got = await owner.call('Delegate/get', { ids: null }, [DELEGATION])
  const delegation = (got.list as { id: string; username: string }[]).find(
    one => one.username === delegate
  )
  if (delegation === undefined) throw new Error(`No delegate ${delegate}`)
  const set = await owner.call(
    'Delegate/set',
    { update: { [delegation.id]: { sendAs: false } } },
    [DELEGATION]
  )
  expect(set, JSON.stringify(set)).toHaveProperty(["updated", delegation.id])
}

/** Whether each delegate may send as the owner, as the server says */
async function sendAsOf(owner: JmapClient): Promise<Record<string, unknown>> {
  const got = await owner.call('Delegate/get', { ids: null }, [DELEGATION])
  return Object.fromEntries(
    (got.list as { username: string; sendAs?: boolean }[]).map(one => [
      one.username,
      one.sendAs
    ])
  )
}

/** The `Sender` addresses of an email */
async function sendersOf(reader: JmapClient, id: string): Promise<string[]> {
  const got = await reader.call('Email/get', {
    ids: [id],
    properties: ['sender']
  })
  const [email] = got.list as { sender: { email: string }[] | null }[]
  return (email?.sender ?? []).map(address => address.email)
}

test.describe('DLG delegation', () => {
  test('DLG-01 the owner gives access to a person of the domain picked among the contacts', async ({
    page,
    user,
    users,
    webadmin,
    jmapFor
  }) => {
    const assistant = await users.create({ prefix: 'assistant' })
    await webadmin.createDomainContact(env.domain, {
      emailAddress: assistant.email,
      firstname: 'Ada',
      surname: 'Assistant'
    })
    const mailbox = await new LoginPage(page).loginAs(user)
    const settings = await openDelegation(mailbox)

    await expect(page.getByTestId('delegation-delegates-empty')).toContainText(
      'No one has access yet'
    )
    await expectNoA11yViolations(page)
    await page.getByTestId('delegation-add-button').click()
    const dialog = page.getByTestId('delegation-add-dialog')
    await expect(dialog).toBeVisible()
    const add = dialog.getByTestId('delegation-add-confirm-button')
    await expect(add).toBeDisabled()

    await dialog.getByTestId('delegation-input').fill('Ada')
    const ada = page
      .getByTestId('delegation-suggestions')
      .getByRole('option', { name: /Ada Assistant/ })
    // Whole: not cut by the content of the dialog
    await expect(ada).toBeInViewport({ ratio: 1 })
    await ada.click()
    await expect(dialog.getByTestId('delegation-recipient-chip')).toHaveCount(1)
    await expectNoA11yViolations(page)
    // One step: Add gives the access, no confirmation
    await add.click()

    await expect(settings.toast).toContainText('Ada Assistant has been added')
    await expect(dialog).toBeHidden()
    await expect(delegateItems(page)).toHaveCount(1)
    await expect(delegateItems(page)).toContainText('Ada Assistant')
    // The delegate is given the mailbox: it is in their session now
    await expect
      .poll(async () => jmapFor(assistant).delegatedAccounts())
      .toEqual([user.email])
  })

  test('DLG-02 only the people of the domain can be given access', async ({
    page,
    user
  }) => {
    const mailbox = await new LoginPage(page).loginAs(user)
    await openDelegation(mailbox)
    await page.getByTestId('delegation-add-button').click()
    const dialog = page.getByTestId('delegation-add-dialog')

    await dialog.getByTestId('delegation-input').fill('someone@elsewhere.org')
    await expect(dialog.getByTestId('delegation-input-error')).toHaveText(
      `Only people of ${env.domain} can be given access.`
    )
    await expect(
      dialog.getByTestId('delegation-add-confirm-button')
    ).toBeDisabled()

    await dialog.getByTestId('delegation-input').fill(user.email)
    await expect(dialog.getByTestId('delegation-input-error')).toHaveText(
      'You already have access to your own mailbox.'
    )
    await dialog.getByTestId('delegation-add-cancel-button').click()
    await expect(dialog).toBeHidden()
  })

  test('DLG-03 the owner takes their access back from a delegate', async ({
    page,
    user,
    users,
    webadmin,
    jmapFor
  }) => {
    const assistant = await users.create({ prefix: 'assistant' })
    await webadmin.addDelegate(user.email, assistant.email)
    const mailbox = await new LoginPage(page).loginAs(user)
    const settings = await openDelegation(mailbox)

    await expect(delegateItems(page)).toHaveCount(1)
    await delegateItems(page).getByTestId('delegation-remove-button').click()
    const dialog = page.getByTestId('delegation-remove-dialog')
    await expect(dialog).toContainText('Remove delegate access?')
    await expect(dialog.getByTestId('delegation-remove-person')).toContainText(
      assistant.email
    )
    await expectNoA11yViolations(page)
    await dialog.getByTestId('delegation-remove-confirm-button').click()

    await expect(settings.toast).toContainText('has been removed')
    await expect(page.getByTestId('delegation-delegates-empty')).toBeVisible()
    await expect
      .poll(async () => jmapFor(assistant).delegatedAccounts())
      .toEqual([])
  })

  test('DLG-04 a delegate opens the mailbox of the owner, without its settings, then theirs again', async ({
    page,
    user,
    users,
    webadmin,
    jmap,
    jmapFor
  }) => {
    const boss = await users.create({ prefix: 'boss' })
    await webadmin.addDelegate(boss.email, user.email)
    const bossJmap = jmapFor(boss)
    await bossJmap.createEmailIn(
      (await bossJmap.findMailboxByRole('inbox')).id,
      { subject: 'For the boss only' }
    )
    await jmap.createEmailIn((await jmap.findMailboxByRole('inbox')).id, {
      subject: 'Mine'
    })
    const mailbox = await new LoginPage(page).loginAs(user)
    await expect(mailbox.emailList).toContainText('Mine')

    await expect(switcher(page)).toHaveText(/Viewing my email/)
    await switchTo(page, boss.email)

    await expect(switcher(page)).toContainText(`Viewing ${boss.email}`)
    await expect(mailbox.emailList).toContainText('For the boss only')
    await expect(mailbox.emailList).not.toContainText('Mine')
    // No "Manage account": the settings of the mailbox are the owner's
    await openAccountMenuIfAny(page)
    await expect(page.getByTestId('logout-button')).toBeVisible()
    await expect(page.getByTestId('settings-button')).toHaveCount(0)
    await page.keyboard.press('Escape')
    // The settings, by their address, lead back to the mail (a Basic
    // sign-in asks the password again after a page load)
    await page.goto('/settings/profiles')
    await new LoginPage(page).loginAfterReload(user)
    await expect(page).not.toHaveURL(/\/settings/)
    await expect(switcher(page)).toContainText(`Viewing ${boss.email}`)
    await expectNoA11yViolations(page)

    // A reload stays on the mailbox of the owner
    await page.reload()
    await new LoginPage(page).loginAfterReload(user)
    await expect(mailbox.emailList).toContainText('For the boss only')

    await page.getByTestId('mailbox-switcher-back-button').click()
    await expect(switcher(page)).toHaveText(/Viewing my email/)
    await expect(mailbox.emailList).toContainText('Mine')
    await expect(mailbox.emailList).not.toContainText('For the boss only')
    await openAccountMenuIfAny(page)
    await expect(page.getByTestId('settings-button')).toBeVisible()
  })

  test('DLG-05 a delegate sends from the mailbox of the owner, as the owner', async ({
    page,
    user,
    users,
    webadmin,
    jmapFor
  }) => {
    const boss = await users.create({ prefix: 'boss' })
    const client = await users.create({ prefix: 'client' })
    await webadmin.addDelegate(boss.email, user.email)
    const mailbox = await new LoginPage(page).loginAs(user)
    await switchTo(page, boss.email)
    await expect(switcher(page)).toContainText(`Viewing ${boss.email}`)

    // The owner's identities only: one, so no From line to pick from
    const composer = await mailbox.compose()
    await composer.fill({
      to: [client.email],
      subject: 'Sent by the assistant'
    })
    await composer.send()
    await expect(mailbox.toast).toContainText(
      'Message has been sent successfully'
    )

    const received = await jmapFor(client).waitForEmail({
      subject: 'Sent by the assistant'
    })
    expect(received.from?.map(address => address.email)).toEqual([boss.email])
    // Sending as the owner is the default: nothing tells the delegate
    expect(await sendersOf(jmapFor(client), received.id)).toEqual([])
    // Filed in the Sent folder of the owner, not of the delegate
    await jmapFor(boss).waitForEmail({
      subject: 'Sent by the assistant',
      mailboxRole: 'sent'
    })
  })

  test('DLG-06 a delegate gives up their access to a mailbox', async ({
    page,
    user,
    users,
    webadmin
  }) => {
    const boss = await users.create({ prefix: 'boss' })
    await webadmin.addDelegate(boss.email, user.email)
    const mailbox = await new LoginPage(page).loginAs(user)
    await expect(switcher(page)).toBeVisible()
    const settings = await openDelegation(mailbox)

    await page.getByTestId('delegation-delegated-tab').click()
    const items = page.getByTestId('delegation-delegated-item')
    await expect(items).toHaveCount(1)
    await expect(items).toContainText(boss.email)
    await expectNoA11yViolations(page)
    await items.getByTestId('delegation-remove-button').click()
    const dialog = page.getByTestId('delegation-remove-dialog')
    await expect(dialog).toContainText('Remove your access?')
    await dialog.getByTestId('delegation-remove-confirm-button').click()

    await expect(settings.toast).toContainText(
      `You no longer have access to the mailbox of ${boss.email}`
    )
    await expect(page.getByTestId('delegation-delegated-empty')).toBeVisible()
    await settings.backToMail()
    await expect(mailbox.emailList.or(mailbox.emptyListView)).toBeVisible()
    await expect(switcher(page)).toHaveCount(0)
  })

  test('DLG-07 a team mailbox picked in the switcher bounds the screens to it, and writes from its address', async ({
    page,
    user,
    users,
    jmap,
    jmapFor
  }) => {
    const team = await users.createTeamMailbox({ members: [user] })
    const client: E2EUser = await users.create({ prefix: 'client' })
    const teamInbox = (await jmap.getMailboxes()).find(
      folder =>
        folder.namespace === `TeamMailbox[${team.email}]` &&
        folder.name === 'INBOX'
    )
    if (teamInbox === undefined) throw new Error('No team Inbox')
    await jmap.createEmailIn(teamInbox.id, { subject: 'Team matter' })
    await jmap.createEmailIn((await jmap.findMailboxByRole('inbox')).id, {
      subject: 'Personal matter'
    })
    const mailbox = await new LoginPage(page).loginAs(user)
    await expect(mailbox.emailList).toContainText('Personal matter')

    await switchTo(page, team.email)

    await expect(switcher(page)).toContainText(`Viewing ${team.name}`)
    await expect(mailbox.emailList).toContainText('Team matter')
    await expect(mailbox.emailList).not.toContainText('Personal matter')
    // The folders of the team mailbox only: no Starred, no personal folder
    await expect(mailbox.folderTree.getByTestId('mailbox-item-name')).toHaveText([
      'Inbox',
      'Drafts',
      'Outbox',
      'Sent',
      'Trash',
      'Templates'
    ])
    await expect(page.getByTestId('folders-section-toggle')).toHaveCount(0)
    await expectNoA11yViolations(page)

    const composer = await mailbox.compose()
    await composer.showIdentity()
    await expect(composer.identitySelect).toContainText(team.email)
    await composer.fill({ to: [client.email], subject: 'From the team' })
    await composer.send()
    await expect(mailbox.toast).toContainText(
      'Message has been sent successfully'
    )
    const received = await jmapFor(client).waitForEmail({
      subject: 'From the team'
    })
    expect(received.from?.map(address => address.email)).toEqual([team.email])

    await page.getByTestId('mailbox-switcher-back-button').click()
    await expect(mailbox.emailList).toContainText('Personal matter')
  })

  test('DLG-08 the switcher works with the keyboard alone', async ({
    page,
    user,
    users,
    webadmin
  }) => {
    const boss = await users.create({ prefix: 'boss' })
    await webadmin.addDelegate(boss.email, user.email)
    await new LoginPage(page).loginAs(user)

    await switcher(page).focus()
    await page.keyboard.press('Enter')
    const menu = page.getByRole('menu')
    // The focus goes to the mailbox shown, ticked
    await expect(
      menu.getByRole('menuitemradio', { name: new RegExp(user.email) })
    ).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(
      menu.getByRole('menuitemradio', { name: new RegExp(boss.email) })
    ).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(switcher(page)).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(
      menu.getByRole('menuitemradio', { name: new RegExp(user.email) })
    ).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(
      menu.getByRole('menuitemradio', { name: new RegExp(boss.email) })
    ).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(switcher(page)).toContainText(`Viewing ${boss.email}`)
  })

  test('DLG-09 a member leaves a team mailbox from Delegated to me', async ({
    page,
    user,
    users
  }) => {
    const team = await users.createTeamMailbox({ members: [user] })
    const mailbox = await new LoginPage(page).loginAs(user)
    await expect(switcher(page)).toBeVisible()
    const settings = await openDelegation(mailbox)

    await page.getByTestId('delegation-delegated-tab').click()
    await expect(page.getByTestId('delegation-delegated-empty')).toHaveCount(0)
    const items = page.getByTestId('delegation-team-item')
    await expect(items).toHaveCount(1)
    await expect(items).toContainText(team.email)
    await expectNoA11yViolations(page)
    await items.getByTestId('delegation-leave-team-button').click()
    const dialog = page.getByTestId('delegation-remove-dialog')
    await expect(dialog).toContainText('Leave this team mailbox?')
    await expect(dialog).toContainText(team.email)
    await expectNoA11yViolations(page)
    await dialog.getByTestId('delegation-remove-confirm-button').click()

    await expect(settings.toast).toContainText(
      `You left the team mailbox ${team.name}`
    )
    await expect(page.getByTestId('delegation-delegated-empty')).toBeVisible()
    await settings.backToMail()
    await expect(mailbox.emailList.or(mailbox.emptyListView)).toBeVisible()
    // Neither delegated nor team mailbox left: no switcher
    await expect(switcher(page)).toHaveCount(0)
  })

  test('DLG-10 a delegate whose access is taken back lands on their own mailbox, told why', async ({
    page,
    user,
    users,
    webadmin,
    jmapFor
  }) => {
    const boss = await users.create({ prefix: 'boss' })
    await webadmin.addDelegate(boss.email, user.email)
    const bossInbox = await jmapFor(boss).findMailboxByRole('inbox')
    await jmapFor(boss).createEmailIn(bossInbox.id, { subject: 'Boss matter' })
    const mailbox = await new LoginPage(page).loginAs(user)
    await switchTo(page, boss.email)
    await expect(mailbox.emailList).toContainText('Boss matter')

    await webadmin.removeDelegate(boss.email, user.email)
    // The next request on the account tells the access is gone
    await mailbox.folderTree
      .getByTestId('mailbox-item-name')
      .filter({ hasText: 'Sent' })
      .click()

    await expect(mailbox.toast).toContainText(
      `You no longer have access to the mailbox of ${boss.email}`
    )
    await expect(mailbox.emailList.or(mailbox.emptyListView)).toBeVisible()
    await expect(page.getByText('Boss matter')).toHaveCount(0)
    await expect(page.getByText('An error occurred')).toHaveCount(0)
    // Neither delegated nor team mailbox left: no switcher
    await expect(switcher(page)).toHaveCount(0)
    await expectNoA11yViolations(page)
  })

  test('DLG-11 signing out and in again opens the own mailbox, not the delegated one last shown', async ({
    page,
    user,
    users,
    webadmin,
    jmapFor
  }) => {
    const boss = await users.create({ prefix: 'boss' })
    await webadmin.addDelegate(boss.email, user.email)
    const bossInbox = await jmapFor(boss).findMailboxByRole('inbox')
    await jmapFor(boss).createEmailIn(bossInbox.id, { subject: 'Boss matter' })
    let mailbox = await new LoginPage(page).loginAs(user)
    await switchTo(page, boss.email)
    await expect(mailbox.emailList).toContainText('Boss matter')

    await openAccountMenuIfAny(page)
    await page.getByTestId('logout-button').click()
    await expect(page.getByTestId('login-username-input')).toBeVisible()
    mailbox = await new LoginPage(page).loginAfterReload(user)

    await expect(switcher(page)).toHaveText(/Viewing my email/)
    await expect(mailbox.emailList.or(mailbox.emptyListView)).toBeVisible()
    await expect(page.getByText('Boss matter')).toHaveCount(0)
  })
  test('DLG-12 the owner lets a delegate send only on their behalf, and back', async ({
    page,
    user,
    users,
    webadmin,
    jmapFor
  }) => {
    const assistant = await users.create({ prefix: 'assistant' })
    await webadmin.addDelegate(user.email, assistant.email)
    const mailbox = await new LoginPage(page).loginAs(user)
    await openDelegation(mailbox)

    const sendAs = delegateItems(page).getByRole('switch', {
      name: new RegExp(`^Let ${escapeRegExp(assistant.email)} send as you`)
    })
    await expect(sendAs).toBeChecked()
    await expectNoA11yViolations(page)

    await sendAs.click()
    await expect(sendAs).not.toBeChecked()
    await expect
      .poll(async () => sendAsOf(jmapFor(user)))
      .toEqual({ [assistant.email]: false })

    await sendAs.click()
    await expect(sendAs).toBeChecked()
    await expect
      .poll(async () => sendAsOf(jmapFor(user)))
      .toEqual({ [assistant.email]: true })
  })

  test('DLG-13 a delegate who sends only on behalf of the owner is named as the sender', async ({
    page,
    user,
    users,
    webadmin,
    jmapFor
  }) => {
    const boss = await users.create({ prefix: 'boss' })
    const client = await users.create({ prefix: 'client' })
    await webadmin.addDelegate(boss.email, user.email)
    await restrictToOnBehalf(jmapFor(boss), user.email)
    const mailbox = await new LoginPage(page).loginAs(user)
    await switchTo(page, boss.email)

    const composer = await mailbox.compose()
    // Set by the owner: shown, not to be changed
    const sentBy = page.getByTestId('composer-sent-by')
    await expect(sentBy).toHaveText(user.email)
    await expect(composer.identitySelect).toContainText(boss.email)
    await expectNoA11yViolations(page)
    await composer.fill({ to: [client.email], subject: 'On behalf of the boss' })
    await composer.send()
    await expect(mailbox.toast).toContainText(
      'Message has been sent successfully'
    )

    const received = await jmapFor(client).waitForEmail({
      subject: 'On behalf of the boss'
    })
    expect(received.from?.map(address => address.email)).toEqual([boss.email])
    expect(await sendersOf(jmapFor(client), received.id)).toEqual([user.email])

    // The copy in the Sent folder of the owner says who wrote it
    await jmapFor(boss).waitForEmail({
      subject: 'On behalf of the boss',
      mailboxRole: 'sent'
    })
    await mailbox.openFolder({ role: 'sent' })
    await mailbox.emailList.getByText('On behalf of the boss').click()
    // As an email or a conversation, as the reading preferences say
    await expect(
      page
        .getByTestId('email-view-sender')
        .or(page.getByTestId('conversation-message-sender-header'))
    ).toContainText(user.email)
  })
  test('DLG-14 a delegate who may send as the owner chooses to send on their behalf, remembered for the next message', async ({
    page,
    user,
    users,
    webadmin,
    jmapFor
  }) => {
    const boss = await users.create({ prefix: 'boss' })
    const client = await users.create({ prefix: 'client' })
    await webadmin.addDelegate(boss.email, user.email)
    const mailbox = await new LoginPage(page).loginAs(user)
    await switchTo(page, boss.email)

    let composer = await mailbox.compose()
    const sentBy = page.getByTestId('composer-sent-by')
    await expect(composer.identitySelect).toContainText(boss.email)
    await expect(sentBy).toHaveCount(0)
    await composer.runMoreAction('send-on-behalf')
    await expect(sentBy).toHaveText(user.email)
    await composer.fill({ to: [client.email], subject: 'Chosen on behalf' })
    await composer.send()
    await expect(mailbox.toast).toContainText(
      'Message has been sent successfully'
    )

    const received = await jmapFor(client).waitForEmail({
      subject: 'Chosen on behalf'
    })
    expect(received.from?.map(address => address.email)).toEqual([boss.email])
    expect(await sendersOf(jmapFor(client), received.id)).toEqual([user.email])

    // Kept in the browser for the next message from this mailbox
    composer = await mailbox.compose()
    await expect(sentBy).toHaveText(user.email)
    await expectNoA11yViolations(page)
  })
})

