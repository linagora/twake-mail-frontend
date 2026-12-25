import { screen } from '@testing-library/react'
import { Route, useLocation } from 'react-router'
import type { ReactElement } from 'react'

import {
  makeDefaultMailboxes,
  makeEmail,
  makeFakeJmapServer,
  makeMailbox
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { EmailLinkRedirect, emailLink } from './EmailLinkRedirect'

function Where(): ReactElement {
  const location = useLocation()
  return <p data-testid="where">{location.pathname}</p>
}

function renderLink(emailId: string): void {
  renderWithProviders(<EmailLinkRedirect />, {
    route: `/email/${emailId}`,
    path: '/email/:emailId',
    withJmapSession: true,
    jmapServer: makeFakeJmapServer({
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({ id: 'mailbox-projects', name: 'Projects' })
      ],
      emails: [
        makeEmail({ id: 'e1', mailboxIds: { 'mailbox-projects': true } })
      ]
    }),
    routes: <Route path="/mailbox/*" element={<Where />} />
  })
}

describe('EmailLinkRedirect', () => {
  it('opens the email in the folder that holds it, wherever it was moved', async () => {
    renderLink('e1')

    expect(await screen.findByTestId('where')).toHaveTextContent(
      '/mailbox/mailbox-projects/email/e1'
    )
  })

  it('goes to the Inbox when the email is gone', async () => {
    renderLink('gone')

    expect(await screen.findByTestId('where')).toHaveTextContent(
      '/mailbox/mailbox-inbox'
    )
  })
})

describe('emailLink', () => {
  it('names the email, not its folder', () => {
    expect(emailLink('Ma4f/81')).toBe(
      `${window.location.origin}/email/Ma4f%2F81`
    )
  })
})
