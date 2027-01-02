import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { writeMailboxView } from '@common/jmap/mailboxView'
import {
  FAKE_DELEGATION_CAPABILITIES,
  FAKE_DELEGATION_CAPABILITIES_WITHOUT_SEND_AS,
  installFakeDelegation
} from '@common/testing/fakeDelegation'
import {
  FAKE_ACCOUNT_ID,
  FAKE_USERNAME,
  makeBodyPart,
  makeEmailWithBody,
  makeFakeJmapServer,
  makeDefaultMailboxes,
  makeIdentity,
  makeMailbox,
  makeTeamMailboxes,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { printHtmlDocument } from '@common/features/email/printDocument'
import { trustedSendersStorageKey } from '@common/features/email/trustedSenders'
import { REMOTE_IMAGES_SETTING_KEY } from '@common/features/settings/serverSettings'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeSettings
} from '@common/testing/fakeLinagora'
import {
  draftsOf,
  fill,
  MAILTO_RECIPIENTS,
  openComposer,
  renderComposer
} from '@common/testing/composerHarness'

import { parseSnapshot, type ComposerSnapshot } from './composerContent'
import {
  clearComposerStorage,
  listComposers,
  putComposer,
  resumeComposerStorage
} from './composerStorage'

// The real delay, unless a test shortens it
let mockSendSlowMs = 20_000
jest.mock('./sendPolicy', () => ({
  get SEND_SLOW_MS(): number {
    return mockSendSlowMs
  }
}))

/** Opens the identity selector, which a new message shows on request */
async function showFrom(composer: HTMLElement): Promise<void> {
  if (within(composer).queryByTestId('composer-identity-select') !== null) {
    return
  }
  // Once the subject has the focus, the recipients are folded
  const summary = within(composer).queryByTestId('composer-recipients-summary')
  if (summary !== null) await userEvent.click(summary)
  await userEvent.click(
    within(composer).getByTestId('composer-show-from-button')
  )
}

/** The labels of the menu items that do not start with an icon */
function itemsWithoutLeadingIcon(menu: HTMLElement): (string | null)[] {
  return [
    ...within(menu).getAllByRole('menuitem'),
    ...within(menu).getAllByRole('menuitemcheckbox')
  ]
    .filter(item => {
      const first = item.firstElementChild
      return first?.querySelector('svg') === null || first?.textContent !== ''
    })
    .map(item => item.textContent)
}

jest.mock('@common/features/email/printDocument', () => ({
  ...jest.requireActual<object>('@common/features/email/printDocument'),
  printHtmlDocument: jest.fn().mockResolvedValue(undefined)
}))

// The saves are tested with the real delay in draftPolicy.spec.tsx. Short
// here, unless a test types, or must act before the automatic save, for
// longer than the idle delay
let mockDraftIdleMs = 150
jest.mock('./draftPolicy', () => ({
  LOCAL_SAVE_DELAY_MS: 80,
  get DRAFT_IDLE_MS(): number {
    return mockDraftIdleMs
  }
}))

// The composer renders the whole editor and talks to the fake JMAP server
// through the real client: on a loaded CI runner many of its tests come
// near the default 5 s, and some went over it
jest.setTimeout(15_000)

