import { screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { useLocation } from 'react-router'

import {
  makeDefaultMailboxes,
  makeEmail,
  makeFakeJmapServer,
  makeTeamMailboxes,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { RequireTeamMailboxEmail } from './RequireTeamMailboxEmail'
import { TeamMailboxEmbedProvider } from './TeamMailboxEmbedContext'

function makeServer(): FakeJmapServer {
  return makeFakeJmapServer({
    mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()],
    emails: [
      makeEmail({ id: 'mine', mailboxIds: { 'mailbox-inbox': true } }),
      makeEmail({ id: 'theirs', mailboxIds: { 'team-inbox': true } })
    ]
  })
}

function Location(): ReactElement {
  return <p data-testid="location">{useLocation().pathname}</p>
}

/** Renders the guard around a stand-in for the email; records its renders */
function renderGuard(
  server: FakeJmapServer,
  emailId: string,
  isFacade: boolean
): string[] {
  const shown: string[] = []
  function Email(): ReactElement {
    shown.push(emailId)
    return <p>{`Email ${emailId}`}</p>
  }
  const guard = (
    <>
      <RequireTeamMailboxEmail emailId={emailId}>
        <Email />
      </RequireTeamMailboxEmail>
      <Location />
    </>
  )
  renderWithProviders(
    isFacade ? (
      <TeamMailboxEmbedProvider rootId="team">{guard}</TeamMailboxEmbedProvider>
    ) : (
      guard
    ),
    {
      route: `/mailbox/inbox/email/${emailId}`,
      path: '*',
      withJmapSession: true,
      jmapServer: server
    }
  )
  return shown
}

describe('RequireTeamMailboxEmail', () => {
  it('never shows a personal email in the facade, even before the folders load', async () => {
    const server = makeServer()
    const releaseMailboxes = server.holdRequests('Mailbox/get')
    const shown = renderGuard(server, 'mine', true)

    // The email loads first: still not shown, the folders are not known
    await waitFor(() => {
      expect(server.callsOf('Email/get').length).toBeGreaterThan(0)
    })
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(shown).toEqual([])
    releaseMailboxes()

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/mailbox/team-inbox'
      )
    })
    expect(shown).toEqual([])
  })

  it('shows an email of the team mailbox in the facade', async () => {
    const shown = renderGuard(makeServer(), 'theirs', true)

    expect(await screen.findByText('Email theirs')).toBeInTheDocument()
    expect(shown.length).toBeGreaterThan(0)
  })

  it('shows any email in the webmail', async () => {
    renderGuard(makeServer(), 'mine', false)

    expect(await screen.findByText('Email mine')).toBeInTheDocument()
  })
})
