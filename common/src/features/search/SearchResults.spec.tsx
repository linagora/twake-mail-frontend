import { VirtuosoMockContext } from '@linagora/twake-mui'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { Route, useLocation, useParams } from 'react-router'

import { resolveConfig } from '@common/config/config'
import { makeFakeOidcAuthService } from '@common/testing/makeFakeAuthService'
import {
  makeEmail,
  makeFakeJmapServer,
  makeMailbox,
  makeTeamMailboxes,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { SearchFiltersHeader } from './SearchFiltersRow'
import { SearchResults } from './SearchResults'
import { useUrlSearchFilter } from './useUrlSearchFilter'

function SearchScreen(): ReactElement | null {
  const filter = useUrlSearchFilter()
  const location = useLocation()
  return filter === null ? null : (
    <>
      {/* Above the card of the list, as the layout shows it on a desktop */}
      <SearchFiltersHeader />
      <SearchResults filter={filter} />
      <p data-testid="location">{`${location.pathname}${location.search}`}</p>
    </>
  )
}

function OpenedResult(): ReactElement {
  const { emailId } = useParams()
  const { search } = useLocation()
  return <p>{`Opened ${emailId ?? ''} with ${search}`}</p>
}

function renderSearch(
  jmapServer: FakeJmapServer,
  query: string
): ReturnType<typeof renderWithProviders> {
  return renderWithProviders(
    <VirtuosoMockContext.Provider
      value={{ viewportHeight: 100_000, itemHeight: 56 }}
    >
      <SearchScreen />
    </VirtuosoMockContext.Provider>,
    {
      route: `/search?${query}`,
      path: '/search',
      withJmapSession: true,
      jmapServer,
      routes: <Route path="/search/email/:emailId" element={<OpenedResult />} />
    }
  )
}

function makeServer(): FakeJmapServer {
  return makeFakeJmapServer({
    mailboxes: [
      makeMailbox({ id: 'mailbox-inbox', name: 'INBOX', role: 'inbox' }),
      makeMailbox({ id: 'mailbox-archive', name: 'Archive', role: 'archive' }),
      makeMailbox({ id: 'mailbox-trash', name: 'Trash', role: 'trash' }),
      makeMailbox({ id: 'mailbox-spam', name: 'Spam', role: 'junk' })
    ],
    emails: [
      makeEmail({
        id: 'report',
        subject: '<Quarterly> report',
        preview: 'The report is attached',
        receivedAt: '2026-10-02T08:00:00Z',
        hasAttachment: true
      }),
      makeEmail({
        id: 'archived',
        subject: 'Old report',
        preview: 'From last year',
        receivedAt: '2025-10-01T08:00:00Z',
        mailboxIds: { 'mailbox-archive': true }
      }),
      makeEmail({
        id: 'trashed',
        subject: 'Deleted report',
        mailboxIds: { 'mailbox-trash': true }
      }),
      makeEmail({ id: 'other', subject: 'Lunch', preview: 'Pizza?' })
    ]
  })
}

function rows(): HTMLElement[] {
  return screen.getAllByTestId('email-list-item')
}

describe('SearchResults', () => {
  it('lists the matching emails out of the trash and the spam, the matches highlighted', async () => {
    const server = makeServer()
    renderSearch(server, 'q=report&sort=relevance')

    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })
    const [first] = rows()
    if (!first) throw new Error('No row')
    const subject = within(first).getByTestId('email-list-item-subject')
    expect(subject).toHaveTextContent('<Quarterly> report')
    expect(within(subject).getByText('report').tagName).toBe('MARK')
    expect(
      within(rows()[1] ?? first).getByTestId('email-list-item-mailbox')
    ).toHaveTextContent('In Archive')
    expect(
      screen.getByRole('heading', { name: 'Search results' })
    ).toHaveFocus()

    const query = server.requests
      .flatMap(request => request.methodCalls)
      .find(([name]) => name === 'Email/query')
    expect(query?.[1]).toEqual(
      expect.objectContaining({
        filter: {
          text: 'report',
          inMailboxOtherThan: ['mailbox-spam', 'mailbox-trash']
        },
        sort: null
      })
    )
    expect(server.calledMethods()).toContain('SearchSnippet/get')
  })

  it('finds the emails of a team mailbox, not the ones in its Trash', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        makeMailbox({ id: 'mailbox-inbox', name: 'INBOX', role: 'inbox' }),
        makeMailbox({ id: 'mailbox-trash', name: 'Trash', role: 'trash' }),
        ...makeTeamMailboxes()
      ],
      emails: [
        makeEmail({
          id: 'team-report',
          subject: 'Team report',
          mailboxIds: { 'team-inbox': true }
        }),
        makeEmail({
          id: 'team-deleted',
          subject: 'Team deleted report',
          mailboxIds: { 'team-trash': true }
        })
      ]
    })
    renderSearch(server, 'q=report')

    await waitFor(() => {
      expect(rows()).toHaveLength(1)
    })
    const row = rows()[0] ?? document.body
    expect(
      within(row).getByTestId('email-list-item-subject')
    ).toHaveTextContent('Team report')
    // Named with its team mailbox, not as the personal Inbox
    expect(
      within(row).getByTestId('email-list-item-mailbox')
    ).toHaveTextContent('In team/Inbox')
  })

  it('shows the empty view when nothing matches', async () => {
    renderSearch(makeServer(), 'q=nothing')

    expect(await screen.findByTestId('empty-search-view')).toHaveTextContent(
      'No emails are matching your search'
    )
  })

  it('runs the search again when a filter changes, in the URL', async () => {
    const server = makeServer()
    renderSearch(server, 'q=report')
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })

    await userEvent.click(
      screen.getByRole('button', { name: 'Has attachment' })
    )

    await waitFor(() => {
      expect(rows()).toHaveLength(1)
    })
    expect(
      screen.getByRole('button', { name: 'Has attachment' })
    ).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/search?q=report&attachment=1&sort=relevance'
    )
  })

  it('keeps the results on screen while the next search loads', async () => {
    const server = makeServer()
    renderSearch(server, 'q=report')
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })
    const table = screen.getByRole('table', { name: 'Search results' })
    const release = server.holdRequests('Email/query')

    await userEvent.click(
      screen.getByRole('button', { name: 'Has attachment' })
    )

    expect(await screen.findByTestId('email-list-updating')).toBeVisible()
    expect(table).toHaveAttribute('aria-busy', 'true')
    expect(rows()).toHaveLength(2)
    expect(screen.queryByTestId('email-list-loading')).toBe(null)

    release()

    await waitFor(() => {
      expect(rows()).toHaveLength(1)
    })
    expect(screen.queryByTestId('email-list-updating')).toBe(null)
    expect(screen.getByRole('table', { name: 'Search results' })).toBe(table)
    expect(table.hasAttribute('aria-busy')).toBe(false)
  })

  it('orders the results as picked, and remembers the order', async () => {
    const server = makeServer()
    renderSearch(server, 'q=report')
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })

    await userEvent.click(screen.getByRole('button', { name: 'Relevance' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Oldest' }))

    await waitFor(() => {
      expect(
        rows().map(row => within(row).getByTestId('email-list-item-subject'))
      ).toHaveLength(2)
    })
    await waitFor(() => {
      expect(
        within(rows()[0] ?? document.body).getByTestId(
          'email-list-item-subject'
        )
      ).toHaveTextContent('Old report')
    })
    expect(window.localStorage.getItem('twake-mail.search.sort-order')).toBe(
      'oldest'
    )
    window.localStorage.clear()
  })

  it('opens a result in the search, keeping the search in the URL', async () => {
    renderSearch(makeServer(), 'q=report')
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })

    await userEvent.click(screen.getByRole('link', { name: /Quarterly/ }))

    expect(
      await screen.findByText('Opened report with ?q=report&sort=relevance')
    ).toBeVisible()
  })

  it('adds a sender from the From chip and leaves the events out', async () => {
    renderSearch(makeServer(), 'q=report')
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })

    await userEvent.click(screen.getByRole('button', { name: 'From' }))
    const picker = await screen.findByRole('dialog', {
      name: 'Find emails from'
    })
    await userEvent.type(
      within(picker).getByRole('textbox', { name: 'Enter name or email' }),
      'alice@example.com'
    )
    await userEvent.click(
      await within(picker).findByRole('checkbox', { name: 'alice@example.com' })
    )
    await userEvent.click(within(picker).getByRole('button', { name: 'Done' }))

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(
        'from=alice%40example.com'
      )
    })
    expect(
      screen.getByRole('button', { name: 'From: alice@example.com' })
    ).toBeVisible()

    await userEvent.click(
      screen.getByRole('button', { name: "Don't include events" })
    )

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('noevents=1')
    })
  })

  it('titles the results for assistive technologies without showing a heading row', async () => {
    renderSearch(makeServer(), 'q=report')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Search results' })
    ).toHaveClass('u-visuallyhidden')
  })
})