describe('ComposerForm', () => {
  afterEach(() => {
    void clearComposerStorage()
    window.sessionStorage.clear()
    mockDraftIdleMs = 150
  })

  /** A composer the browser kept, as a reload leaves it */
  async function keepComposer(
    title: string,
    snapshot: ComposerSnapshot
  ): Promise<void> {
    resumeComposerStorage()
    await putComposer({
      accountId: FAKE_ACCOUNT_ID,
      composerId: 'composer-1',
      entry: { id: 'composer-1', init: {}, mode: 'normal', title },
      snapshot
    })
  }

  /** What the browser keeps of the composers, once its writes are done */
  async function kept(): Promise<
    { id: string; snapshot: ComposerSnapshot | null }[]
  > {
    return (await listComposers(FAKE_ACCOUNT_ID)).map(stored => ({
      id: stored.composerId,
      snapshot: parseSnapshot(stored.snapshot)
    }))
  }

  describe('on a phone', () => {
    beforeEach(() => {
      mockViewport({ width: 390, touch: true })
    })

    afterEach(() => {
      resetViewport()
    })

    it('has a top bar instead of a footer, and shows the formatting on "Aa"', async () => {
      renderComposer()
      const composer = await openComposer()

      const bar = within(composer).getByTestId('composer-top-bar')
      expect(
        within(bar)
          .getAllByRole('button')
          .map(button => button.getAttribute('aria-label'))
      ).toEqual([
        'Close',
        'Formatting options',
        'Attach file',
        'Insert image',
        'Send',
        'More'
      ])
      expect(
        within(composer).queryByTestId('composer-delete-draft-button')
      ).toBe(null)
      expect(
        within(composer).queryByRole('toolbar', { name: 'Formatting options' })
      ).toBe(null)

      await userEvent.click(
        within(bar).getByRole('button', { name: 'Formatting options' })
      )
      expect(
        within(composer).getByRole('toolbar', { name: 'Formatting options' })
      ).toBeVisible()
    })

    it('keeps the link and the delete in the More menu', async () => {
      renderComposer()
      const composer = await openComposer()

      await userEvent.click(
        within(composer).getByRole('button', { name: 'More' })
      )
      const menu = await screen.findByRole('menu')
      expect(
        within(menu)
          .getAllByRole('menuitem')
          .concat(within(menu).getAllByRole('menuitemcheckbox'))
          .map(item => item.textContent)
          .sort()
      ).toEqual(
        [
          'Insert link',
          'Insert template',
          'Save as draft',
          'Save as template',
          'Print',
          'Edit as HTML',
          'Request read receipt',
          'Mark as important',
          'Delete draft'
        ].sort()
      )
      expect(itemsWithoutLeadingIcon(menu)).toEqual([])
    })
  })

  it('puts an icon before every item of the More menu', async () => {
    renderComposer()
    const composer = await openComposer()

    await userEvent.click(
      within(composer).getByRole('button', { name: 'More' })
    )

    const menu = await screen.findByRole('menu')
    expect(within(menu).getAllByRole('menuitem').length).toBeGreaterThan(1)
    expect(itemsWithoutLeadingIcon(menu)).toEqual([])
  })

  describe('sending', () => {
    it('sends the message, which lands in Sent, seen', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Hello' })

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
      expect(screen.queryByRole('dialog', { name: 'Hello' })).toBe(null)
      expect(jmapServer.submitted).toHaveLength(1)
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      expect(sent?.mailboxIds).toEqual({ 'mailbox-sent': true })
      expect(sent?.keywords).toEqual({ $seen: true })
      expect(sent?.to).toEqual([{ name: null, email: 'bob@example.com' }])
    })

    it('says it is sending in a dialog, as tmail-flutter, the Send button staying as it is', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Watched' })
      const release = jmapServer.holdRequests('EmailSubmission/set')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      const dialog = await screen.findByRole('dialog', {
        name: 'Sending message'
      })
      expect(within(dialog).getByRole('progressbar')).toBeVisible()
      // Beside the region of the toasts, drawn in the dialog while it is open
      await waitFor(() => {
        expect(
          within(dialog)
            .getAllByRole('status')
            .map(region => region.textContent)
        ).toContain('Sending message...')
      })
      // Behind the modal dialog: hidden from the accessibility tree
      const send = within(composer).getByTestId('composer-send-button')
      expect(send).toHaveTextContent(/^Send$/)
      expect(send).toBeEnabled()
      release()
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Sending message' })).toBe(
          null
        )
      })
    })

    it('lets the user close the dialog of a sending that does not answer, never sending it again', async () => {
      mockSendSlowMs = 0
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Slow' })
      const release = jmapServer.holdRequests('EmailSubmission/set')

      try {
        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send' })
        )
        const dialog = await screen.findByRole('dialog', {
          name: 'Sending message'
        })
        expect(
          await within(dialog).findByText(
            /The server is taking longer than usual to answer\./
          )
        ).toHaveAttribute('role', 'alert')
        await userEvent.click(
          within(dialog).getByTestId('composer-sending-dialog-close-button')
        )
        await waitFor(() => {
          expect(
            screen.queryByRole('dialog', { name: 'Sending message' })
          ).toBe(null)
        })

        // Sent once: a second Send says it is still sending
        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send' })
        )
        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'The message is still being sent.'
        )
        expect(jmapServer.callsOf('EmailSubmission/set')).toHaveLength(1)
      } finally {
        mockSendSlowMs = 20_000
        release()
      }
      await waitFor(() => {
        expect(screen.getByTestId('toast')).toHaveTextContent(
          'Message has been sent successfully'
        )
      })
      expect(jmapServer.submitted).toHaveLength(1)
    })

    it('sends once when Send is clicked twice and Ctrl+Enter pressed in a row', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Once' })
      const release = jmapServer.holdRequests('EmailSubmission/set')
      const send = within(composer).getByTestId('composer-send-button')

      fireEvent.click(send)
      fireEvent.click(send)
      fireEvent.keyDown(
        within(composer).getByRole('textbox', { name: 'Subject' }),
        { key: 'Enter', ctrlKey: true }
      )
      await screen.findByRole('dialog', { name: 'Sending message' })
      release()

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
      expect(jmapServer.submitted).toHaveLength(1)
    })

    it('says the user is offline when the sending fails without network, and keeps the message', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Offline' })
      const error = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined)
      const onLine = jest
        .spyOn(window.navigator, 'onLine', 'get')
        .mockReturnValue(false)
      jmapServer.loseNextResponse('EmailSubmission/set')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      expect(
        await within(composer).findByTestId('composer-send-error')
      ).toHaveTextContent(
        'You are offline. It looks like you are not connected.'
      )
      expect(screen.getByRole('dialog', { name: 'Offline' })).toBeVisible()
      onLine.mockRestore()
      error.mockRestore()
    })

    it('asks a read receipt and marks the message important from "More"', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Options' })

      for (const [name, toast] of [
        ['Request read receipt', 'Request read receipt has been enabled'],
        ['Mark as important', 'Mark as important is enabled']
      ] as const) {
        await userEvent.click(
          within(composer).getByRole('button', { name: 'More' })
        )
        const item = screen.getByRole('menuitemcheckbox', { name })
        expect(item).toHaveAttribute('aria-checked', 'false')
        expect(within(item).queryByTestId(/-check$/)).toBe(null)
        await userEvent.click(item)
        expect(await screen.findByTestId('toast')).toHaveTextContent(toast)
      }
      await userEvent.click(
        within(composer).getByRole('button', { name: 'More' })
      )
      const important = screen.getByRole('menuitemcheckbox', {
        name: 'Mark as important'
      })
      expect(important).toHaveAttribute('aria-checked', 'true')
      expect(
        within(important).getByTestId('composer-mark-important-item-check')
      ).toBeInTheDocument()
      await userEvent.keyboard('{Escape}')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      await waitFor(() => {
        expect(jmapServer.submitted).toHaveLength(1)
      })
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      expect(sent?.headers).toMatchObject({
        'Disposition-Notification-To': 'alice@example.com',
        'X-Priority': '1',
        Importance: 'high',
        Priority: 'urgent'
      })
      expect(sent?.replyTo).toEqual([
        { name: 'Alice Martin', email: 'alice@example.com' }
      ])
    })

    it('asks a read receipt by default when the user always does', async () => {
      renderComposer(
        makeFakeJmapServer({
          capabilities: { 'com:linagora:params:jmap:settings': {} },
          settings: { 'read.receipts.always': 'true' }
        })
      )
      const composer = await openComposer()

      await userEvent.click(
        within(composer).getByRole('button', { name: 'More' })
      )

      expect(
        screen.getByRole('menuitemcheckbox', { name: 'Request read receipt' })
      ).toHaveAttribute('aria-checked', 'true')
    })

    it('shows and sends an identity named after its address as its bare address', async () => {
      // As James creates them: named after their address
      const { jmapServer } = renderComposer(
        makeFakeJmapServer({
          identities: [
            makeIdentity({
              id: 'identity-alice',
              name: 'alice@example.com',
              mayDelete: false
            }),
            makeIdentity({
              id: 'identity-support',
              name: 'Support',
              email: 'support@example.com'
            })
          ]
        })
      )
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Bare from' })
      await showFrom(composer)

      expect(
        within(composer).getByTestId('composer-identity-select')
      ).toHaveTextContent(/^alice@example\.com$/)
      await userEvent.click(
        within(composer).getByTestId('composer-identity-select')
      )
      expect(
        screen.getAllByRole('option').map(option => option.textContent)
      ).toEqual(['alice@example.com', 'Support <support@example.com>'])
      await userEvent.keyboard('{Escape}')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      // From: alice@example.com, not "alice@example.com" <alice@example.com>
      expect(sent?.from).toEqual([{ name: null, email: 'alice@example.com' }])
    })

    describe('as a team mailbox', () => {
      function makeTeamServer(): FakeJmapServer {
        return makeFakeJmapServer({
          mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()],
          identities: [
            makeIdentity({ id: 'identity-alice', mayDelete: false }),
            makeIdentity({
              id: 'identity-team',
              name: 'Team',
              email: 'team@example.com'
            })
          ]
        })
      }

      async function chooseTeam(composer: HTMLElement): Promise<void> {
        await showFrom(composer)
        await userEvent.click(
          within(composer).getByTestId('composer-identity-select')
        )
        await userEvent.click(screen.getByRole('option', { name: /^Team/ }))
      }

      it('keeps the sent copy in the Sent of the team mailbox', async () => {
        const { jmapServer } = renderComposer(makeTeamServer())
        const composer = await openComposer()
        await fill(composer, { to: 'bob@example.com', subject: 'From team' })
        await chooseTeam(composer)

        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send' })
        )

        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'Message has been sent successfully'
        )
        const sent = jmapServer.emails.find(
          email => email.id === jmapServer.submitted[0]
        )
        expect(sent?.mailboxIds).toEqual({ 'team-sent': true })
      })

      async function sendAndGet(
        composer: HTMLElement,
        jmapServer: FakeJmapServer
      ): Promise<(typeof jmapServer.emails)[number] | undefined> {
        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send' })
        )
        await waitFor(() => {
          expect(jmapServer.submitted).toHaveLength(1)
        })
        return jmapServer.emails.find(
          email => email.id === jmapServer.submitted[0]
        )
      }

      it('names the user in Sender, shown read only under From', async () => {
        const { jmapServer } = renderComposer(makeTeamServer())
        const composer = await openComposer()
        await fill(composer, { to: 'bob@example.com', subject: 'Signed' })
        expect(within(composer).queryByTestId('composer-sent-by')).toBe(null)
        await chooseTeam(composer)

        expect(
          within(composer).getByRole('status', { name: 'Sent by' })
        ).toHaveTextContent('Alice Martin <alice@example.com>')
        const sent = await sendAndGet(composer, jmapServer)

        expect(sent?.from).toEqual([
          { name: 'Team', email: 'team@example.com' }
        ])
        expect(sent?.sender).toEqual([
          { name: 'Alice Martin', email: 'alice@example.com' }
        ])
      })

      it('names an extra sender in Sender, though the folder list hides the team mailbox', async () => {
        // An extra sender sees the root of the team mailbox alone
        const { jmapServer } = renderComposer(
          makeFakeJmapServer({
            mailboxes: [
              ...makeDefaultMailboxes(),
              ...makeTeamMailboxes().filter(mailbox => mailbox.id === 'team')
            ],
            identities: [
              makeIdentity({ id: 'identity-alice', mayDelete: false }),
              makeIdentity({
                id: 'identity-team',
                name: 'Team',
                email: 'team@example.com'
              })
            ]
          })
        )
        const composer = await openComposer()
        await fill(composer, { to: 'bob@example.com', subject: 'Extra' })
        await chooseTeam(composer)

        expect(
          within(composer).getByRole('status', { name: 'Sent by' })
        ).toHaveTextContent('Alice Martin <alice@example.com>')
        const sent = await sendAndGet(composer, jmapServer)

        expect(sent?.sender).toEqual([
          { name: 'Alice Martin', email: 'alice@example.com' }
        ])
      })

      it('leaves Sender out when sent anonymously from "More"', async () => {
        const { jmapServer } = renderComposer(makeTeamServer())
        const composer = await openComposer()
        await fill(composer, { to: 'bob@example.com', subject: 'Anonymous' })
        await chooseTeam(composer)

        await userEvent.click(
          within(composer).getByRole('button', { name: 'More' })
        )
        const item = screen.getByRole('menuitemcheckbox', {
          name: 'Send anonymously'
        })
        expect(item).toHaveAttribute('aria-checked', 'false')
        await userEvent.click(item)

        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'Send anonymously is enabled'
        )
        expect(within(composer).queryByTestId('composer-sent-by')).toBe(null)
        const sent = await sendAndGet(composer, jmapServer)
        expect(sent?.sender ?? null).toBe(null)
      })

      it('sends anonymously from the cross of the Sent by line', async () => {
        const { jmapServer } = renderComposer(makeTeamServer())
        const composer = await openComposer()
        await fill(composer, { to: 'bob@example.com', subject: 'Cross' })
        await chooseTeam(composer)

        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send anonymously' })
        )

        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'Send anonymously is enabled'
        )
        expect(within(composer).queryByTestId('composer-sent-by')).toBe(null)
        expect(
          within(composer).getByRole('button', { name: 'More' })
        ).toHaveFocus()
        await userEvent.click(
          within(composer).getByRole('button', { name: 'More' })
        )
        expect(
          screen.getByRole('menuitemcheckbox', { name: 'Send anonymously' })
        ).toHaveAttribute('aria-checked', 'true')
        await userEvent.keyboard('{Escape}')
        const sent = await sendAndGet(composer, jmapServer)
        expect(sent?.sender ?? null).toBe(null)
      })

      it('starts anonymous when the user always sends so as a team', async () => {
        const jmapServer = makeFakeJmapServer({
          mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()],
          identities: [
            makeIdentity({ id: 'identity-alice', mayDelete: false }),
            makeIdentity({
              id: 'identity-team',
              name: 'Team',
              email: 'team@example.com'
            })
          ],
          capabilities: { 'com:linagora:params:jmap:settings': {} },
          settings: { 'team-mailbox.send.anonymously': 'true' }
        })
        renderComposer(jmapServer)
        const composer = await openComposer()
        await fill(composer, { to: 'bob@example.com', subject: 'Default' })
        await chooseTeam(composer)

        expect(within(composer).queryByTestId('composer-sent-by')).toBe(null)
        const sent = await sendAndGet(composer, jmapServer)
        expect(sent?.sender ?? null).toBe(null)
      })

      it("offers no anonymous sending from the user's own address", async () => {
        const { jmapServer } = renderComposer(makeTeamServer())
        const composer = await openComposer()
        await fill(composer, { to: 'bob@example.com', subject: 'Own' })

        await userEvent.click(
          within(composer).getByRole('button', { name: 'More' })
        )
        expect(
          screen.queryByRole('menuitemcheckbox', { name: 'Send anonymously' })
        ).toBe(null)
        await userEvent.keyboard('{Escape}')
        const sent = await sendAndGet(composer, jmapServer)
        expect(sent?.sender ?? null).toBe(null)
      })

      it('saves the draft in the Drafts of the team mailbox', async () => {
        mockDraftIdleMs = 1500
        const { jmapServer } = renderComposer(makeTeamServer())
        const composer = await openComposer()
        await chooseTeam(composer)
        await fill(composer, { to: 'bob@example.com', subject: 'Team draft' })

        await waitFor(
          () => {
            expect(
              within(composer).getByTestId('composer-save-status')
            ).toHaveTextContent('Draft saved')
          },
          { timeout: 4000 }
        )
        expect(
          jmapServer.emails.map(email => [email.subject, email.mailboxIds])
        ).toEqual([['Team draft', { 'team-drafts': true }]])
      })

      it('moves the draft to the Drafts of the user when the identity goes back', async () => {
        const { jmapServer } = renderComposer(makeTeamServer())
        const composer = await openComposer()
        await chooseTeam(composer)
        await fill(composer, { to: 'bob@example.com', subject: 'Moving' })
        await waitFor(
          () => {
            expect(
              within(composer).getByTestId('composer-save-status')
            ).toHaveTextContent('Draft saved')
          },
          { timeout: 4000 }
        )

        await showFrom(composer)
        await userEvent.click(
          within(composer).getByTestId('composer-identity-select')
        )
        await userEvent.click(screen.getByRole('option', { name: /^Alice/ }))
        await userEvent.type(
          within(composer).getByRole('textbox', { name: 'Subject' }),
          '!'
        )

        await waitFor(
          () => {
            expect(jmapServer.emails.map(email => email.mailboxIds)).toEqual([
              { 'mailbox-drafts': true }
            ])
          },
          { timeout: 6000 }
        )
      }, 30_000)
    })

    it('shows the From line on request, with several identities only', async () => {
      const single = renderComposer()
      const first = await openComposer()
      expect(within(first).queryByTestId('composer-show-from-button')).toBe(
        null
      )
      expect(within(first).queryByTestId('composer-identity-select')).toBe(null)
      single.unmount()

      renderComposer(
        makeFakeJmapServer({
          identities: [
            makeIdentity({ id: 'identity-alice', mayDelete: false }),
            makeIdentity({
              id: 'identity-work',
              name: 'Work',
              mayDelete: true
            })
          ]
        })
      )
      const composer = await openComposer()
      expect(within(composer).queryByTestId('composer-identity-select')).toBe(
        null
      )
      await userEvent.click(
        within(composer).getByTestId('composer-show-from-button')
      )
      expect(
        within(composer).getByTestId('composer-identity-select')
      ).toBeVisible()
      expect(within(composer).queryByTestId('composer-show-from-button')).toBe(
        null
      )
    })

    it('shows the From line at once in a mailbox delegated to the user (#698)', async () => {
      writeMailboxView(FAKE_USERNAME, {
        kind: 'delegated',
        accountId: 'account-boss'
      })
      renderComposer(
        makeFakeJmapServer({
          delegatedAccounts: [
            { accountId: 'account-boss', name: 'boss@example.com' }
          ],
          identities: [
            makeIdentity({
              id: 'identity-boss',
              name: 'Boss',
              email: 'boss@example.com',
              mayDelete: false
            })
          ]
        })
      )
      const composer = await openComposer()

      expect(
        within(composer).getByTestId('composer-identity-select')
      ).toHaveTextContent('Boss <boss@example.com>')
    })

    describe('in a mailbox whose owner lets the user send only on their behalf', () => {
      const delegatedServer = (
        onBehalfOf: string[],
        capabilities: Record<string, unknown> = FAKE_DELEGATION_CAPABILITIES
      ): FakeJmapServer => {
        writeMailboxView(FAKE_USERNAME, {
          kind: 'delegated',
          accountId: 'account-boss'
        })
        const server = makeFakeJmapServer({
          capabilities,
          delegatedAccounts: [
            { accountId: 'account-boss', name: 'boss@example.com' }
          ],
          identities: [
            makeIdentity({
              id: 'identity-boss',
              name: 'Boss',
              email: 'boss@example.com',
              mayDelete: false
            })
          ]
        })
        installFakeDelegation(server, { onBehalfOf })
        return server
      }
      const createdSenders = (server: FakeJmapServer): unknown[] =>
        server
          .callsOf('Email/set')
          .flatMap(args =>
            Object.values((args.create ?? {}) as Record<string, unknown>)
          )
          .map(email => (email as { sender?: unknown }).sender)

      it('names the user in Sender, read only', async () => {
        const server = delegatedServer(['boss@example.com'])
        renderComposer(server)
        const composer = await openComposer()

        expect(
          await within(composer).findByTestId('composer-sent-by')
        ).toHaveTextContent(FAKE_USERNAME)
        await fill(composer, { to: 'carol@example.com', subject: 'Hi' })
        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send' })
        )
        await waitFor(() => {
          expect(server.callsOf('EmailSubmission/set')).toHaveLength(1)
        })
        expect(createdSenders(server)).toContainEqual([
          { name: null, email: FAKE_USERNAME }
        ])
      })

      it('lets the user choose to send on behalf of an owner they may send as, and remembers it', async () => {
        window.localStorage.clear()
        const server = delegatedServer([])
        renderComposer(server)
        let composer = await openComposer()
        expect(within(composer).queryByTestId('composer-sent-by')).toBe(null)

        await userEvent.click(
          within(composer).getByRole('button', { name: 'More' })
        )
        const item = await screen.findByRole('menuitemcheckbox', {
          name: 'Send on behalf'
        })
        expect(item).toHaveAttribute('aria-checked', 'false')
        await userEvent.click(item)
        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'Your address will show as the sender'
        )
        expect(
          within(composer).getByTestId('composer-sent-by')
        ).toHaveTextContent(FAKE_USERNAME)
        await fill(composer, { to: 'carol@example.com', subject: 'Hi' })
        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send' })
        )
        await waitFor(() => {
          expect(server.callsOf('EmailSubmission/set')).toHaveLength(1)
        })
        expect(createdSenders(server)).toContainEqual([
          { name: null, email: FAKE_USERNAME }
        ])

        // The next message from this mailbox keeps the choice
        await waitFor(() => {
          expect(screen.queryByRole('dialog', { name: /Hi/ })).toBe(null)
        })
        composer = await openComposer()
        expect(
          await within(composer).findByTestId('composer-sent-by')
        ).toHaveTextContent(FAKE_USERNAME)
        await userEvent.click(
          within(composer).getByRole('button', { name: 'More' })
        )
        expect(
          screen.getByRole('menuitemcheckbox', { name: 'Send on behalf' })
        ).toHaveAttribute('aria-checked', 'true')
        window.localStorage.clear()
      })

      it('offers no choice when the owner already makes the user send on their behalf', async () => {
        renderComposer(delegatedServer(['boss@example.com']))
        const composer = await openComposer()
        await within(composer).findByTestId('composer-sent-by')

        await userEvent.click(
          within(composer).getByRole('button', { name: 'More' })
        )
        await screen.findByRole('menu')
        expect(
          screen.queryByRole('menuitemcheckbox', { name: 'Send on behalf' })
        ).toBe(null)
      })

      it('leaves Sender out on a server without sendAs, as before', async () => {
        const server = delegatedServer(
          ['boss@example.com'],
          FAKE_DELEGATION_CAPABILITIES_WITHOUT_SEND_AS
        )
        renderComposer(server)
        const composer = await openComposer()

        expect(
          within(composer).getByTestId('composer-identity-select')
        ).toHaveTextContent('Boss <boss@example.com>')
        expect(within(composer).queryByTestId('composer-sent-by')).toBe(null)
        expect(server.callsOf('DelegatedAccount/get')).toEqual([])
      })

      it('names the user in Sender even without a From line', async () => {
        const server = delegatedServer(['boss@example.com'])
        server.identities = []
        renderComposer(server)
        const composer = await openComposer()

        expect(
          await within(composer).findByTestId('composer-sent-by')
        ).toHaveTextContent(FAKE_USERNAME)
        expect(within(composer).queryByTestId('composer-identity-select')).toBe(
          null
        )
      })

      it('names the user by the name of their own identity', async () => {
        const server = delegatedServer(['boss@example.com'])
        server.identities = [
          ...server.identities,
          makeIdentity({
            id: 'identity-alice',
            name: 'Alice Martin',
            email: FAKE_USERNAME,
            mayDelete: true
          })
        ]
        renderComposer(server)
        const composer = await openComposer()

        expect(
          await within(composer).findByTestId('composer-sent-by')
        ).toHaveTextContent(`Alice Martin <${FAKE_USERNAME}>`)
        await fill(composer, { to: 'carol@example.com', subject: 'Hi' })
        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send' })
        )
        await waitFor(() => {
          expect(server.callsOf('EmailSubmission/set')).toHaveLength(1)
        })
        expect(createdSenders(server)).toContainEqual([
          { name: 'Alice Martin', email: FAKE_USERNAME }
        ])
      })

      it('cannot send until the server tells whether the user may send as the owner', async () => {
        const server = delegatedServer(['boss@example.com'])
        const release = server.holdRequests('DelegatedAccount/get')
        renderComposer(server)
        const composer = await openComposer()

        await fill(composer, { to: 'carol@example.com', subject: 'Hi' })
        const send = within(composer).getByRole('button', { name: 'Send' })
        expect(send).toBeDisabled()
        expect(within(composer).queryByTestId('composer-sent-by')).toBe(null)

        release()
        expect(
          await within(composer).findByTestId('composer-sent-by')
        ).toHaveTextContent(FAKE_USERNAME)
        await waitFor(() => {
          expect(send).toBeEnabled()
        })
      })

      it('sends on behalf of the owner when the server cannot tell', async () => {
        const server = delegatedServer([])
        server.methodErrors.set('DelegatedAccount/get', 'serverFail')
        renderComposer(server)
        const composer = await openComposer()

        expect(
          await within(composer).findByTestId('composer-sent-by')
        ).toHaveTextContent(FAKE_USERNAME)
        await fill(composer, { to: 'carol@example.com', subject: 'Hi' })
        await userEvent.click(
          within(composer).getByRole('button', { name: 'Send' })
        )
        await waitFor(() => {
          expect(server.callsOf('EmailSubmission/set')).toHaveLength(1)
        })
        expect(createdSenders(server)).toContainEqual([
          { name: null, email: FAKE_USERNAME }
        ])
      })

      it('leaves Sender out when the user may send as the owner', async () => {
        const server = delegatedServer([])
        renderComposer(server)
        const composer = await openComposer()

        expect(
          within(composer).getByTestId('composer-identity-select')
        ).toHaveTextContent('Boss <boss@example.com>')
        expect(within(composer).queryByTestId('composer-sent-by')).toBe(null)
      })
    })

    it('swaps the Bcc of the identity when another one is chosen', async () => {
      renderComposer(
        makeFakeJmapServer({
          identities: [
            makeIdentity({
              id: 'identity-alice',
              mayDelete: false,
              bcc: [{ name: null, email: 'archive@example.com' }]
            }),
            makeIdentity({
              id: 'identity-work',
              name: 'Work',
              mayDelete: true,
              bcc: [{ name: null, email: 'boss@example.com' }]
            })
          ]
        })
      )
      const composer = await openComposer()
      const bcc = (): string[] =>
        within(within(composer).getByTestId('composer-bcc-field'))
          .queryAllByTestId('recipient-chip')
          .map(chip => chip.textContent)
      expect(bcc()).toEqual(['archive@example.com'])

      await showFrom(composer)
      await userEvent.click(
        within(composer).getByTestId('composer-identity-select')
      )
      await userEvent.click(screen.getByRole('option', { name: /^Work/ }))

      expect(bcc()).toEqual(['boss@example.com'])
    })

    it('reminds a file said attached, not the one of the signature', async () => {
      const { jmapServer } = renderComposer(
        makeFakeJmapServer({
          identities: [
            makeIdentity({
              id: 'identity-alice',
              mayDelete: false,
              textSignature: 'Signature file'
            })
          ]
        })
      )
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Reminder' })
      const body = within(composer).getByRole('textbox', {
        name: 'Message body'
      })
      await userEvent.click(body)
      await userEvent.keyboard('The PJ is there')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      const dialog = await screen.findByRole('dialog', {
        name: 'Forgot to attach a file?'
      })
      expect(dialog).toHaveTextContent(
        'You wrote "pj" in your message but did not add any attachments.'
      )
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Cancel' })
      )
      expect(jmapServer.submitted).toEqual([])

      await userEvent.click(
        await within(composer).findByRole('button', { name: 'Send' })
      )
      await userEvent.click(
        await screen.findByRole('button', { name: 'Send message' })
      )
      await waitFor(() => {
        expect(jmapServer.submitted).toHaveLength(1)
      })
    })

    it('asks for a recipient first', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { subject: 'Nobody' })

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      const alert = await screen.findByRole('dialog', {
        name: 'Sending failed'
      })
      expect(alert).toHaveTextContent(
        'Your email should have at least one recipient'
      )
      await userEvent.click(
        within(alert).getByRole('button', { name: 'Add recipients' })
      )
      expect(jmapServer.submitted).toEqual([])
    })

    it('refuses an invalid address', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'wrong', subject: 'Invalid' })

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      expect(
        await screen.findByText(
          'Check the correctness of email addresses and try again'
        )
      ).toBeVisible()
      expect(jmapServer.submitted).toEqual([])
    })

    it('gives an edited recipient back, in its place, on Escape', async () => {
      renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'a@example.com,b@example.com,c@example.com' })
      const input = within(composer).getByRole('combobox', { name: 'To' })
      const names = (): (string | null)[] =>
        within(composer)
          .getAllByTestId('recipient-chip')
          .map(chip => chip.getAttribute('aria-label'))

      await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{F2}')
      expect(names()).toEqual(['a@example.com', 'c@example.com'])
      expect(input).toHaveValue('b@example.com')
      await userEvent.type(input, 'xx')

      await userEvent.keyboard('{Escape}')
      expect(names()).toEqual([
        'a@example.com',
        'b@example.com',
        'c@example.com'
      ])
      expect(input).toHaveValue('')
      // The window did not fold: its fields are still there
      expect(
        within(composer).getByRole('textbox', { name: 'Subject' })
      ).toBeVisible()
    })

    it('says a recipient added', async () => {
      renderComposer()
      const composer = await openComposer()

      await fill(composer, { to: 'bob@example.com' })

      expect(
        within(within(composer).getByTestId('composer-to-field')).getByRole(
          'status'
        )
      ).toHaveTextContent('bob@example.com added')
    })

    it('asks before sending without a subject', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com' })

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )
      const dialog = await screen.findByRole('dialog', {
        name: 'Empty subject'
      })
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Send anyway' })
      )

      await waitFor(() => {
        expect(jmapServer.submitted).toHaveLength(1)
      })
    })

    it('says why the server refused it, the message kept as a draft', async () => {
      const jmapServer = makeFakeJmapServer()
      jmapServer.setErrors.set('submission', 'forbiddenMailFrom')
      renderComposer(jmapServer)
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Refused' })

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      expect(await within(composer).findByRole('alert')).toHaveTextContent(
        'Failure to send your message, because you may not send from this address.'
      )
      expect(screen.getByRole('dialog', { name: 'Refused' })).toBeVisible()
      expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
        'Refused'
      ])
    })

    it('explains that sending waits for the domain activation', async () => {
      const jmapServer = makeFakeJmapServer()
      jmapServer.setErrors.set('submission', 'forbiddenToSend')
      jmapServer.setErrorProperties.set('submission', {
        description:
          'Domain activation is pending: mail DNS configuration is not validated'
      })
      renderComposer(jmapServer)
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Pending' })

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      expect(await within(composer).findByRole('alert')).toHaveTextContent(
        'your domain is still being activated'
      )
      expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
        'Pending'
      ])
    })

    it('flags the recipients the server refused and names them in a toast', async () => {
      const jmapServer = makeFakeJmapServer()
      jmapServer.setErrors.set('submission', 'invalidRecipients')
      jmapServer.setErrorProperties.set('submission', {
        invalidRecipients: ['bob@example.com']
      })
      renderComposer(jmapServer)
      const composer = await openComposer()
      await fill(composer, {
        to: 'alice@example.com,bob@example.com',
        subject: 'Refused recipient'
      })

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Failure to send your message, because these recipients are invalid: bob@example.com'
      )
      const chips = within(composer).getAllByTestId('recipient-chip')
      expect(
        chips.map(chip => [
          chip.getAttribute('aria-label'),
          chip.getAttribute('data-invalid')
        ])
      ).toEqual([
        ['alice@example.com', null],
        ['bob@example.com, invalid address', 'true']
      ])
      expect(
        screen.getByRole('dialog', { name: 'Refused recipient' })
      ).toBeVisible()
    })
  })

  describe('drafts', () => {
    it('saves the draft once the typing stops, and closes without asking', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Autosaved' })

      await waitFor(
        () => {
          expect(
            within(composer).getByTestId('composer-save-status')
          ).toHaveTextContent('Draft saved')
        },
        { timeout: 4000 }
      )
      // Said once, by the live region of the autosave: the line is only read
      expect(
        within(composer).getByTestId('composer-save-announcement')
      ).toHaveTextContent('Draft saved')
      expect(
        within(composer).getByTestId('composer-save-status')
      ).not.toHaveAttribute('role')
      expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
        'Autosaved'
      ])

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Close' })
      )
      const toast = await screen.findByTestId('toast')
      expect(toast).toHaveTextContent('Draft saved')
      expect(screen.queryByRole('dialog', { name: 'Save message' })).toBe(null)

      // The draft made here can go at once
      await userEvent.click(
        within(toast).getByRole('button', { name: 'Discard' })
      )
      await waitFor(() => {
        expect(draftsOf(jmapServer)).toEqual([])
      })
    })

    it('sends the horizontal rule of a draft opened again', async () => {
      const jmapServer = makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'draft-1',
              mailboxIds: { 'mailbox-drafts': true },
              keywords: { $draft: true, $seen: true },
              subject: 'Ruled',
              to: [{ name: null, email: 'bob@example.com' }]
            },
            { html: '<p>Above</p><hr><p>Below</p>' }
          )
        ]
      })
      renderComposer(jmapServer)
      const composer = await openComposer('Open draft')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      await waitFor(() => {
        expect(jmapServer.submitted).toHaveLength(1)
      })
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      expect(
        Object.values(sent?.bodyValues ?? {})
          .map(value => value.value)
          .join('')
      ).toContain('<div>Above</div><hr><div>Below</div>')
    })

    it('reopens a draft with its fields and its identity, in one composer', async () => {
      const jmapServer = makeFakeJmapServer({
        identities: [
          makeIdentity({ id: 'identity-alice', mayDelete: false }),
          makeIdentity({ id: 'identity-work', name: 'Work', mayDelete: true })
        ],
        emails: [
          makeEmailWithBody(
            {
              id: 'draft-1',
              mailboxIds: { 'mailbox-drafts': true },
              keywords: { $draft: true, $seen: true },
              subject: 'Reopened',
              to: [{ name: 'Bob', email: 'bob@example.com' }],
              cc: [{ name: null, email: 'carol@example.com' }],
              headers: { 'X-JMAP-Identity': 'identity-work' }
            },
            { html: '<div>Draft body</div>' }
          )
        ]
      })
      renderComposer(jmapServer)
      const composer = await openComposer('Open draft')

      expect(
        within(composer).getByRole('textbox', { name: 'Subject' })
      ).toHaveValue('Reopened')
      expect(
        within(composer).getByRole('combobox', { name: 'Cc' })
      ).toBeVisible()
      expect(
        within(composer).queryByRole('combobox', { name: 'Reply to' })
      ).toBe(null)
      expect(
        within(composer).getByTestId('composer-identity-select')
      ).toHaveTextContent('Work')
      expect(
        within(composer).getByRole('textbox', { name: 'Message body' })
      ).toHaveTextContent('Draft body')

      // Opening it again shows the same composer
      await userEvent.click(screen.getByRole('button', { name: 'Open draft' }))
      expect(screen.getAllByRole('dialog', { name: 'Reopened' })).toHaveLength(
        1
      )
    })

    it('keeps the remote images of a reopened draft unloaded until asked', async () => {
      const jmapServer = makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'draft-1',
              mailboxIds: { 'mailbox-drafts': true },
              keywords: { $draft: true, $seen: true },
              subject: 'Tracked',
              to: [{ name: null, email: 'bob@example.com' }]
            },
            {
              html: '<div>Hi <img src="https://tracker.example/p.png" alt="pixel"></div>'
            }
          )
        ]
      })
      renderComposer(jmapServer)
      const composer = await openComposer('Open draft')

      const image = (): Element | null =>
        composer.querySelector('img[alt="pixel"]')
      expect(image()?.getAttribute('src') ?? '').toBe('')
      const banner = within(composer).getByTestId('remote-content-banner')
      expect(banner).toHaveTextContent('hidden')

      await userEvent.click(
        within(banner).getByRole('button', { name: /show/i })
      )

      expect(image()).toHaveAttribute('src', 'https://tracker.example/p.png')
      expect(within(composer).queryByTestId('remote-content-banner')).toBe(null)
    })

    it('says "Draft saved" once when the user saves, in the toast and not in the window', async () => {
      mockDraftIdleMs = 1500
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'By hand' })

      // As tmail-flutter: a button beside "Delete", not in "More"
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Save as draft' })
      )

      await waitFor(() => {
        expect(draftsOf(jmapServer)).toHaveLength(1)
      })
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Draft saved'
      )
      expect(
        within(composer).getByTestId('composer-save-status')
      ).toHaveTextContent('Draft saved')
      // Of the live regions, only the toast says it
      expect(
        screen
          .getAllByRole('status')
          .filter(region => region.textContent.includes('Draft saved'))
      ).toHaveLength(1)
    })

    it('keeps the previous version of a draft when the server refuses the new one', async () => {
      const jmapServer = makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'draft-1',
              mailboxIds: { 'mailbox-drafts': true },
              keywords: { $draft: true, $seen: true },
              subject: 'Kept',
              to: [{ name: 'Bob', email: 'bob@example.com' }]
            },
            { html: '<div>Draft body</div>' }
          )
        ]
      })
      jmapServer.setErrors.set('draft', 'overQuota')
      const error = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined)
      renderComposer(jmapServer)
      const composer = await openComposer('Open draft')
      const status = within(composer).getByTestId('composer-save-status')

      await fill(composer, { subject: ' edited' })
      await waitFor(
        () => {
          expect(status).toHaveTextContent('Draft not saved')
        },
        { timeout: 4000 }
      )
      expect(draftsOf(jmapServer).map(email => email.id)).toEqual(['draft-1'])
      expect(draftsOf(jmapServer)[0]?.subject).toBe('Kept')

      // Accepted again: the new version replaces the old one
      jmapServer.setErrors.clear()
      await fill(composer, { subject: '!' })
      await waitFor(
        () => {
          expect(status).toHaveTextContent('Draft saved')
        },
        { timeout: 4000 }
      )
      expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
        'Kept edited!'
      ])
      error.mockRestore()
    }, 10_000)

    it('destroys with the next save a previous version it failed to destroy', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      const status = within(composer).getByTestId('composer-save-status')
      await fill(composer, { to: 'bob@example.com', subject: 'One' })
      await waitFor(
        () => {
          expect(status).toHaveTextContent('Draft saved')
        },
        { timeout: 4000 }
      )
      const [first] = draftsOf(jmapServer)
      jmapServer.setErrors.set(first?.id ?? '', 'forbidden')
      const warn = jest
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined)

      await fill(composer, { subject: ' two' })
      await waitFor(
        () => {
          expect(draftsOf(jmapServer)).toHaveLength(2)
        },
        { timeout: 4000 }
      )

      jmapServer.setErrors.clear()
      await fill(composer, { subject: ' three' })
      await waitFor(
        () => {
          expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
            'One two three'
          ])
        },
        { timeout: 4000 }
      )
      warn.mockRestore()
    })

    it('destroys with the next save a version whose answer was lost', async () => {
      const { jmapServer } = renderComposer()
      const composer = await openComposer()
      const status = within(composer).getByTestId('composer-save-status')
      const error = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined)
      jmapServer.loseNextResponse('Email/set')

      await fill(composer, { to: 'bob@example.com', subject: 'One' })
      await waitFor(
        () => {
          expect(status).toHaveTextContent('Draft not saved')
        },
        { timeout: 4000 }
      )
      // Created all the same, its id unknown to the composer
      expect(draftsOf(jmapServer)).toHaveLength(1)

      await fill(composer, { subject: ' two' })
      await waitFor(
        () => {
          expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
            'One two'
          ])
        },
        { timeout: 4000 }
      )
      expect(
        draftsOf(jmapServer)[0]?.headers?.['X-Twake-Draft-Session']
      ).toMatch(/^[0-9a-f-]{36}$/)
      error.mockRestore()
    })

    it('comes back after a reload, until closed', async () => {
      mockDraftIdleMs = 1500
      const snapshot: ComposerSnapshot = {
        identityId: 'identity-alice',
        recipients: {
          to: [{ name: null, email: 'bob@example.com' }],
          cc: [],
          bcc: [],
          replyTo: []
        },
        shown: [],
        subject: 'Before the reload',
        html: '<p>Kept text</p>',
        images: [],
        attachments: [],
        draftId: null,
        savedFingerprint: null,
        opensOn: 'recipients'
      }
      await keepComposer('Before the reload', snapshot)
      renderComposer()

      const composer = await screen.findByRole('dialog', {
        name: 'Before the reload'
      })
      expect(
        await within(composer).findByRole('textbox', { name: 'Message body' })
      ).toHaveTextContent('Kept text')
      expect(
        within(composer)
          .getAllByTestId('recipient-chip')
          .map(chip => chip.textContent)
      ).toEqual(['bob@example.com'])

      // Never saved on the server: closing asks, what was typed is not lost
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Close' })
      )
      await userEvent.click(
        await screen.findByRole('button', { name: 'Discard changes' })
      )
      await waitFor(async () => {
        expect(await kept()).toEqual([])
      })
    })

    it('saves a composer back from the browser when its message was never saved, once the user stays idle', async () => {
      const snapshot: ComposerSnapshot = {
        identityId: 'identity-alice',
        recipients: {
          to: [{ name: null, email: 'bob@example.com' }],
          cc: [],
          bcc: [],
          replyTo: []
        },
        shown: [],
        subject: 'Typed before the reload',
        html: '<p>Kept text</p>',
        images: [],
        attachments: [],
        draftId: null,
        savedFingerprint: null
      }
      await keepComposer('Typed before the reload', snapshot)
      const { jmapServer } = renderComposer()
      await screen.findByRole('dialog', { name: 'Typed before the reload' })

      await waitFor(
        () => {
          expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
            'Typed before the reload'
          ])
        },
        { timeout: 4000 }
      )
    })

    it('keeps nothing of a message nobody typed in', async () => {
      renderComposer()
      await openComposer()

      window.dispatchEvent(new Event('pagehide'))
      // Let the writes of the browser settle
      await new Promise(resolve => setTimeout(resolve, 100))

      expect(await kept()).toEqual([])
    })
  })

  describe('print', () => {
    beforeEach(() => {
      jest.mocked(printHtmlDocument).mockClear()
    })

    it('prints the message as written: sender, recipients, subject and body', async () => {
      renderComposer()
      const composer = await openComposer()
      await fill(composer, { to: 'bob@example.com', subject: 'Printed draft' })
      await userEvent.click(
        within(composer).getByRole('textbox', { name: 'Message body' })
      )
      await userEvent.paste('Hello <Bob>')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'More' })
      )
      await userEvent.click(screen.getByRole('menuitem', { name: 'Print' }))

      await waitFor(() => {
        expect(printHtmlDocument).toHaveBeenCalledTimes(1)
      })
      const document = jest.mocked(printHtmlDocument).mock.calls[0]?.[0] ?? ''
      expect(document).toContain('<title>Twake Mail - Printed draft</title>')
      expect(document).toContain('<b>Alice Martin</b> &lt;')
      expect(document).toContain('To: bob@example.com')
      expect(document).toContain('Hello &lt;Bob&gt;')
      expect(screen.queryByRole('menu')).toBe(null)
    })

    it('says so when printing failed', async () => {
      jest
        .mocked(printHtmlDocument)
        .mockRejectedValueOnce(new Error('No frame'))
      jest.spyOn(console, 'error').mockImplementation(() => undefined)
      renderComposer()
      const composer = await openComposer()

      await userEvent.click(
        within(composer).getByRole('button', { name: 'More' })
      )
      await userEvent.click(screen.getByRole('menuitem', { name: 'Print' }))

      await waitFor(() => {
        expect(screen.getByTestId('toast')).toHaveTextContent('Printing failed')
      })
      jest.mocked(console.error).mockRestore()
    })
  })

  describe('templates', () => {
    function templatesOf(server: FakeJmapServer): typeof server.emails {
      const folder = server.mailboxes.find(
        mailbox => mailbox.name === 'Templates'
      )
      return server.emails.filter(
        email => folder !== undefined && folder.id in email.mailboxIds
      )
    }

    async function saveAsTemplate(composer: HTMLElement): Promise<void> {
      await userEvent.click(
        within(composer).getByRole('button', { name: 'More' })
      )
      await userEvent.click(
        screen.getByRole('menuitem', { name: 'Save as template' })
      )
    }

    it('saves a message as a template, in a Templates folder made for it, then updates it', async () => {
      const jmapServer = makeFakeJmapServer()
      renderComposer(jmapServer)
      const composer = await openComposer()
      await fill(composer, { subject: 'test subject' })

      await saveAsTemplate(composer)

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Save message to template folder successfully'
      )
      expect(templatesOf(jmapServer)).toEqual([
        expect.objectContaining({
          subject: 'test subject',
          keywords: { $seen: true }
        })
      ])
      const [first] = templatesOf(jmapServer)

      await userEvent.click(
        within(composer).getByRole('textbox', { name: 'Subject' })
      )
      await userEvent.keyboard('{End}')
      await userEvent.paste(' updated')
      await saveAsTemplate(composer)

      await waitFor(() => {
        expect(screen.getByTestId('toast')).toHaveTextContent(
          'Update message to template folder successfully'
        )
      })
      await waitFor(() => {
        expect(templatesOf(jmapServer).map(email => email.subject)).toEqual([
          'test subject updated'
        ])
      })
      expect(templatesOf(jmapServer)[0]?.id).not.toBe(first?.id)
      expect(
        jmapServer.mailboxes.filter(mailbox => mailbox.name === 'Templates')
      ).toHaveLength(1)
      // Kept as a template: no draft left, closing asks nothing
      expect(draftsOf(jmapServer)).toEqual([])
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Close' })
      )
      await waitFor(() => {
        expect(screen.queryByTestId('composer')).toBe(null)
      })
      expect(draftsOf(jmapServer)).toEqual([])
    })

    it('opens a template as a new message that saving as template updates', async () => {
      const templates = makeMailbox({
        id: 'mailbox-templates',
        name: 'Templates'
      })
      const jmapServer = makeFakeJmapServer({
        mailboxes: [...makeDefaultMailboxes(), templates],
        emails: [
          makeEmailWithBody(
            {
              id: 'template-1',
              mailboxIds: { 'mailbox-templates': true },
              keywords: { $seen: true },
              subject: 'Weekly report',
              to: [{ name: null, email: 'team@example.com' }]
            },
            { html: '<div>Done this week:</div>' }
          )
        ]
      })
      renderComposer(jmapServer)
      const composer = await openComposer('Open template')

      expect(
        within(composer).getByRole('textbox', { name: 'Subject' })
      ).toHaveValue('Weekly report')
      expect(
        within(composer).getByRole('textbox', { name: 'Message body' })
      ).toHaveTextContent('Done this week:')
      await saveAsTemplate(composer)

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Update message to template folder successfully'
      )
      await waitFor(() => {
        expect(templatesOf(jmapServer)).toHaveLength(1)
      })
      expect(templatesOf(jmapServer)[0]?.id).not.toBe('template-1')
    })

    describe('as a team mailbox', () => {
      function makeTeamServer(
        options: Parameters<typeof makeTeamMailboxes>[0] = {},
        without: string[] = []
      ): FakeJmapServer {
        return makeFakeJmapServer({
          mailboxes: [
            ...makeDefaultMailboxes(),
            ...makeTeamMailboxes(options).filter(
              mailbox => !without.includes(mailbox.id)
            )
          ],
          identities: [
            makeIdentity({ id: 'identity-alice', mayDelete: false }),
            makeIdentity({
              id: 'identity-team',
              name: 'Team',
              email: 'team@example.com'
            })
          ]
        })
      }

      async function chooseTeam(composer: HTMLElement): Promise<void> {
        await showFrom(composer)
        await userEvent.click(
          within(composer).getByTestId('composer-identity-select')
        )
        await userEvent.click(screen.getByRole('option', { name: /^Team/ }))
      }

      it('files the template in the Templates of the team mailbox of the identity', async () => {
        const jmapServer = makeTeamServer()
        renderComposer(jmapServer)
        const composer = await openComposer()
        await chooseTeam(composer)
        await fill(composer, { subject: 'Team template' })

        await saveAsTemplate(composer)

        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'Save message to template folder successfully'
        )
        expect(
          jmapServer.emails.map(email => [email.subject, email.mailboxIds])
        ).toEqual([['Team template', { 'team-templates': true }]])
      })

      it('creates the Templates of the team mailbox under its root when it has none', async () => {
        const jmapServer = makeTeamServer({}, ['team-templates'])
        renderComposer(jmapServer)
        const composer = await openComposer()
        await chooseTeam(composer)
        await fill(composer, { subject: 'Team template' })

        await saveAsTemplate(composer)

        await screen.findByTestId('toast')
        const created = jmapServer.mailboxes.filter(
          mailbox => mailbox.name === 'Templates'
        )
        expect(created).toEqual([
          expect.objectContaining({
            parentId: 'team',
            namespace: expect.any(String)
          })
        ])
        expect(jmapServer.emails[0]?.mailboxIds).toEqual({
          [created[0]?.id ?? '']: true
        })
      })

      it('keeps the template in the own Templates when the rights do not allow the team ones', async () => {
        const jmapServer = makeTeamServer({
          rights: { mayAddItems: false, mayCreateChild: false }
        })
        renderComposer(jmapServer)
        const composer = await openComposer()
        await chooseTeam(composer)
        await fill(composer, { subject: 'Mine' })

        await saveAsTemplate(composer)

        await screen.findByTestId('toast')
        const own = jmapServer.mailboxes.find(
          mailbox => mailbox.name === 'Templates' && mailbox.parentId === null
        )
        expect(own).not.toBe(undefined)
        expect(jmapServer.emails[0]?.mailboxIds).toEqual({
          [own?.id ?? '']: true
        })
      })
    })

    describe('saved from a reopened draft', () => {
      function serverWithDraftIn(mailboxId: string): FakeJmapServer {
        return makeFakeJmapServer({
          mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()],
          emails: [
            makeEmailWithBody(
              {
                id: 'draft-1',
                mailboxIds: { [mailboxId]: true },
                keywords: { $draft: true, $seen: true },
                subject: 'Reopened'
              },
              { html: '<div>Body</div>' }
            )
          ]
        })
      }

      /** The emails kept as templates: neither drafts nor the opened one */
      function savedTemplates(server: FakeJmapServer): typeof server.emails {
        return server.emails.filter(email => email.keywords.$draft !== true)
      }

      it('destroys the draft it was opened on', async () => {
        const jmapServer = serverWithDraftIn('mailbox-drafts')
        renderComposer(jmapServer)
        const composer = await openComposer('Open draft')
        await screen.findByDisplayValue('Reopened')

        await saveAsTemplate(composer)

        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'Save message to template folder successfully'
        )
        await waitFor(() => {
          expect(draftsOf(jmapServer)).toEqual([])
        })
        expect(savedTemplates(jmapServer).map(email => email.subject)).toEqual([
          'Reopened'
        ])
      })

      it('asks before destroying a draft of a team mailbox, and destroys it when told to', async () => {
        const jmapServer = serverWithDraftIn('team-drafts')
        renderComposer(jmapServer)
        const composer = await openComposer('Open draft')
        await screen.findByDisplayValue('Reopened')

        await saveAsTemplate(composer)
        const dialog = await screen.findByRole('dialog', {
          name: 'Delete the shared draft?'
        })
        expect(savedTemplates(jmapServer)).toEqual([])
        await userEvent.click(
          within(dialog).getByRole('button', {
            name: 'Save and delete the draft'
          })
        )

        await waitFor(() => {
          expect(
            jmapServer.emails.filter(email => 'team-drafts' in email.mailboxIds)
          ).toEqual([])
        })
        expect(savedTemplates(jmapServer)).toHaveLength(1)
      })

      it('keeps the shared draft when told to', async () => {
        const jmapServer = serverWithDraftIn('team-drafts')
        renderComposer(jmapServer)
        const composer = await openComposer('Open draft')
        await screen.findByDisplayValue('Reopened')

        await saveAsTemplate(composer)
        await userEvent.click(
          await screen.findByRole('button', {
            name: 'Save and keep the draft'
          })
        )

        await waitFor(() => {
          expect(savedTemplates(jmapServer)).toHaveLength(1)
        })
        expect(
          jmapServer.emails.filter(email => 'team-drafts' in email.mailboxIds)
        ).toHaveLength(1)
      })

      it('saves nothing when the question is cancelled', async () => {
        const jmapServer = serverWithDraftIn('team-drafts')
        renderComposer(jmapServer)
        const composer = await openComposer('Open draft')
        await screen.findByDisplayValue('Reopened')

        await saveAsTemplate(composer)
        await userEvent.click(
          await screen.findByRole('button', { name: 'Cancel' })
        )

        await waitFor(() => {
          expect(
            screen.queryByRole('dialog', { name: 'Delete the shared draft?' })
          ).toBe(null)
        })
        expect(savedTemplates(jmapServer)).toEqual([])
        expect(jmapServer.emails).toHaveLength(1)
      })
    })

    describe('template editor', () => {
      function serverWithTemplate(): FakeJmapServer {
        return makeFakeJmapServer({
          mailboxes: [
            ...makeDefaultMailboxes(),
            makeMailbox({ id: 'mailbox-templates', name: 'Templates' })
          ],
          emails: [
            makeEmailWithBody(
              {
                id: 'template-1',
                mailboxIds: { 'mailbox-templates': true },
                keywords: { $seen: true },
                subject: 'Weekly report',
                preview: 'Done this week'
              },
              { html: '<div>Done this week:</div>' }
            )
          ]
        })
      }

      it('saves a new template with Save, without Send nor draft, and closes', async () => {
        const jmapServer = serverWithTemplate()
        renderComposer(jmapServer)
        const composer = await openComposer('New template')

        expect(within(composer).queryByRole('button', { name: 'Send' })).toBe(
          null
        )
        expect(
          within(composer).queryByTestId('composer-delete-draft-button')
        ).toBe(null)
        await userEvent.click(
          within(composer).getByRole('button', { name: 'More' })
        )
        // A template may carry the Reply-To its messages go out with
        expect(
          screen.getByRole('menuitem', { name: 'Reply to' })
        ).toBeInTheDocument()
        expect(
          screen.queryByRole('menuitem', { name: 'Save as template' })
        ).toBe(null)
        await userEvent.keyboard('{Escape}')
        await fill(composer, { subject: 'Monthly report' })
        await userEvent.click(
          within(composer).getByRole('button', { name: 'Save' })
        )

        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'Save message to template folder successfully'
        )
        await waitFor(() => {
          expect(screen.queryByRole('textbox', { name: 'Message body' })).toBe(
            null
          )
        })
        expect(
          templatesOf(jmapServer)
            .map(email => email.subject)
            .sort()
        ).toEqual(['Monthly report', 'Weekly report'])
        expect(draftsOf(jmapServer)).toEqual([])
      })

      it('replaces the template it edits', async () => {
        const jmapServer = serverWithTemplate()
        renderComposer(jmapServer)
        const composer = await openComposer('Edit template')
        await waitFor(() => {
          expect(
            within(composer).getByRole('textbox', { name: 'Subject' })
          ).toHaveValue('Weekly report')
        })
        const subject = within(composer).getByRole('textbox', {
          name: 'Subject'
        })
        // The window moves the focus once loaded: a typed text could land
        // in the body
        fireEvent.change(subject, { target: { value: 'Weekly report v2' } })
        expect(subject).toHaveValue('Weekly report v2')

        await userEvent.click(
          within(composer).getByRole('button', { name: 'Save' })
        )

        expect(await screen.findByTestId('toast')).toHaveTextContent(
          'Update message to template folder successfully'
        )
        await waitFor(() => {
          expect(templatesOf(jmapServer).map(email => email.subject)).toEqual([
            'Weekly report v2'
          ])
        })
        expect(draftsOf(jmapServer)).toEqual([])
      })

      it('asks to save the changes of the template on close', async () => {
        renderComposer(serverWithTemplate())
        const composer = await openComposer('New template')
        await fill(composer, { subject: 'Monthly report' })

        await userEvent.click(
          within(composer).getByTestId('composer-close-button')
        )

        expect(
          await screen.findByText('Save the changes to this template?')
        ).toBeInTheDocument()
      })
    })

    describe('insert template', () => {
      function serverWithTemplates(): FakeJmapServer {
        return makeFakeJmapServer({
          mailboxes: [
            ...makeDefaultMailboxes(),
            makeMailbox({ id: 'mailbox-templates', name: 'Templates' }),
            ...makeTeamMailboxes()
          ],
          emails: [
            makeEmailWithBody(
              {
                id: 'template-1',
                mailboxIds: { 'mailbox-templates': true },
                keywords: { $seen: true },
                subject: 'Weekly report',
                preview: 'Done this week'
              },
              { html: '<div>Done this week:</div>' }
            ),
            makeEmailWithBody(
              {
                id: 'template-2',
                mailboxIds: { 'team-templates': true },
                keywords: { $seen: true },
                subject: 'Welcome aboard',
                preview: 'Glad to have you'
              },
              { html: '<div>Glad to have you</div>' }
            )
          ]
        })
      }

      /**
       * A control of the composer by its role and name, even while the sheet
       * or the dialog over it is leaving: until its exit transition ends, a
       * timer that a busy CI runner can stretch past the wait of `waitFor`,
       * the composer stays hidden from the accessibility tree
       */
      function control(
        composer: HTMLElement,
        role: 'button' | 'textbox',
        name: string
      ): HTMLElement {
        return within(composer).getByRole(role, { name, hidden: true })
      }

      async function openPicker(composer: HTMLElement): Promise<HTMLElement> {
        await userEvent.click(control(composer, 'button', 'More'))
        await userEvent.click(
          screen.getByRole('menuitem', { name: 'Insert template' })
        )
        return screen.findByRole('dialog', { name: 'Insert a template' })
      }

      it('lists the templates of the user and of the team mailboxes, filterable and announcing the results', async () => {
        renderComposer(serverWithTemplates())
        const composer = await openComposer()
        const picker = await openPicker(composer)

        const field = await within(picker).findByRole('combobox', {
          name: 'Search templates'
        })
        expect(field).toHaveFocus()
        expect(
          within(picker)
            .getAllByRole('option')
            .map(option => option.textContent)
            .sort()
        ).toEqual([
          expect.stringContaining('Weekly report'),
          expect.stringContaining('Welcome aboard')
        ])

        await userEvent.type(field, 'welc')

        // The listed ones filter at once, a word begun too
        expect(within(picker).getAllByRole('option')).toHaveLength(1)
        // Counted once the server has searched the others
        await waitFor(() => {
          expect(
            within(picker)
              .getAllByRole('status')
              .map(region => region.textContent)
          ).toContain('1 template found')
        })
      })

      it('lists the 16 newest templates and finds the others by a search on the server', async () => {
        const jmapServer = makeFakeJmapServer({
          mailboxes: [
            ...makeDefaultMailboxes(),
            makeMailbox({ id: 'mailbox-templates', name: 'Templates' })
          ],
          emails: Array.from({ length: 17 }, (_, index) =>
            makeEmailWithBody(
              {
                id: `template-${index}`,
                mailboxIds: { 'mailbox-templates': true },
                keywords: { $seen: true },
                subject: index === 0 ? 'Old budget' : `Template ${index}`,
                preview: '',
                receivedAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString()
              },
              {
                html:
                  index === 0
                    ? '<div>The quarterly figures</div>'
                    : '<div>Some text</div>'
              }
            )
          )
        })
        renderComposer(jmapServer)
        const composer = await openComposer()
        const picker = await openPicker(composer)
        await waitFor(() => {
          expect(within(picker).getAllByRole('option')).toHaveLength(16)
        })
        expect(
          within(picker).queryByRole('option', { name: /Old budget/ })
        ).toBe(null)

        // A word of its body, not of the listed ones: found by the server
        await userEvent.type(
          within(picker).getByRole('combobox', { name: 'Search templates' }),
          'quarterly'
        )

        expect(
          await within(picker).findByRole('option', { name: /Old budget/ })
        ).toBeInTheDocument()
        expect(within(picker).getAllByRole('option')).toHaveLength(1)
        expect(
          jmapServer
            .callsOf('Email/query')
            .map(args => (args.filter as { text?: string }).text)
        ).toContain('quarterly')
      })

      it('inserts the subject and the body of the template, with the keyboard, into an empty message', async () => {
        renderComposer(serverWithTemplates())
        const composer = await openComposer()
        const picker = await openPicker(composer)
        const field = await within(picker).findByRole('combobox', {
          name: 'Search templates'
        })
        await userEvent.type(field, 'weekly')

        await userEvent.keyboard('{Enter}')

        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Weekly report'
          )
        })
        expect(control(composer, 'textbox', 'Message body')).toHaveTextContent(
          'Done this week:'
        )
        expect(control(composer, 'textbox', 'Message body')).toHaveFocus()
        // Gone once its exit transition ends
        await waitFor(() => {
          expect(
            screen.queryByRole('dialog', { name: 'Insert a template' })
          ).toBe(null)
        })
        // Then the composer is back in the accessibility tree
        expect(
          within(composer).getByRole('textbox', { name: 'Message body' })
        ).toHaveFocus()
      })

      it('asks to insert or replace when the message is not empty', async () => {
        renderComposer(serverWithTemplates())
        const composer = await openComposer()
        await fill(composer, { subject: 'My own subject' })
        let picker = await openPicker(composer)
        await userEvent.click(
          await within(picker).findByRole('option', { name: /Weekly report/ })
        )

        await userEvent.click(
          await screen.findByRole('button', { name: 'Insert at the cursor' })
        )

        await waitFor(() => {
          expect(
            control(composer, 'textbox', 'Message body')
          ).toHaveTextContent('Done this week:')
        })
        // The subject of a message that has one stays
        expect(control(composer, 'textbox', 'Subject')).toHaveValue(
          'My own subject'
        )

        picker = await openPicker(composer)
        await userEvent.click(
          await within(picker).findByRole('option', { name: /Welcome aboard/ })
        )
        await userEvent.click(
          await screen.findByRole('button', { name: 'Replace the message' })
        )

        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Welcome aboard'
          )
        })
        const body = control(composer, 'textbox', 'Message body')
        expect(body).toHaveTextContent('Glad to have you')
        expect(body).not.toHaveTextContent('Done this week:')
      })

      describe('signature', () => {
        function serverWithSignedTemplates(): FakeJmapServer {
          return makeFakeJmapServer({
            identities: [
              makeIdentity({
                id: 'identity-alice',
                mayDelete: false,
                textSignature: 'The sales team'
              })
            ],
            mailboxes: [
              ...makeDefaultMailboxes(),
              makeMailbox({ id: 'mailbox-templates', name: 'Templates' })
            ],
            emails: [
              makeEmailWithBody(
                {
                  id: 'template-1',
                  mailboxIds: { 'mailbox-templates': true },
                  keywords: { $seen: true },
                  subject: 'Weekly report',
                  preview: 'Done this week'
                },
                {
                  html: '<div>Done this week:</div><div data-html-block="signature" data-html-block-display="inline" class="tmail-signature">-- <br>Old signature</div>'
                }
              ),
              makeEmailWithBody(
                {
                  id: 'template-2',
                  mailboxIds: { 'mailbox-templates': true },
                  keywords: { $seen: true },
                  subject: 'Welcome aboard',
                  preview: 'Glad to have you'
                },
                {
                  html: '<div>Glad to have you</div><div class="tmail-signature">-- <br>Flutter signature</div>'
                }
              )
            ]
          })
        }

        it('keeps the signature of the identity and drops the one of the template, inserted into an empty message', async () => {
          renderComposer(serverWithSignedTemplates())
          const composer = await openComposer()
          const picker = await openPicker(composer)
          await userEvent.click(
            await within(picker).findByRole('option', {
              name: /Weekly report/
            })
          )

          await waitFor(() => {
            expect(
              control(composer, 'textbox', 'Message body')
            ).toHaveTextContent('Done this week:')
          })
          expect(within(composer).getAllByText(/The sales team/)).toHaveLength(
            1
          )
          expect(within(composer).queryByText(/Old signature/)).toBe(null)
        })

        it('keeps one signature, the identity one, when the message replaces the old content, the template signed by tmail-flutter', async () => {
          renderComposer(serverWithSignedTemplates())
          const composer = await openComposer()
          await fill(composer, { subject: 'My own subject' })
          const picker = await openPicker(composer)
          await userEvent.click(
            await within(picker).findByRole('option', {
              name: /Welcome aboard/
            })
          )
          await userEvent.click(
            await screen.findByRole('button', { name: 'Replace the message' })
          )

          await waitFor(() => {
            expect(
              control(composer, 'textbox', 'Message body')
            ).toHaveTextContent('Glad to have you')
          })
          expect(within(composer).getAllByText(/The sales team/)).toHaveLength(
            1
          )
          expect(within(composer).queryByText(/Flutter signature/)).toBe(null)
        })
      })

      /** The file chips of the composer, once there are `count` */
      async function expectAttachedFiles(
        composer: HTMLElement,
        count: number
      ): Promise<void> {
        await waitFor(() => {
          expect(
            within(composer).queryAllByTestId('composer-attachment-item')
          ).toHaveLength(count)
        })
      }

      function serverWithSourceAndTemplate({
        maxSizeAttachmentsPerEmail,
        templateFileSizes = [1024],
        identityBcc
      }: {
        maxSizeAttachmentsPerEmail?: number
        templateFileSizes?: number[]
        identityBcc?: string
      } = {}): FakeJmapServer {
        return makeFakeJmapServer({
          maxSizeAttachmentsPerEmail,
          ...(identityBcc === undefined
            ? {}
            : {
                identities: [
                  makeIdentity({
                    id: 'identity-alice',
                    mayDelete: false,
                    bcc: [{ name: null, email: identityBcc }]
                  })
                ]
              }),
          mailboxes: [
            ...makeDefaultMailboxes(),
            makeMailbox({ id: 'mailbox-templates', name: 'Templates' })
          ],
          emails: [
            makeEmailWithBody(
              {
                id: 'source-1',
                subject: 'Plans',
                from: [{ name: 'Emma', email: 'emma@example.com' }],
                to: [{ name: null, email: 'alice@example.com' }],
                messageId: ['plans@example.com']
              },
              { html: '<p>The original <b>plans</b></p>' }
            ),
            makeEmailWithBody(
              {
                id: 'template-1',
                mailboxIds: { 'mailbox-templates': true },
                keywords: { $seen: true },
                subject: 'Weekly report',
                preview: 'Done this week',
                to: [{ name: null, email: 'boss@example.com' }],
                headers: { Importance: 'high' },
                attachments: templateFileSizes.map((size, index) =>
                  makeBodyPart({
                    partId: `${index + 2}`,
                    blobId: `blob-checklist-${index}`,
                    type: 'application/pdf',
                    name:
                      index === 0 ? 'checklist.pdf' : `checklist-${index}.pdf`,
                    size,
                    disposition: 'attachment'
                  })
                )
              },
              { html: '<div>Done this week:</div>' }
            )
          ]
        })
      }

      it('brings the recipients, subject, body, files and options of the template into an empty new message', async () => {
        renderComposer(serverWithSourceAndTemplate())
        const composer = await openComposer()
        const picker = await openPicker(composer)
        await userEvent.click(
          await within(picker).findByRole('option', { name: /Weekly report/ })
        )

        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Weekly report'
          )
        })
        expect(control(composer, 'textbox', 'Message body')).toHaveTextContent(
          'Done this week:'
        )
        expect(
          await within(composer).findAllByText(/boss@example\.com/)
        ).not.toHaveLength(0)
        await expectAttachedFiles(composer, 1)
        // Its options too
        await userEvent.click(control(composer, 'button', 'More'))
        expect(
          screen.getByRole('menuitemcheckbox', { name: 'Mark as important' })
        ).toHaveAttribute('aria-checked', 'true')
        await userEvent.keyboard('{Escape}')
      })

      it('replaces the recipients too when the template replaces the message', async () => {
        renderComposer(serverWithSourceAndTemplate())
        const composer = await openComposer()
        await fill(composer, {
          to: 'carol@example.com',
          subject: 'My own subject'
        })
        const picker = await openPicker(composer)
        await userEvent.click(
          await within(picker).findByRole('option', { name: /Weekly report/ })
        )
        await userEvent.click(
          await screen.findByRole('button', { name: 'Replace the message' })
        )

        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Weekly report'
          )
        })
        expect(
          await within(composer).findAllByText(/boss@example\.com/)
        ).not.toHaveLength(0)
        expect(within(composer).queryByText(/carol@example\.com/)).toBe(null)
        await expectAttachedFiles(composer, 1)
      })

      it('keeps the recipients of a template when the body takes the focus before they render', async () => {
        renderComposer(serverWithSourceAndTemplate())
        const composer = await openComposer()
        await fill(composer, {
          to: 'carol@example.com',
          subject: 'My own subject'
        })
        const picker = await openPicker(composer)
        const option = await within(picker).findByRole('option', {
          name: /Weekly report/
        })
        await userEvent.click(option)
        const replace = await screen.findByRole('button', {
          name: 'Replace the message'
        })
        // The editor focuses its body a frame later (TipTap); a busy machine
        // gets there before React renders the recipients of the template
        jest
          .spyOn(window, 'requestAnimationFrame')
          .mockImplementation(callback => {
            queueMicrotask(() => {
              callback(performance.now())
            })
            return 0
          })
        await userEvent.click(replace)

        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Weekly report'
          )
        })
        expect(
          await within(composer).findAllByText(/boss@example\.com/)
        ).not.toHaveLength(0)
        expect(within(composer).queryByText(/carol@example\.com/)).toBe(null)
      })

      it('folds the recipients a template brings to an empty message when the body takes the focus before they render', async () => {
        renderComposer(serverWithSourceAndTemplate())
        const composer = await openComposer()
        const picker = await openPicker(composer)
        const option = await within(picker).findByRole('option', {
          name: /Weekly report/
        })
        jest
          .spyOn(window, 'requestAnimationFrame')
          .mockImplementation(callback => {
            queueMicrotask(() => {
              callback(performance.now())
            })
            return 0
          })
        await userEvent.click(option)

        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Weekly report'
          )
        })
        expect(
          await within(composer).findByTestId('composer-recipients-summary')
        ).toHaveTextContent(/boss@example\.com/)
      })

      it('keeps the automatic Bcc of the identity seen when the template replaces the message', async () => {
        renderComposer(
          serverWithSourceAndTemplate({ identityBcc: 'archive@example.com' })
        )
        const composer = await openComposer()
        await fill(composer, { subject: 'My own subject' })
        const picker = await openPicker(composer)
        await userEvent.click(
          await within(picker).findByRole('option', { name: /Weekly report/ })
        )
        await userEvent.click(
          await screen.findByRole('button', { name: 'Replace the message' })
        )

        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Weekly report'
          )
        })
        // Folded while the text has the focus: unfolded, Bcc is there
        await userEvent.click(
          within(composer).getByTestId('composer-recipients-summary')
        )
        expect(
          within(await within(composer).findByTestId('composer-bcc-field'))
            .queryAllByTestId('recipient-chip')
            .map(chip => chip.textContent)
        ).toEqual(['archive@example.com'])
      })

      it('gives a replacing template the automatic Bcc of the identity chosen while it loaded', async () => {
        const server = serverWithSourceAndTemplate({
          identityBcc: 'archive@example.com'
        })
        server.identities.push(
          makeIdentity({
            id: 'identity-team',
            name: 'Team',
            email: 'team@example.com'
          })
        )
        renderComposer(server)
        const composer = await openComposer()
        await fill(composer, { subject: 'My own subject' })
        await showFrom(composer)
        const picker = await openPicker(composer)
        const option = await within(picker).findByRole('option', {
          name: /Weekly report/
        })
        const release = server.holdRequests('Email/get')
        await userEvent.click(option)
        await userEvent.click(
          within(composer).getByTestId('composer-identity-select')
        )
        await userEvent.click(screen.getByRole('option', { name: /^Team/ }))
        release()
        await userEvent.click(
          await screen.findByRole('button', { name: 'Replace the message' })
        )

        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Weekly report'
          )
        })
        expect(within(composer).queryByText('archive@example.com')).toBe(null)
      })

      it('keeps "Save" of a template disabled while a template is being inserted', async () => {
        const server = serverWithSourceAndTemplate()
        renderComposer(server)
        const composer = await openComposer('New template')
        const picker = await openPicker(composer)
        const option = await within(picker).findByRole('option', {
          name: /Weekly report/
        })
        const release = server.holdRequests('Email/get')
        await userEvent.click(option)

        const save = within(composer).getByRole('button', { name: 'Save' })
        await waitFor(() => {
          expect(save).toBeDisabled()
        })
        release()
        await waitFor(() => {
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Weekly report'
          )
        })
        expect(save).toBeEnabled()
      })

      it('inserts nothing of a template whose files go over the size limit, and says so', async () => {
        renderComposer(
          serverWithSourceAndTemplate({
            maxSizeAttachmentsPerEmail: 1000,
            templateFileSizes: [600, 600]
          })
        )
        const composer = await openComposer()
        const picker = await openPicker(composer)
        await userEvent.click(
          await within(picker).findByRole('option', { name: /Weekly report/ })
        )

        expect(
          await screen.findByText('Maximum files size')
        ).toBeInTheDocument()
        expect(
          within(composer).queryAllByTestId('composer-attachment-item')
        ).toHaveLength(0)
        expect(control(composer, 'textbox', 'Subject')).toHaveValue('')
        expect(
          control(composer, 'textbox', 'Message body')
        ).not.toHaveTextContent('Done this week:')
        expect(screen.queryByText('Template inserted')).toBe(null)
      })

      describe('into an answer', () => {
        it('only adds the text and the files of the template, without asking, keeping the subject, recipients and quote', async () => {
          renderComposer(serverWithSourceAndTemplate())
          const composer = await openComposer('Answer reply')
          const body = control(composer, 'textbox', 'Message body')
          await waitFor(() => {
            expect(body).toHaveTextContent('The original plans')
          })
          const picker = await openPicker(composer)
          await userEvent.click(
            await within(picker).findByRole('option', {
              name: /Weekly report/
            })
          )

          await waitFor(() => {
            expect(body).toHaveTextContent('Done this week:')
          })
          expect(
            screen.queryByRole('button', { name: 'Replace the message' })
          ).toBe(null)
          expect(control(composer, 'textbox', 'Subject')).toHaveValue(
            'Re: Plans'
          )
          expect(within(composer).queryByText(/boss@example\.com/)).toBe(null)
          expect(body).toHaveTextContent('The original plans')
          // Above the quote: the cursor of a fresh answer is at the top
          expect(body.textContent.indexOf('Done this week:')).toBeLessThan(
            body.textContent.indexOf('The original plans')
          )
          await expectAttachedFiles(composer, 1)

          // Saving the draft gives the file a new blob: still the same file
          await userEvent.click(control(composer, 'button', 'Save as draft'))
          await waitFor(() => {
            expect(
              within(composer).getByTestId('composer-save-status')
            ).toHaveTextContent('Draft saved')
          })

          // A second one adds its text again, not its file
          await userEvent.click(
            await within(await openPicker(composer)).findByRole('option', {
              name: /Weekly report/
            })
          )
          await waitFor(() => {
            expect(body.textContent.split('Done this week:')).toHaveLength(3)
          })
          await expectAttachedFiles(composer, 1)
          // The options of the answer stay as they are
          await userEvent.click(control(composer, 'button', 'More'))
          expect(
            screen.getByRole('menuitemcheckbox', { name: 'Mark as important' })
          ).toHaveAttribute('aria-checked', 'false')
          await userEvent.keyboard('{Escape}')
        })
      })

      it('opens as a card above More on a desktop', async () => {
        renderComposer(serverWithTemplates())
        const composer = await openComposer()

        const picker = await openPicker(composer)

        expect(picker).toHaveAttribute('data-testid', 'template-picker')
        expect(within(picker).queryByRole('button', { name: 'Close' })).toBe(
          null
        )
      })

      it('says there is no template yet', async () => {
        renderComposer()
        const composer = await openComposer()
        const picker = await openPicker(composer)

        expect(
          await within(picker).findByTestId('template-picker-none')
        ).toBeVisible()
      })

      it('gives the focus back to More when Escape closes the sheet', async () => {
        renderComposer(serverWithTemplates())
        const composer = await openComposer()
        const picker = await openPicker(composer)
        await within(picker).findByRole('combobox', {
          name: 'Search templates'
        })

        await userEvent.keyboard('{Escape}')

        await waitFor(() => {
          expect(control(composer, 'button', 'More')).toHaveFocus()
        })
      })
    })
  })

  describe('answers', () => {
    function serverWithSource(): FakeJmapServer {
      return makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'source-1',
              subject: 'Plans',
              from: [{ name: 'Emma', email: 'emma@example.com' }],
              to: [{ name: null, email: 'alice@example.com' }],
              cc: [{ name: null, email: 'carol@example.com' }],
              messageId: ['plans@example.com'],
              references: ['start@example.com'],
              attachments: [
                makeBodyPart({
                  partId: '2',
                  blobId: 'blob-report',
                  type: 'application/pdf',
                  name: 'report.pdf',
                  size: 2048,
                  disposition: 'attachment'
                })
              ]
            },
            { html: '<p>The original <b>plans</b></p>' }
          )
        ]
      })
    }

    function serverWithAlias(): FakeJmapServer {
      const jmapServer = serverWithSource()
      jmapServer.identities.push(
        makeIdentity({
          id: 'identity-sales',
          name: 'Sales',
          email: 'sales@example.com',
          mayDelete: true,
          textSignature: 'The sales team',
          bcc: [{ name: null, email: 'crm@example.com' }]
        })
      )
      // Sent to the alias (not to the address of the account), Bob in To
      const source = jmapServer.emails[0]
      if (source) {
        source.to = [{ name: null, email: 'bob@example.com' }]
        source.cc = [{ name: null, email: 'SALES@example.com' }]
      }
      return jmapServer
    }

    it.each(['reply', 'replyAll', 'forward'])(
      'answers (%s) from the alias the email was sent to, with its signature',
      async action => {
        renderComposer(serverWithAlias())

        const composer = await openComposer(`Answer ${action}`)

        expect(
          within(composer).getByTestId('composer-identity-select')
        ).toHaveTextContent('Sales')
        expect(
          within(composer).getByRole('textbox', { name: 'Message body' })
        ).toHaveTextContent('The sales team')
      }
    )

    it('sends the answer from the alias, with its Bcc', async () => {
      const jmapServer = serverWithAlias()
      renderComposer(jmapServer)
      const composer = await openComposer('Answer reply')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      expect(sent?.bcc).toEqual([{ name: null, email: 'crm@example.com' }])
      expect(sent?.from?.[0]?.email).toBe('sales@example.com')
    })

    it('answers an email of a team mailbox from its identity', async () => {
      const jmapServer = serverWithSource()
      const namespace = 'TeamMailbox[team@example.com]'
      jmapServer.mailboxes.push(
        makeMailbox({ id: 'team', name: 'team', namespace }),
        makeMailbox({
          id: 'team-inbox',
          name: 'INBOX',
          parentId: 'team',
          namespace
        })
      )
      jmapServer.identities.push(
        makeIdentity({
          id: 'identity-team',
          name: 'Team',
          email: 'team@example.com',
          mayDelete: true
        })
      )
      const source = jmapServer.emails[0]
      if (source) source.mailboxIds = { 'team-inbox': true }
      renderComposer(jmapServer)

      const composer = await openComposer('Answer reply')

      expect(
        within(composer).getByTestId('composer-identity-select')
      ).toHaveTextContent('Team')
    })

    it('replies to the sender with the quote, and marks the email answered once sent', async () => {
      const jmapServer = serverWithSource()
      renderComposer(jmapServer)
      const composer = await openComposer('Answer reply')

      expect(
        within(composer).getByRole('textbox', { name: 'Subject' })
      ).toHaveValue('Re: Plans')
      // The recipients are folded: the text has the focus
      await waitFor(() => {
        expect(
          within(composer).getByRole('textbox', { name: 'Message body' })
        ).toHaveFocus()
      })
      // The quote is text of the message, edited as the rest
      const body = within(composer).getByRole('textbox', {
        name: 'Message body'
      })
      expect(within(body).getByText('plans').closest('blockquote')).not.toBe(
        null
      )
      expect(
        within(composer).queryAllByTestId('composer-attachment-item')
      ).toEqual([])

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      expect(sent?.to).toEqual([{ name: 'Emma', email: 'emma@example.com' }])
      expect(sent?.subject).toBe('Re: Plans')
      expect(sent?.inReplyTo).toEqual(['plans@example.com'])
      expect(sent?.references).toEqual([
        'start@example.com',
        'plans@example.com'
      ])
      const html = Object.values(sent?.bodyValues ?? {})
        .map(value => value.value)
        .join('')
      expect(html).toContain('On ')
      expect(html).toContain('The original <strong>plans</strong>')
      await waitFor(() => {
        expect(
          jmapServer.emails.find(email => email.id === 'source-1')?.keywords
        ).toEqual({ $answered: true })
      })
    })

    it('quotes a plain-text email with its line breaks inline, for other mail clients', async () => {
      const jmapServer = makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'source-1',
              subject: 'Plans',
              from: [{ name: 'Emma', email: 'emma@example.com' }]
            },
            { text: 'First line\n  Second  line' }
          )
        ]
      })
      renderComposer(jmapServer)
      const composer = await openComposer('Answer reply')

      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      const html = Object.values(sent?.bodyValues ?? {})
        .map(value => value.value)
        .join('')
      // Not the reader's stylesheet: other mail clients never get it
      expect(html).toMatch(
        /<blockquote[^>]*><div>First line<br>&nbsp;&nbsp;Second &nbsp;line<\/div>/
      )
      // The text/plain alternative keeps them too
      expect(html).toContain('>   Second  line')
    })

    it('brings back the answer already open instead of a second one', async () => {
      renderComposer(serverWithSource())
      const composer = await openComposer('Answer reply')
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Minimize' })
      )

      await userEvent.click(
        screen.getByRole('button', { name: 'Answer reply' })
      )

      await waitFor(() => {
        expect(
          within(composer).getByRole('textbox', { name: 'Message body' })
        ).toHaveFocus()
      })
      expect(screen.getAllByTestId('composer')).toHaveLength(1)
      // Another answer to the same email is another message
      await userEvent.click(
        screen.getByRole('button', { name: 'Answer forward' })
      )
      await waitFor(() => {
        expect(screen.getAllByTestId('composer')).toHaveLength(2)
      })
    })

    it('marks the email a reply reopened from Drafts answers, once sent', async () => {
      const jmapServer = serverWithSource()
      renderComposer(jmapServer)
      const composer = await openComposer('Answer reply')
      // As tmail-flutter: a button beside "Delete", not in "More"
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Save as draft' })
      )
      await waitFor(() => {
        expect(draftsOf(jmapServer)).toHaveLength(1)
      })
      const [draft] = draftsOf(jmapServer)
      expect(draft?.headers?.['X-Twake-Answering']).toBe('$answered source-1')
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Close' })
      )
      await waitFor(() => {
        expect(screen.queryByTestId('composer')).toBe(null)
      })
      // Reopened from Drafts, by another composer
      jmapServer.emails = jmapServer.emails.map(email =>
        email.id === draft?.id ? { ...email, id: 'draft-1' } : email
      )

      const reopened = await openComposer('Open draft')
      await userEvent.click(
        within(reopened).getByRole('button', { name: 'Send' })
      )

      await waitFor(() => {
        expect(
          jmapServer.emails.find(email => email.id === 'source-1')?.keywords
        ).toEqual({ $answered: true })
      })
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      expect(sent?.inReplyTo).toEqual(['plans@example.com'])
      expect(sent?.headers?.['X-Twake-Answering']).toBeUndefined()
      expect(sent?.headers?.['X-JMAP-Identity']).toBeUndefined()
    })

    describe('back after a reload', () => {
      async function restoreReply(
        opensOn: ComposerSnapshot['opensOn']
      ): Promise<void> {
        const snapshot: ComposerSnapshot = {
          identityId: 'identity-alice',
          recipients: {
            to: [{ name: 'Emma', email: 'emma@example.com' }],
            cc: [],
            bcc: [],
            replyTo: []
          },
          shown: [],
          subject: 'Re: Plans',
          html: '<p>Started answer</p>',
          images: [],
          attachments: [],
          // Its autosave ran
          draftId: 'draft-1',
          savedFingerprint: null,
          answering: { emailId: 'source-1', keyword: '$answered' },
          ...(opensOn === undefined ? {} : { opensOn })
        }
        await keepComposer('Re: Plans', snapshot)
      }

      it('opens a saved answer on its text, the recipients folded, as it was left', async () => {
        await restoreReply('text')
        renderComposer(serverWithSource())

        const composer = await screen.findByRole('dialog', {
          name: 'Re: Plans'
        })
        await waitFor(() => {
          expect(
            within(composer).getByRole('textbox', { name: 'Message body' })
          ).toHaveFocus()
        })
        expect(
          within(composer).getByTestId('composer-recipients-summary')
        ).toBeVisible()
        expect(within(composer).queryByRole('combobox', { name: 'To' })).toBe(
          null
        )
      })

      it('opens in To when it was left there', async () => {
        await restoreReply('recipients')
        renderComposer(serverWithSource())

        const composer = await screen.findByRole('dialog', {
          name: 'Re: Plans'
        })
        await waitFor(() => {
          expect(
            within(composer).getByRole('combobox', { name: 'To' })
          ).toHaveFocus()
        })
      })

      it('keeps where an answer opens in what the browser keeps', async () => {
        renderComposer(serverWithSource())
        const composer = await openComposer('Answer reply')
        await userEvent.type(
          within(composer).getByRole('textbox', { name: 'Subject' }),
          '!'
        )

        // The page goes: written at once
        window.dispatchEvent(new Event('pagehide'))

        await waitFor(async () => {
          expect((await kept())[0]?.snapshot?.opensOn).toBe('text')
        })
      })
    })

    it('opens a new message given its recipients folded, on the subject; unfolded, To lists them all from the first', async () => {
      renderComposer()
      const composer = await openComposer('Open mailto')

      await waitFor(() => {
        expect(
          within(composer).getByRole('textbox', { name: 'Subject' })
        ).toHaveFocus()
      })
      expect(
        within(composer).getByTestId('composer-recipients-summary')
      ).toBeVisible()
      expect(within(composer).queryByRole('combobox', { name: 'To' })).toBe(
        null
      )

      await userEvent.click(
        within(composer).getByTestId('composer-recipients-summary')
      )
      const to = within(composer).getByRole('combobox', { name: 'To' })
      expect(to).toHaveFocus()
      const chips = within(composer).getAllByTestId('recipient-chip')
      expect(chips).toHaveLength(MAILTO_RECIPIENTS.length)
      expect(chips[0]).toHaveTextContent('guest1@example.com')
    })

    it('replies to all but the user, Cc kept', async () => {
      renderComposer(serverWithSource())
      const composer = await openComposer('Answer replyAll')
      // The editor takes the focus on the next frame, and folds the recipients
      await waitFor(() => {
        expect(document.activeElement?.getAttribute('role')).toBe('textbox')
      })

      await userEvent.click(
        within(composer).getByTestId('composer-recipients-summary')
      )
      expect(
        within(composer)
          .getAllByTestId('recipient-chip')
          .map(chip => chip.textContent)
      ).toEqual(['Emma', 'carol@example.com'])
    })

    it('forwards the files of the email, which can be removed', async () => {
      const jmapServer = serverWithSource()
      renderComposer(jmapServer)
      const composer = await openComposer('Answer forward')

      expect(
        within(composer).getByRole('textbox', { name: 'Subject' })
      ).toHaveValue('Fwd: Plans')
      expect(
        within(composer).getByRole('combobox', { name: 'To' })
      ).toHaveFocus()
      expect(
        within(composer).getByTestId('composer-attachment-item')
      ).toHaveTextContent('report.pdf')

      await fill(composer, { to: 'dan@example.com' })
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Send' })
      )
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
      const sent = jmapServer.emails.find(
        email => email.id === jmapServer.submitted[0]
      )
      expect(sent?.inReplyTo).toBe(null)
      expect(sent?.attachments?.map(part => part.name)).toEqual(['report.pdf'])
      await waitFor(() => {
        expect(
          jmapServer.emails.find(email => email.id === 'source-1')?.keywords
        ).toEqual({ $forwarded: true })
      })
    })
  })

  describe('the remote images of the quote', () => {
    const TRACKED =
      '<p>News <img src="https://tracker.example/p.png" alt="pixel"></p>'

    /** The source of the answer, its reader blocking remote content unless `isShown` */
    function serverWithSource(email: string, isShown = false): FakeJmapServer {
      const server = makeFakeJmapServer({
        capabilities: FAKE_LINAGORA_CAPABILITIES,
        emails: [
          makeEmailWithBody(
            {
              id: 'source-1',
              subject: 'News',
              from: [{ name: 'Sender', email }]
            },
            { html: TRACKED }
          )
        ]
      })
      if (!isShown) {
        installFakeSettings(server, { [REMOTE_IMAGES_SETTING_KEY]: 'false' })
      }
      return server
    }

    const quotedImage = (composer: HTMLElement): Element | null =>
      composer.querySelector('img[alt="pixel"]')

    afterEach(() => {
      window.localStorage.clear()
    })

    it('shows them when the user does not block remote content, as the reader', async () => {
      renderComposer(serverWithSource('news@newsletter.example.org', true))
      const composer = await openComposer('Answer forward')

      expect(quotedImage(composer)).toHaveAttribute(
        'src',
        'https://tracker.example/p.png'
      )
      expect(within(composer).queryByTestId('remote-content-banner')).toBe(null)
    })

    it('waits for the user for an outside sender, as the reader', async () => {
      renderComposer(serverWithSource('news@newsletter.example.org'))
      const composer = await openComposer('Answer forward')

      expect(quotedImage(composer)?.getAttribute('src') ?? '').toBe('')
      expect(
        within(composer).getByTestId('remote-content-banner')
      ).toHaveTextContent('hidden')
    })

    it('shows them for a sender of the domain of the user, as the reader', async () => {
      renderComposer(serverWithSource('bob@example.com'))
      const composer = await openComposer('Answer forward')

      expect(quotedImage(composer)).toHaveAttribute(
        'src',
        'https://tracker.example/p.png'
      )
      expect(within(composer).queryByTestId('remote-content-banner')).toBe(null)
    })

    it('shows them for a trusted sender', async () => {
      window.localStorage.setItem(
        trustedSendersStorageKey(FAKE_ACCOUNT_ID),
        JSON.stringify(['news@newsletter.example.org'])
      )
      renderComposer(serverWithSource('news@newsletter.example.org'))
      const composer = await openComposer('Answer reply')

      expect(quotedImage(composer)).toHaveAttribute(
        'src',
        'https://tracker.example/p.png'
      )
      expect(within(composer).queryByTestId('remote-content-banner')).toBe(null)
    })

    it('shows them once the user showed them in the reader', async () => {
      const { queryClient } = renderComposer(
        serverWithSource('news@newsletter.example.org')
      )
      queryClient.setQueryData(
        ['remoteContentConsent', FAKE_ACCOUNT_ID, 'source-1'],
        true
      )
      const composer = await openComposer('Answer replyAll')

      expect(quotedImage(composer)).toHaveAttribute(
        'src',
        'https://tracker.example/p.png'
      )
    })

    it('shows them when the user wants remote images always', async () => {
      const jmapServer = serverWithSource('news@newsletter.example.org')
      installFakeSettings(jmapServer, { [REMOTE_IMAGES_SETTING_KEY]: 'true' })
      renderComposer(jmapServer)
      const composer = await openComposer('Answer forward')

      expect(quotedImage(composer)).toHaveAttribute(
        'src',
        'https://tracker.example/p.png'
      )
      expect(within(composer).queryByTestId('remote-content-banner')).toBe(null)
    })
  })

  describe('signature', () => {
    it('folds and unfolds from the button of its --- line, which keeps the focus', async () => {
      renderComposer(
        makeFakeJmapServer({
          identities: [
            makeIdentity({
              id: 'identity-alice',
              mayDelete: false,
              textSignature: 'The sales team'
            })
          ]
        })
      )
      const composer = await openComposer()

      const toggle = await within(composer).findByRole('button', {
        name: 'Hide signature'
      })
      expect(toggle).toHaveAttribute('aria-expanded', 'true')
      const separator = within(composer).getByText('---')
      const text = within(composer).getByText(/The sales team/)
      expect(text).toBeVisible()

      await userEvent.click(toggle)
      expect(toggle).toHaveAccessibleName('Show signature')
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      expect(text).not.toBeVisible()
      expect(separator).toBeVisible()

      expect(toggle).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      expect(text).toBeVisible()
      expect(toggle).toHaveFocus()
    })
  })
})
