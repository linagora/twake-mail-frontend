import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  makeDefaultMailboxes,
  makeEmailWithBody,
  makeFakeJmapServer,
  makeMailbox,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { installFakeLabels } from '@common/testing/fakeLinagora'
import {
  draftsOf,
  fill,
  openComposer,
  renderComposer
} from '@common/testing/composerHarness'

import { clearComposerStorage } from './composerStorage'

// The saves are tested with the real delay in draftPolicy.spec.tsx
jest.mock('./draftPolicy', () => ({
  LOCAL_SAVE_DELAY_MS: 80,
  DRAFT_IDLE_MS: 150
}))

jest.setTimeout(15_000)

const LABELS_CAPABILITY = { 'com:linagora:params:jmap:labels': { version: 2 } }

const DR_LABEL = {
  id: 'label-dr',
  displayName: 'Restricted distribution',
  keyword: 'dr',
  color: '#E53935',
  readOnly: true
}

/** A server whose account has the feature (or not), with an email to answer */
function makeServer({
  hasLabel = true,
  isSourceRestricted = false
}: { hasLabel?: boolean; isSourceRestricted?: boolean } = {}): FakeJmapServer {
  const server = makeFakeJmapServer({
    capabilities: LABELS_CAPABILITY,
    emails: [
      makeEmailWithBody(
        {
          id: 'source-1',
          subject: 'Plans',
          keywords: isSourceRestricted ? { $seen: true, dr: true } : {},
          from: [{ name: 'Emma', email: 'emma@example.com' }],
          to: [
            { name: null, email: 'alice@example.com' },
            { name: null, email: 'bob@example.com' }
          ],
          cc: [{ name: null, email: 'carol@example.com' }],
          messageId: ['plans@example.com']
        },
        { html: '<p>The plans</p>' }
      )
    ]
  })
  installFakeLabels(server, hasLabel ? [DR_LABEL] : [])
  return server
}

async function openMore(composer: HTMLElement): Promise<void> {
  await userEvent.click(within(composer).getByRole('button', { name: 'More' }))
}

async function send(
  server: FakeJmapServer,
  composer: HTMLElement
): Promise<FakeJmapServer['emails'][number] | undefined> {
  await userEvent.click(within(composer).getByRole('button', { name: 'Send' }))
  await waitFor(() => {
    expect(server.submitted).toHaveLength(1)
  })
  return server.emails.find(email => email.id === server.submitted[0])
}

