import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  draftsOf,
  fill,
  openComposer,
  renderComposer
} from '@common/testing/composerHarness'
import {
  FAKE_ACCOUNT_ID,
  makeDefaultMailboxes,
  makeFakeJmapServer,
  makeIdentity,
  makeTeamMailboxes,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import {
  installFakeUploads,
  type FakeUploads
} from '@common/testing/fakeUploads'

import { parseSnapshot, type ComposerSnapshot } from './composerContent'
import {
  clearComposerStorage,
  listComposers,
  putComposer,
  resumeComposerStorage
} from './composerStorage'

// The tests of ComposerForm.spec.tsx that need other delays: the browser mode
// of Vitest reads the values of a module mock once, so each file sets its own.
// The sending dialog says at once that the server is slow, and the automatic
// save waits long enough for a test to type and act before it, even on a
// loaded CI runner
vi.mock('./sendPolicy', () => ({ SEND_SLOW_MS: 0 }))
vi.mock('./draftPolicy', () => ({
  LOCAL_SAVE_DELAY_MS: 80,
  DRAFT_IDLE_MS: 3000
}))

// The composer renders the whole editor and talks to the fake JMAP server
// through the real client: on a loaded CI runner its tests come near 5 s
vi.setConfig({ testTimeout: 15_000 })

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

describe('ComposerForm, with a slow server and a long idle delay', () => {
  let uploads: FakeUploads | null = null

  afterEach(() => {
    uploads?.restore()
    uploads = null
    void clearComposerStorage()
    window.sessionStorage.clear()
  })

  it('lets the user close the dialog of a sending that does not answer, never sending it again', async () => {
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
        expect(screen.queryByRole('dialog', { name: 'Sending message' })).toBe(
          null
        )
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
      release()
    }
    await waitFor(() => {
      expect(screen.getByTestId('toast')).toHaveTextContent(
        'Message has been sent successfully'
      )
    })
    expect(jmapServer.submitted).toHaveLength(1)
  })

  it('saves the draft in the Drafts of the team mailbox', async () => {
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
      { timeout: 8000 }
    )
    expect(
      jmapServer.emails.map(email => [email.subject, email.mailboxIds])
    ).toEqual([['Team draft', { 'team-drafts': true }]])
  })

  it('says "Draft saved" once when the user saves, in the toast and not in the window', async () => {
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
    expect(await screen.findByTestId('toast')).toHaveTextContent('Draft saved')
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

  it('comes back after a reload, until closed', async () => {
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

  it('saves again with the file of the version just saved, when asked while saving', async () => {
    const jmapServer = makeFakeJmapServer()
    uploads = installFakeUploads(jmapServer)
    renderComposer(jmapServer)
    const composer = await openComposer()
    await userEvent.upload(
      within(composer).getByTestId('composer-file-input'),
      new File(['report'], 'report.pdf', { type: 'application/pdf' })
    )
    await waitFor(() => {
      expect(
        within(composer).getByTestId('composer-attachment-item')
      ).toHaveAttribute('data-status', 'done')
    })
    const subject = within(composer).getByTestId('composer-subject-input')
    const saveButton = within(composer).getByRole('button', {
      name: 'Save as draft'
    })
    /** The blobs of the files of each version sent, by its subject */
    const sentBlobs = (): unknown[] =>
      jmapServer.requests
        .flatMap(request => request.methodCalls)
        .flatMap(([name, args]) => {
          const { create } = args as {
            create?: {
              draft?: { subject: string; attachments: { blobId: string }[] }
            }
          }
          return name === 'Email/set' && create?.draft
            ? [
                [
                  create.draft.subject,
                  create.draft.attachments.map(file => file.blobId)
                ]
              ]
            : []
        })

    const release = jmapServer.holdRequests('Email/set')
    await userEvent.type(subject, 'First')
    await userEvent.click(saveButton)
    await waitFor(() => {
      expect(sentBlobs()).toHaveLength(1)
    })
    await userEvent.type(subject, ' again')
    await userEvent.click(saveButton)
    release()

    await waitFor(() => {
      expect(draftsOf(jmapServer).map(draft => draft.subject)).toEqual([
        'First again'
      ])
    })
    // The upload, then the part of the first version: the blobs of a
    // version go with it
    expect(sentBlobs()).toEqual([
      ['First', [expect.not.stringContaining('email-created')]],
      ['First again', ['email-created-1_3']]
    ])
  })
})
