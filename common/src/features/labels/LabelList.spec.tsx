import { VirtuosoMockContext } from '@linagora/twake-mui'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { makeEmail, makeFakeJmapServer } from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeLabels
} from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { EmailLabels } from './EmailLabels'
import { LabelActionsProvider } from './LabelActionsProvider'
import { LabelList } from './LabelList'

const WORK = {
  id: 'l1',
  displayName: 'Work',
  keyword: 'work',
  color: null
}

describe('LabelList', () => {
  it('lists one row per conversation with a labelled email', async () => {
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'first',
          threadId: 'plan',
          subject: 'Plan',
          keywords: { work: true },
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'reply',
          threadId: 'plan',
          subject: 'Re: Plan',
          receivedAt: '2026-10-02T08:00:00Z'
        }),
        makeEmail({ id: 'other', subject: 'Not labelled' })
      ],
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeLabels(server, [WORK])
    renderWithProviders(
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 10_000, itemHeight: 56 }}
      >
        <LabelList label={WORK} />
      </VirtuosoMockContext.Provider>,
      {
        route: '/label/l1',
        path: '/label/:labelId/*',
        withJmapSession: true,
        jmapServer: server
      }
    )

    const row = await screen.findByTestId('email-list-item')
    expect(row).toHaveAttribute('data-email-id', 'first')
    expect(screen.getAllByTestId('email-list-item')).toHaveLength(1)
    expect(within(row).getByRole('link')).toHaveAccessibleName(/2 messages/)
    expect(screen.queryByText('Not labelled')).toBe(null)
  })

  it('drops an email once the label is taken off it', async () => {
    const tagged = makeEmail({
      id: 'a',
      subject: 'Tagged',
      keywords: { work: true }
    })
    const server = makeFakeJmapServer({
      emails: [tagged],
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeLabels(server, [WORK])
    renderWithProviders(
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 10_000, itemHeight: 56 }}
      >
        <LabelActionsProvider>
          <LabelList label={WORK} />
          <EmailLabels emails={[tagged]} mailboxId={null} />
        </LabelActionsProvider>
      </VirtuosoMockContext.Provider>,
      {
        route: '/label/l1',
        path: '/label/:labelId/*',
        withJmapSession: true,
        jmapServer: server
      }
    )
    expect(await screen.findByText('Tagged')).toBeVisible()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove the label Work' })
    )

    await waitFor(() => {
      expect(screen.queryByText('Tagged')).toBe(null)
    })
    expect(server.emails[0]?.keywords).toEqual({})
  })
})
