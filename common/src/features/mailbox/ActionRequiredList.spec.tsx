import { VirtuosoMockContext } from '@linagora/twake-mui'
import { screen, within } from '@testing-library/react'

import { makeEmail, makeFakeJmapServer } from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { ActionRequiredList } from './ActionRequiredList'

describe('ActionRequiredList', () => {
  it('lists one row per conversation with an unread email needing an action, out of the Trash', async () => {
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'ask',
          threadId: 'budget',
          subject: 'Budget',
          keywords: { 'needs-action': true },
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'reply',
          threadId: 'budget',
          subject: 'Re: Budget',
          keywords: { $seen: true },
          receivedAt: '2026-10-02T08:00:00Z'
        }),
        makeEmail({
          id: 'done',
          subject: 'Already read',
          keywords: { 'needs-action': true, $seen: true }
        }),
        makeEmail({
          id: 'trashed',
          subject: 'Needs action in Trash',
          mailboxIds: { 'mailbox-trash': true },
          keywords: { 'needs-action': true }
        })
      ]
    })
    renderWithProviders(
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 10_000, itemHeight: 56 }}
      >
        <ActionRequiredList />
      </VirtuosoMockContext.Provider>,
      {
        route: '/action-required',
        path: '/action-required/*',
        withJmapSession: true,
        jmapServer: server
      }
    )

    const row = await screen.findByTestId('email-list-item')
    // The email needing an action stands for its conversation
    expect(row).toHaveAttribute('data-email-id', 'ask')
    expect(screen.getAllByTestId('email-list-item')).toHaveLength(1)
    expect(within(row).getByRole('link')).toHaveAccessibleName(/2 messages/)
    expect(screen.queryByText('Already read')).toBe(null)
    expect(screen.queryByText('Needs action in Trash')).toBe(null)
  })
})