describe('ComposerForm, restricted distribution', () => {
  afterEach(() => {
    void clearComposerStorage()
    window.sessionStorage.clear()
  })

  it('is not offered without the label of the feature', async () => {
    renderComposer(makeServer({ hasLabel: false }))
    const composer = await openComposer()
    await openMore(composer)

    expect(
      await screen.findByRole('menuitemcheckbox', {
        name: 'Mark as important'
      })
    ).toBeInTheDocument()
    expect(screen.queryByTestId('composer-restricted-distribution-item')).toBe(
      null
    )
    expect(
      within(composer).queryByTestId('composer-restricted-distribution-chip')
    ).toBe(null)
  })

  it('sends a message in restricted distribution, its draft too', async () => {
    const server = makeServer()
    renderComposer(server)
    const composer = await openComposer()
    await fill(composer, { to: 'bob@example.com', subject: 'Secret' })

    await openMore(composer)
    const item = await screen.findByTestId(
      'composer-restricted-distribution-item'
    )
    expect(item).toHaveAttribute('role', 'menuitemcheckbox')
    expect(item).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(item)
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Restricted distribution is enabled'
    )
    expect(
      within(composer).getByTestId('composer-restricted-distribution-chip')
    ).toHaveTextContent('Restricted distribution')

    await userEvent.click(
      within(composer).getByRole('button', { name: 'Save as draft' })
    )
    await waitFor(() => {
      expect(draftsOf(server)).toHaveLength(1)
    })
    const [draft] = draftsOf(server)
    expect(draft?.keywords).toMatchObject({ $draft: true, dr: true })
    expect(draft?.headers?.['X-Twake-Restricted-Distribution']).toBe('true')

    const sent = await send(server, composer)
    expect(sent?.keywords).toMatchObject({ dr: true })
    expect(sent?.headers?.['X-Twake-Restricted-Distribution']).toBe('true')
  })

  it('sends a message without the option untouched', async () => {
    const server = makeServer()
    renderComposer(server)
    const composer = await openComposer()
    await fill(composer, { to: 'bob@example.com', subject: 'Open' })

    const sent = await send(server, composer)

    expect(sent?.keywords).not.toHaveProperty('dr')
    expect(sent?.headers?.['X-Twake-Restricted-Distribution']).toBeUndefined()
  })

  describe('answering a restricted email', () => {
    it('keeps the option on and locked', async () => {
      renderComposer(makeServer({ isSourceRestricted: true }))
      const composer = await openComposer('Answer replyAll')

      expect(
        await within(composer).findByTestId(
          'composer-restricted-distribution-chip'
        )
      ).toHaveTextContent(
        'Restricted distribution, required by the original message'
      )
      await openMore(composer)
      const item = await screen.findByTestId(
        'composer-restricted-distribution-item'
      )
      expect(item).toHaveAttribute('aria-checked', 'true')
      expect(item).toHaveAttribute('aria-disabled', 'true')
      expect(item).toHaveTextContent('Required by the original message')
      // Its quote goes nowhere else
      expect(screen.queryByTestId('composer-save-template-item')).toBe(null)
      expect(screen.queryByTestId('composer-print-item')).toBe(null)
      expect(screen.queryByTestId('composer-show-reply-to-item')).toBe(null)
    })

    it('lets the recipients be removed, none added', async () => {
      const server = makeServer({ isSourceRestricted: true })
      renderComposer(server)
      const composer = await openComposer('Answer replyAll')
      await userEvent.click(
        within(composer).getByTestId('composer-recipients-summary')
      )

      const to = await within(composer).findByTestId('composer-to-field')
      expect(within(composer).queryByRole('combobox')).toBe(null)
      expect(within(composer).queryByTestId('composer-show-cc-button')).toBe(
        null
      )
      expect(within(composer).queryByTestId('composer-show-bcc-button')).toBe(
        null
      )
      expect(
        within(composer).queryByTestId('composer-show-reply-to-button')
      ).toBe(null)
      const chips = within(to).getAllByTestId('recipient-chip')
      expect(chips.map(chip => chip.textContent)).toEqual([
        'Emma',
        'bob@example.com'
      ])
      // The first chip is in the tab order, Delete removes it
      expect(chips[0]).toHaveAttribute('tabindex', '0')
      act(() => {
        chips[0]?.focus()
      })
      await userEvent.keyboard('{Delete}')
      await waitFor(() => {
        expect(within(to).getAllByTestId('recipient-chip')).toHaveLength(1)
      })

      const sent = await send(server, composer)
      expect(sent?.to).toEqual([{ name: null, email: 'bob@example.com' }])
      expect(sent?.cc).toEqual([{ name: null, email: 'carol@example.com' }])
      expect(sent?.keywords).toMatchObject({ dr: true })
      expect(sent?.headers?.['X-Twake-Restricted-Distribution']).toBe('true')
    })

    it('adds neither the Bcc nor the Reply-To of the identity', async () => {
      const server = makeServer({ isSourceRestricted: true })
      const [identity] = server.identities
      if (identity) {
        identity.bcc = [{ name: null, email: 'archive@example.com' }]
        identity.replyTo = [{ name: null, email: 'team@example.com' }]
      }
      renderComposer(server)
      const composer = await openComposer('Answer reply')

      const sent = await send(server, composer)

      expect(sent?.bcc ?? []).toEqual([])
      expect(sent?.replyTo ?? null).toBe(null)
    })

    it('keeps the lock in a draft reopened later', async () => {
      const server = makeServer({ isSourceRestricted: true })
      renderComposer(server)
      const composer = await openComposer('Answer reply')
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Save as draft' })
      )
      await waitFor(() => {
        expect(draftsOf(server)).toHaveLength(1)
      })
      await userEvent.click(
        within(composer).getByRole('button', { name: 'Close' })
      )
      await waitFor(() => {
        expect(screen.queryByTestId('composer')).toBe(null)
      })
      const [draft] = draftsOf(server)
      server.emails = server.emails.map(email =>
        email.id === draft?.id ? { ...email, id: 'draft-1' } : email
      )

      const reopened = await openComposer('Open draft')

      expect(
        await within(reopened).findByTestId(
          'composer-restricted-distribution-chip'
        )
      ).toHaveTextContent('required by the original message')
      // A draft opens on its recipients
      await within(reopened).findByTestId('composer-to-field')
      expect(within(reopened).queryByRole('combobox')).toBe(null)
    })
    describe('a draft of another client, answering with In-Reply-To only', () => {
      /** The draft, a template with recipients, an identity with a Bcc */
      function makeDraftServer(): FakeJmapServer {
        const server = makeFakeJmapServer({
          capabilities: LABELS_CAPABILITY,
          mailboxes: [
            ...makeDefaultMailboxes(),
            makeMailbox({ id: 'mailbox-templates', name: 'Templates' })
          ],
          emails: [
            makeEmailWithBody(
              {
                id: 'draft-1',
                mailboxIds: { 'mailbox-drafts': true },
                keywords: { $seen: true, $draft: true, dr: true },
                subject: 'Re: Plans',
                to: [{ name: null, email: 'alice@example.com' }],
                cc: [{ name: null, email: 'carol@example.com' }],
                bcc: [{ name: null, email: 'dave@example.com' }],
                replyTo: [{ name: null, email: 'team@example.com' }],
                inReplyTo: ['plans@example.com']
              },
              { html: '<p>The quoted plans</p>' }
            ),
            makeEmailWithBody(
              {
                id: 'template-1',
                mailboxIds: { 'mailbox-templates': true },
                keywords: { $seen: true },
                subject: 'Weekly report',
                preview: 'Done this week',
                to: [{ name: null, email: 'boss@example.com' }],
                bcc: [{ name: null, email: 'spy@example.com' }],
                replyTo: [{ name: null, email: 'elsewhere@example.com' }]
              },
              { html: '<div>Done this week:</div>' }
            )
          ]
        })
        const [identity] = server.identities
        if (identity) {
          identity.bcc = [{ name: null, email: 'archive@example.com' }]
        }
        installFakeLabels(server, [DR_LABEL])
        return server
      }

      it('only gets the text of an inserted template, its recipients unchanged', async () => {
        const server = makeDraftServer()
        renderComposer(server)
        const composer = await openComposer('Open draft')
        await within(composer).findByTestId('composer-to-field')
        const body = within(composer).getByRole('textbox', {
          name: 'Message body'
        })
        await waitFor(() => {
          expect(body).toHaveTextContent('The quoted plans')
        })

        await openMore(composer)
        await userEvent.click(
          screen.getByRole('menuitem', { name: 'Insert template' })
        )
        const picker = await screen.findByRole('dialog', {
          name: 'Insert a template'
        })
        await userEvent.click(
          await within(picker).findByRole('option', { name: /Weekly report/ })
        )

        await waitFor(() => {
          expect(body).toHaveTextContent('Done this week:')
        })
        expect(
          screen.queryByRole('button', { name: 'Replace the message' })
        ).toBe(null)
        expect(
          within(composer).getByRole('textbox', { name: 'Subject' })
        ).toHaveValue('Re: Plans')
        const sent = await send(server, composer)
        expect(sent?.to).toEqual([{ name: null, email: 'alice@example.com' }])
        expect(sent?.cc).toEqual([{ name: null, email: 'carol@example.com' }])
        expect(sent?.bcc).toEqual([{ name: null, email: 'dave@example.com' }])
        expect(sent?.replyTo).toEqual([
          { name: null, email: 'team@example.com' }
        ])
        expect(sent?.keywords).toMatchObject({ dr: true })
      })
    })
  })

  it('leaves a reply turned restricted by hand free once reopened', async () => {
    const server = makeServer()
    renderComposer(server)
    const composer = await openComposer('Answer reply')
    await openMore(composer)
    await userEvent.click(
      await screen.findByTestId('composer-restricted-distribution-item')
    )
    await userEvent.click(
      within(composer).getByRole('button', { name: 'Save as draft' })
    )
    await waitFor(() => {
      expect(draftsOf(server)[0]?.keywords).toMatchObject({ dr: true })
    })
    await userEvent.click(
      within(composer).getByRole('button', { name: 'Close' })
    )
    await waitFor(() => {
      expect(screen.queryByTestId('composer')).toBe(null)
    })
    const [draft] = draftsOf(server)
    server.emails = server.emails.map(email =>
      email.id === draft?.id ? { ...email, id: 'draft-1' } : email
    )

    const reopened = await openComposer('Open draft')

    expect(
      await within(reopened).findByTestId(
        'composer-restricted-distribution-chip'
      )
    ).toHaveTextContent(/^Restricted distribution$/)
    await openMore(reopened)
    const item = await screen.findByTestId(
      'composer-restricted-distribution-item'
    )
    expect(item).toHaveAttribute('aria-checked', 'true')
    expect(item).not.toHaveAttribute('aria-disabled')
  })
})
