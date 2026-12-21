import { fireEvent, screen, within } from '@testing-library/react'
import { Route } from 'react-router'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { resolveConfig } from '@common/config/config'
import { PERSONALIZED_STORAGE_KEY } from '@common/features/personalize/personalizeSteps'
import { TeamMailboxEmbedProvider } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import {
  makeDefaultMailboxes,
  makeFakeJmapServer,
  makeTeamMailboxes
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { TeamMailboxLayout } from './TeamMailboxLayout'

describe('TeamMailboxLayout on a phone', () => {
  beforeEach(() => {
    mockViewport({ width: 390, touch: true })
  })
  afterEach(resetViewport)

  it('folds the floating button while the user scrolls the main content, not the page', async () => {
    renderWithProviders(
      <TeamMailboxEmbedProvider rootId="team">
        <TeamMailboxLayout />
      </TeamMailboxEmbedProvider>,
      {
        path: '/',
        withJmapSession: true,
        jmapServer: makeFakeJmapServer({
          mailboxes: [
            ...makeDefaultMailboxes(),
            ...makeTeamMailboxes({ id: 'team' })
          ]
        }),
        childRoutes: <Route index element={<p>Folder content</p>} />
      }
    )
    const content = await screen.findByText('Folder content')
    const button = await screen.findByTestId('compose-email-button')
    const label = within(button).getByText(
      button.getAttribute('aria-label') ?? ''
    ).parentElement

    fireEvent.wheel(document)
    fireEvent.scroll(document)
    expect(label).toHaveStyle({ gridTemplateColumns: '1fr' })

    fireEvent.wheel(content)
    fireEvent.scroll(content)
    expect(label).toHaveStyle({ gridTemplateColumns: '0fr' })
  })
})

describe('TeamMailboxLayout with PERSONALIZE_DIALOG_ENABLED', () => {
  afterEach(() => {
    window.localStorage.removeItem(PERSONALIZED_STORAGE_KEY)
  })

  it('never opens "Make Twake Mail yours" in a team mailbox framed in TwakeSpace', async () => {
    window.localStorage.removeItem(PERSONALIZED_STORAGE_KEY)
    const result = resolveConfig(
      {
        SERVER_URL: 'https://jmap.example.com',
        AUTH_MODE: 'basic',
        PERSONALIZE_DIALOG_ENABLED: 'true'
      },
      'https://mail.example.com'
    )
    if (!result.ok) throw new Error('invalid test configuration')
    renderWithProviders(
      <TeamMailboxEmbedProvider rootId="team">
        <TeamMailboxLayout />
      </TeamMailboxEmbedProvider>,
      {
        path: '/',
        withJmapSession: true,
        config: result.value,
        jmapServer: makeFakeJmapServer({
          mailboxes: [
            ...makeDefaultMailboxes(),
            ...makeTeamMailboxes({ id: 'team' })
          ]
        }),
        childRoutes: <Route index element={<p>Folder content</p>} />
      }
    )

    expect(await screen.findByText('Folder content')).toBeVisible()
    expect(screen.queryByRole('dialog')).toBe(null)
  })
})