describe('SearchResults with the assistant', () => {
  const originalFetch = globalThis.fetch

  function renderWithAssistant(query: string): void {
    const result = resolveConfig(
      {
        SERVER_URL: 'https://jmap.example.com',
        AUTH_MODE: 'oidc',
        SSO_BASE_URL: 'https://sso.example.com',
        WEB_OIDC_CLIENT_ID: 'twake-mail',
        ASSISTANT_API_URL: 'https://assistant.example.com'
      },
      'https://mail.example.com'
    )
    if (!result.ok) throw new Error('Invalid configuration')
    renderWithProviders(
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 100_000, itemHeight: 56 }}
      >
        <SearchScreen />
      </VirtuosoMockContext.Provider>,
      {
        route: `/search?${query}`,
        path: '/search',
        withJmapSession: true,
        jmapServer: makeServer(),
        authService: makeFakeOidcAuthService(),
        config: result.value
      }
    )
  }

  function harnessAnswers(response: Response | Promise<Response>): jest.Mock {
    const fetchMock = jest.fn(() => Promise.resolve(response))
    globalThis.fetch = fetchMock
    return fetchMock
  }

  function answer(text: string): Response {
    return new Response(
      JSON.stringify({ session_id: 's1', answer: text, model: 'm' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  }

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('puts the card of the assistant before the list of results', async () => {
    harnessAnswers(answer('Two reports found'))
    renderWithAssistant('q=report')

    const card = await screen.findByRole('region', { name: 'Assistant' })
    const table = await screen.findByRole('table', { name: 'Search results' })

    expect(
      card.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('shows the results while the Harness has not answered', async () => {
    const fetchMock = harnessAnswers(new Promise<Response>(() => undefined))
    renderWithAssistant('q=report')

    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    expect(screen.getByRole('region', { name: 'Assistant' })).toBeVisible()
    expect(rows()).toHaveLength(2)
  })

  it('still shows the results when the Harness fails, with the error in the card', async () => {
    harnessAnswers(new Response('{}', { status: 500 }))
    renderWithAssistant('q=report')

    const card = await screen.findByRole('region', { name: 'Assistant' })
    expect(await within(card).findByRole('alert')).toHaveTextContent(
      'The assistant did not answer. Try again.'
    )
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })
  })

  it('offers quick actions once the search found emails', async () => {
    harnessAnswers(answer('Two reports found'))
    renderWithAssistant('q=report')
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })

    expect(
      await screen.findByRole('button', { name: 'What do I need to do?' })
    ).toBeVisible()
  })

  it('offers no quick action when the search found nothing', async () => {
    harnessAnswers(answer('Nothing found'))
    renderWithAssistant('q=nothing')
    await screen.findByTestId('empty-search-view')

    const card = await screen.findByRole('region', { name: 'Assistant' })
    await within(card).findAllByText('Nothing found')
    expect(
      within(card).queryByRole('button', { name: 'What do I need to do?' })
    ).toBe(null)
    expect(within(card).queryByRole('button', { name: 'Add a label' })).toBe(
      null
    )
    expect(
      within(card).queryByRole('button', { name: 'Move to a folder' })
    ).toBe(null)
  })
})
