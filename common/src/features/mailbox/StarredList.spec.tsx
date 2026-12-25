import { VirtuosoMockContext } from '@linagora/twake-mui'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  makeEmail,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { StarredList } from './StarredList'

function renderStarred(server: FakeJmapServer): void {
  renderWithProviders(
    <VirtuosoMockContext.Provider
      value={{ viewportHeight: 10_000, itemHeight: 56 }}
    >
      <StarredList />
    </VirtuosoMockContext.Provider>,
    {
      route: '/starred',
      path: '/starred/*',
      withJmapSession: true,
      jmapServer: server
    }
  )
}

const THREAD_PREFERENCE = 'twake-mail.preferences.thread'

describe('StarredList', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it('names the view in a level-1 heading', async () => {
    renderStarred(makeFakeJmapServer({ emails: [] }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Starred' })
    ).toBeInTheDocument()
  })

  it('lists the starred emails of every folder but the Trash, one per row without conversations', async () => {
    window.localStorage.setItem(THREAD_PREFERENCE, 'false')
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'a',
          subject: 'Starred in Inbox',
          keywords: { $flagged: true }
        }),
        makeEmail({
          id: 'b',
          subject: 'Starred in Trash',
          mailboxIds: { 'mailbox-trash': true },
          keywords: { $flagged: true }
        }),
        makeEmail({ id: 'c', subject: 'Not starred' })
      ]
    })
    renderStarred(server)

    expect(await screen.findByText('Starred in Inbox')).toBeVisible()
    // Out of the Trash and the Spam whatever the preference
    expect(screen.queryByText('Starred in Trash')).toBe(null)
    expect(screen.queryByText('Not starred')).toBe(null)
    expect(screen.getByRole('table', { name: 'Starred' })).toBeVisible()
    expect(document.title).toBe('Starred - Twake Mail')
  })

  it('lists one row per conversation with a starred email, out of the Trash and the Spam', async () => {
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'first',
          threadId: 'plan',
          subject: 'Plan',
          keywords: { $flagged: true },
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'reply',
          threadId: 'plan',
          subject: 'Re: Plan',
          receivedAt: '2026-10-02T08:00:00Z'
        }),
        makeEmail({
          id: 'trashed',
          subject: 'Starred in Trash',
          mailboxIds: { 'mailbox-trash': true },
          keywords: { $flagged: true }
        }),
        makeEmail({
          id: 'spam',
          subject: 'Starred in Spam',
          mailboxIds: { 'mailbox-spam': true },
          keywords: { $flagged: true }
        })
      ]
    })
    renderStarred(server)

    const row = await screen.findByTestId('email-list-item')
    // The most recent starred email stands for the conversation
    expect(row).toHaveAttribute('data-email-id', 'first')
    expect(screen.getAllByTestId('email-list-item')).toHaveLength(1)
    expect(within(row).getByRole('link')).toHaveAccessibleName(/2 messages/)
    expect(screen.queryByText('Starred in Trash')).toBe(null)
    expect(screen.queryByText('Starred in Spam')).toBe(null)
    const query = server.requests
      .flatMap(request => request.methodCalls)
      .find(([name]) => name === 'Email/query')
    expect(query?.[1].collapseThreads).toBe(true)
  })

  it('takes the star off every email of a conversation, which leaves the view', async () => {
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'first',
          threadId: 'plan',
          subject: 'Plan',
          keywords: { $flagged: true },
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'reply',
          threadId: 'plan',
          subject: 'Re: Plan',
          keywords: { $flagged: true },
          receivedAt: '2026-10-02T08:00:00Z'
        })
      ]
    })
    renderStarred(server)
    const row = await screen.findByTestId('email-list-item')
    expect(row).toHaveAttribute('data-email-id', 'reply')

    await userEvent.click(within(row).getByTestId('email-list-item-star'))

    await waitFor(() => {
      expect(screen.queryByTestId('email-list-item')).toBe(null)
    })
    expect(server.emails.map(email => email.keywords)).toEqual([{}, {}])
  })

  it('drops an email once it is unstarred from the list', async () => {
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'a',
          subject: 'Unstar me',
          keywords: { $flagged: true }
        })
      ]
    })
    renderStarred(server)
    expect(await screen.findByText('Unstar me')).toBeVisible()

    await userEvent.click(screen.getByTestId('email-list-item-star'))

    await waitFor(() => {
      expect(screen.queryByText('Unstar me')).toBe(null)
    })
    expect(server.emails[0]?.keywords).toEqual({})
  })

  it('shows the empty view without starred emails', async () => {
    renderStarred(makeFakeJmapServer({ emails: [makeEmail({ id: 'c' })] }))

    const empty = await screen.findByTestId('empty-thread-view')
    expect(empty).toBeVisible()
    expect(empty).toHaveTextContent('You don’t have any starred emails.')
    expect(empty).toHaveTextContent('Start to add starred emails')
  })

  it('links each row to the email, under /starred', async () => {
    renderStarred(
      makeFakeJmapServer({
        emails: [
          makeEmail({
            id: 'a',
            subject: 'Open me',
            keywords: { $flagged: true }
          })
        ]
      })
    )

    await userEvent.click(await screen.findByText('Open me'))

    expect(screen.getByRole('link', { name: /Open me/ })).toHaveAttribute(
      'href',
      '/starred/email/a'
    )
  })
})
