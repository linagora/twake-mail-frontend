import { VirtuosoMockContext } from '@linagora/twake-mui'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, Route, useParams } from 'react-router'
import { useState, type ReactElement } from 'react'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { READ_BACKGROUND_PREFERENCE_STORAGE_KEY } from '@common/features/settings/readBackgroundPreference'
import { writeMailboxView } from '@common/jmap/mailboxView'
import { declaredStyle } from '@common/testing/declaredStyle'
import { JMAP_REQUEST_TIMEOUT_MS } from '@common/jmap/requestDeadline'
import {
  FAKE_ACCOUNT_ID,
  FAKE_USERNAME,
  makeEmail,
  makeEmailWithBody,
  makeDefaultMailboxes,
  makeFakeJmapServer,
  makeMailbox,
  makeTeamMailboxes,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeLabels
} from '@common/testing/fakeLinagora'
import { TeamMailboxEmbedProvider } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import { renderWithProviders } from '@common/testing/renderWithProviders'
import { listEmailsOneByOne } from '@common/testing/emailsOneByOne'
import { answerQueriesFromStaleIndex } from '@common/testing/staleIndex'

import { ComposerProvider } from '../composer/ComposerProvider'
import { EmailList } from './EmailList'
import { ListFilterProvider } from './ListFilterProvider'
import { keepFirstPage } from './patchEmailList'
import { EMAIL_LIST_PAGE_SIZE, threadKeys, type EmailListData } from './queries'

function OpenedEmail(): ReactElement {
  const { mailboxId, emailId } = useParams()
  return (
    <p>
      Opened {emailId} of {mailboxId}
    </p>
  )
}

function renderList(
  jmapServer: FakeJmapServer,
  mailboxId = 'mailbox-inbox',
  state: unknown = null,
  viewportHeight = 100_000
): ReturnType<typeof renderWithProviders> {
  return renderWithProviders(
    <VirtuosoMockContext.Provider value={{ viewportHeight, itemHeight: 56 }}>
      <EmailList mailboxId={mailboxId} />
    </VirtuosoMockContext.Provider>,
    {
      route: { pathname: `/mailbox/${mailboxId}`, state },
      path: '/mailbox/:mailboxId',
      withJmapSession: true,
      jmapServer,
      routes: (
        <Route
          path="/mailbox/:mailboxId/email/:emailId"
          element={<OpenedEmail />}
        />
      )
    }
  )
}

function setOnline(isOnline: boolean): void {
  jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(isOnline)
  act(() => {
    window.dispatchEvent(new Event(isOnline ? 'online' : 'offline'))
  })
}

function makeEmails(count: number): ReturnType<typeof makeEmail>[] {
  return Array.from({ length: count }, (_, index) =>
    makeEmail({
      id: `e${index}`,
      subject: `Email ${index}`,
      receivedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, count - index))
        .toISOString()
        .replace('.000', ''),
      keywords: { $seen: true }
    })
  )
}

// Its paging tests render two pages and more of rows (30 each) in jsdom: about
// 3.5 s on an idle machine, past the default 5 s on a loaded one
jest.setTimeout(15_000)

describe('EmailList', () => {
  listEmailsOneByOne()

  it('lists the emails of the mailbox, most recent first, in one request', async () => {
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'old',
          subject: 'Old news',
          receivedAt: '2025-03-01T10:00:00Z',
          keywords: { $seen: true, $flagged: true }
        }),
        makeEmail({
          id: 'new',
          subject: 'Fresh news',
          preview: 'Hello Alice',
          receivedAt: '2026-02-14T10:00:00Z'
        }),
        makeEmail({
          id: 'elsewhere',
          mailboxIds: { 'mailbox-trash': true }
        })
      ]
    })
    renderList(server)

    const rows = await screen.findAllByTestId('email-list-item')

    expect(rows.map(row => row.getAttribute('data-email-id'))).toEqual([
      'new',
      'old'
    ])
    const [fresh, old] = rows
    if (!fresh || !old) throw new Error('Two rows expected')
    expect(fresh).toHaveAttribute('data-unread', 'true')
    expect(fresh).toHaveAttribute('data-thread-id', 'thread-new')
    expect(
      within(fresh).getByTestId('email-list-item-sender')
    ).toHaveTextContent('Bob Dupont')
    expect(
      within(fresh).getByTestId('email-list-item-subject')
    ).toHaveTextContent('Fresh news')
    expect(
      within(fresh).getByTestId('email-list-item-preview')
    ).toHaveTextContent('Hello Alice')
    expect(within(fresh).getByTestId('email-list-item-date')).toHaveTextContent(
      'Feb 14'
    )
    expect(within(fresh).getByTestId('email-list-item-star')).toHaveAttribute(
      'aria-pressed',
      'false'
    )
    expect(old).not.toHaveAttribute('data-unread')
    expect(within(old).getByTestId('email-list-item-star')).toHaveAttribute(
      'aria-pressed',
      'true'
    )

    const [request] = server.requests.filter(({ methodCalls }) =>
      methodCalls.some(([name]) => name === 'Email/query')
    )
    expect(request?.methodCalls).toEqual([
      [
        'Email/query',
        expect.objectContaining({
          filter: { inMailbox: 'mailbox-inbox' },
          sort: [{ property: 'receivedAt', isAscending: false }],
          position: 0,
          limit: EMAIL_LIST_PAGE_SIZE
        }),
        expect.any(String)
      ],
      [
        'Email/get',
        expect.objectContaining({
          '#ids': expect.objectContaining({ name: 'Email/query', path: '/ids' })
        }),
        expect.any(String)
      ]
    ])
  })

  describe('with "Highlight unread emails"', () => {
    const readAndUnread = (): FakeJmapServer =>
      makeFakeJmapServer({
        emails: [
          makeEmail({
            id: 'read',
            subject: 'Old news',
            receivedAt: '2025-03-01T10:00:00Z',
            keywords: { $seen: true }
          }),
          makeEmail({
            id: 'unread',
            subject: 'Fresh news',
            receivedAt: '2026-02-14T10:00:00Z'
          })
        ]
      })
    const rowsOf = async (): Promise<{
      read: HTMLElement
      unread: HTMLElement
    }> => {
      const [unread, read] = await screen.findAllByTestId('email-list-item')
      if (!read || !unread) throw new Error('Two rows expected')
      return { read, unread }
    }
    const senderColour = (row: HTMLElement): string =>
      getComputedStyle(within(row).getByTestId('email-list-item-sender')).color

    beforeEach(() => {
      window.localStorage.setItem(
        READ_BACKGROUND_PREFERENCE_STORAGE_KEY,
        'true'
      )
    })
    afterEach(() => {
      window.localStorage.removeItem(READ_BACKGROUND_PREFERENCE_STORAGE_KEY)
    })

    it('puts the read rows of a desktop on the read background, their text as it was', async () => {
      renderList(readAndUnread())

      const { read, unread } = await rowsOf()
      expect(declaredStyle(read, 'background-color')).toBe(
        'var(--twake-palette-background-mail-read)'
      )
      expect(declaredStyle(unread, 'background-color')).toBe('')
      expect(senderColour(read)).not.toBe(senderColour(unread))
    })

    it('paints no row when it is off', async () => {
      window.localStorage.removeItem(READ_BACKGROUND_PREFERENCE_STORAGE_KEY)
      renderList(readAndUnread())

      const { read, unread } = await rowsOf()
      expect(declaredStyle(read, 'background-color')).toBe('')
      expect(senderColour(read)).not.toBe(senderColour(unread))
    })

    it('paints no row on a phone', async () => {
      mockViewport({ width: 390, touch: true })
      renderList(readAndUnread())

      const { read, unread } = await rowsOf()
      expect(declaredStyle(read, 'background-color')).toBe('')
      expect(senderColour(read)).not.toBe(senderColour(unread))
      resetViewport()
    })
  })

  it('loads the next pages when the end of the list is reached', async () => {
    const total = EMAIL_LIST_PAGE_SIZE * 2 + 5
    const server = makeFakeJmapServer({ emails: makeEmails(total) })
    renderList(server, 'mailbox-inbox', null, 56 * 10)

    await screen.findAllByTestId('email-list-item')
    const scroller = document.querySelector('[data-virtuoso-scroller]')
    if (!scroller) throw new Error('No scroller')
    const queriedPositions = (): unknown[] =>
      server.requests.flatMap(({ methodCalls }) =>
        methodCalls
          .filter(([name]) => name === 'Email/query')
          .map(([, args]) => args.position)
      )

    // Only the rows near the viewport are rendered: scroll to the end of
    // what is loaded, once per page
    await waitFor(() => {
      const loaded = EMAIL_LIST_PAGE_SIZE * queriedPositions().length
      fireEvent.scroll(scroller, { target: { scrollTop: 56 * (loaded - 5) } })
      expect(queriedPositions()).toEqual([
        0,
        EMAIL_LIST_PAGE_SIZE,
        EMAIL_LIST_PAGE_SIZE * 2
      ])
    })
    fireEvent.scroll(scroller, { target: { scrollTop: 56 * total } })
    expect(await screen.findByText(`Email ${total - 1}`)).toBeVisible()
  })

  it('waits for a scroll before loading the next page when the first one fills the viewport', async () => {
    const server = makeFakeJmapServer({
      emails: makeEmails(EMAIL_LIST_PAGE_SIZE * 2)
    })
    // 16 rows in view: with the overscan, rows up to the 20th are rendered
    renderList(server, 'mailbox-inbox', null, 56 * 16)
    const queriedPositions = (): unknown[] =>
      server.requests.flatMap(({ methodCalls }) =>
        methodCalls
          .filter(([name]) => name === 'Email/query')
          .map(([, args]) => args.position)
      )

    await screen.findAllByTestId('email-list-item')
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })
    expect(queriedPositions()).toEqual([0])

    const scroller = document.querySelector('[data-virtuoso-scroller]')
    if (!scroller) throw new Error('No scroller')
    fireEvent.scroll(scroller, { target: { scrollTop: 56 * 5 } })
    await waitFor(() => {
      expect(queriedPositions()).toEqual([0, EMAIL_LIST_PAGE_SIZE])
    })
  })

  it('shows the progress of the next page inside the list, after its last row', async () => {
    const server = makeFakeJmapServer({
      emails: makeEmails(EMAIL_LIST_PAGE_SIZE * 2)
    })
    renderList(server, 'mailbox-inbox', null, 56 * 10)
    await screen.findAllByTestId('email-list-item')
    const scroller = document.querySelector('[data-virtuoso-scroller]')
    if (!scroller) throw new Error('No scroller')
    const release = server.holdRequests('Email/query')

    fireEvent.scroll(scroller, {
      target: { scrollTop: 56 * (EMAIL_LIST_PAGE_SIZE - 5) }
    })

    // In the table: a box below it would shrink the list, moving its rows
    const progress = await screen.findByRole('progressbar', {
      name: 'Loading... Please wait!'
    })
    expect(screen.getByTestId('email-list')).toContainElement(progress)
    expect(progress.closest('tfoot')).not.toBe(null)
    release()
    expect(await screen.findByText('Email 30')).toBeInTheDocument()
    await waitFor(() => {
      expect(progress).not.toBeInTheDocument()
    })
  })

  it('shows the most recent emails again on Refresh, as tmail-flutter', async () => {
    const server = makeFakeJmapServer({ emails: makeEmails(40) })
    renderList(server, 'mailbox-inbox', null, 56 * 10)
    await screen.findAllByTestId('email-list-item')
    const scroller = document.querySelector('[data-virtuoso-scroller]')
    if (!scroller) throw new Error('No scroller')
    fireEvent.scroll(scroller, { target: { scrollTop: 56 * 25 } })
    expect(scroller.scrollTop).toBe(56 * 25)

    await userEvent.click(screen.getByTestId('list-refresh-button'))

    expect(scroller.scrollTop).toBe(0)
  })

  it('shows the most recent emails again when the open folder is opened again, not back from an email', async () => {
    const server = makeFakeJmapServer({ emails: makeEmails(40) })
    renderWithProviders(
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 56 * 10, itemHeight: 56 }}
      >
        <Link to="/mailbox/mailbox-inbox">Inbox</Link>
        <Link to="/mailbox/mailbox-inbox" state={{ focusEmailId: 'e25' }}>
          Back
        </Link>
        <EmailList mailboxId="mailbox-inbox" />
      </VirtuosoMockContext.Provider>,
      {
        route: '/mailbox/mailbox-inbox',
        path: '/mailbox/:mailboxId',
        withJmapSession: true,
        jmapServer: server
      }
    )
    await screen.findAllByTestId('email-list-item')
    const scroller = document.querySelector('[data-virtuoso-scroller]')
    if (!scroller) throw new Error('No scroller')

    fireEvent.scroll(scroller, { target: { scrollTop: 56 * 25 } })
    await userEvent.click(screen.getByRole('link', { name: 'Back' }))
    expect(scroller.scrollTop).toBe(56 * 25)

    await userEvent.click(screen.getByRole('link', { name: 'Inbox' }))
    expect(scroller.scrollTop).toBe(0)
  })

  it('fills the viewport again after a refetch cut the list to its first page', async () => {
    const server = makeFakeJmapServer({
      emails: makeEmails(EMAIL_LIST_PAGE_SIZE * 2 + 5)
    })
    const { queryClient } = renderList(server, 'mailbox-inbox', null, 56 * 25)
    const queriedPositions = (): unknown[] =>
      server.requests.flatMap(({ methodCalls }) =>
        methodCalls
          .filter(([name]) => name === 'Email/query')
          .map(([, args]) => args.position)
      )
    await waitFor(() => {
      expect(queriedPositions()).toEqual([0, EMAIL_LIST_PAGE_SIZE])
    })

    // As push when it cannot compute the changes (many emails moved): the
    // first page alone, fetched again, leaves the end of the viewport near.
    // The list shows it while it is fetched again
    const key = threadKeys.list(FAKE_ACCOUNT_ID, 'mailbox-inbox')
    const release = server.holdRequests('Email/query')
    await act(async () => {
      queryClient.setQueryData<EmailListData>(key, data =>
        data ? keepFirstPage(data) : data
      )
      queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined)
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    release()

    await waitFor(() => {
      expect(queriedPositions()).toEqual([
        0,
        EMAIL_LIST_PAGE_SIZE,
        0,
        EMAIL_LIST_PAGE_SIZE
      ])
    })
  })

  it('reloads a list shown again once stale, even after its last page', async () => {
    const server = makeFakeJmapServer({ emails: makeEmails(3) })
    function TogglableList(): ReactElement {
      const [isShown, setIsShown] = useState(true)
      const handleToggle = (): void => {
        setIsShown(shown => !shown)
      }
      return (
        <>
          <button type="button" onClick={handleToggle}>
            Toggle the list
          </button>
          {isShown ? <EmailList mailboxId="mailbox-inbox" /> : null}
        </>
      )
    }
    renderWithProviders(
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 100_000, itemHeight: 56 }}
      >
        <TogglableList />
      </VirtuosoMockContext.Provider>,
      {
        route: '/mailbox/mailbox-inbox',
        path: '/mailbox/:mailboxId',
        withJmapSession: true,
        jmapServer: server
      }
    )
    await screen.findAllByTestId('email-list-item')
    const toggle = screen.getByRole('button', { name: 'Toggle the list' })

    await userEvent.click(toggle)
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000)
    try {
      await userEvent.click(toggle)

      await waitFor(() => {
        expect(
          server.calledMethods().filter(name => name === 'Email/query')
        ).toHaveLength(2)
      })
    } finally {
      now.mockRestore()
    }
  })

  it('marks the emails their sender set important, unless turned off', async () => {
    const emails = [
      makeEmail({
        id: 'urgent',
        subject: 'Urgent',
        headers: { Importance: 'high' }
      }),
      makeEmail({ id: 'plain', subject: 'Plain' })
    ]
    const { unmount } = renderList(makeFakeJmapServer({ emails }))

    const link = await screen.findByRole('link', { name: /Urgent/ })
    expect(link).toHaveAccessibleName(/Important/)
    expect(screen.getAllByTestId('important-flag-icon')).toHaveLength(1)
    // Drawn as the calendar mark (its height is checked end to end: jsdom
    // does not resolve 1lh)
    expect(screen.getByTestId('important-flag-icon')).toHaveStyle({
      verticalAlign: 'top'
    })
    unmount()

    renderList(
      makeFakeJmapServer({
        emails,
        capabilities: { 'com:linagora:params:jmap:settings': {} },
        settings: { 'display.sender.priority': 'false' }
      })
    )
    await screen.findByRole('link', { name: /Urgent/ })
    await waitFor(() => {
      expect(screen.queryByTestId('important-flag-icon')).toBe(null)
    })
  })

  it('marks the emails carrying a calendar event, as tmail-flutter', async () => {
    renderList(
      makeFakeJmapServer({
        emails: [
          makeEmail({
            id: 'invite',
            subject: 'Team meeting',
            headers: { 'X-MEETING-UID': 'bdbd9f3d-bcca-4da6-ab9a-12b6344eff01' }
          }),
          makeEmail({ id: 'plain', subject: 'Plain' })
        ]
      })
    )

    const link = await screen.findByRole('link', { name: /Team meeting/ })
    expect(link).toHaveAccessibleName(/Event invitation/)
    expect(screen.getAllByTestId('email-list-item-event-icon')).toHaveLength(1)
    expect(
      screen.getByRole('link', { name: /Plain/ })
    ).not.toHaveAccessibleName(/Event invitation/)
  })

  it('puts the labels first, then the state icons, then the subject', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES,
      emails: [
        makeEmail({
          id: 'both',
          subject: 'Both',
          keywords: { $seen: true, $answered: true, work: true },
          headers: { Importance: 'high' }
        })
      ]
    })
    installFakeLabels(server, [
      { id: 'work', displayName: 'Work', keyword: 'work', color: '#273891' }
    ])
    renderList(server)

    const link = await screen.findByRole('link', { name: /Both/ })
    const order = [
      await within(link).findByTestId('label-chip'),
      within(link).getByTestId('email-list-item-answered'),
      within(link).getByTestId('important-flag-icon'),
      within(link).getByTestId('email-list-item-subject')
    ]
    order.slice(1).forEach((element, index) => {
      expect(order[index]?.compareDocumentPosition(element)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      )
    })
  })

  it('keeps the room of the attachment on every row, its icon on an email with one only', async () => {
    renderList(
      makeFakeJmapServer({
        emails: [
          makeEmail({ id: 'file', subject: 'With file', hasAttachment: true }),
          makeEmail({ id: 'plain', subject: 'Without file' })
        ]
      })
    )

    const withFile = await screen.findByRole('link', { name: /With file/ })
    const withoutFile = screen.getByRole('link', { name: /Without file/ })
    expect(
      within(withFile).getByTestId('email-list-item-attachment-room')
    ).not.toBeEmptyDOMElement()
    expect(
      within(withoutFile).getByTestId('email-list-item-attachment-room')
    ).toBeEmptyDOMElement()
  })

  it('gives the subject the whole room when the preview is only blank', async () => {
    renderList(
      makeFakeJmapServer({
        emails: [makeEmail({ id: 'blank', subject: 'Blank', preview: '   ' })]
      })
    )

    const link = await screen.findByRole('link', { name: /Blank/ })
    expect(within(link).queryByTestId('email-list-item-preview')).toBe(null)
  })

  it('puts the answered state right before the subject, only on an answered email', async () => {
    renderList(
      makeFakeJmapServer({
        emails: [
          makeEmail({
            id: 'answered',
            subject: 'Answered',
            keywords: { $seen: true, $answered: true }
          }),
          makeEmail({
            id: 'plain',
            subject: 'Plain',
            keywords: { $seen: true }
          })
        ]
      })
    )

    const link = await screen.findByRole('link', { name: /Answered/ })
    const state = within(link).getByTestId('email-list-item-answered')
    expect(state).toHaveAccessibleName('Replied message')
    expect(
      state.compareDocumentPosition(
        within(link).getByTestId('email-list-item-subject')
      )
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    // Not in a slot of its own before the sender any more
    expect(screen.getAllByTestId('email-list-item-answered')).toHaveLength(1)
    expect(
      within(screen.getByRole('link', { name: /Plain/ })).queryByTestId(
        'email-list-item-answered'
      )
    ).toBe(null)
  })

  it('shows rows of skeleton, busy and hidden to screen readers, while the emails load', async () => {
    const server = makeFakeJmapServer({
      emails: [makeEmail({ id: 'e1', subject: 'Landed' })]
    })
    const release = server.holdRequests('Email/query')
    renderList(server)

    const skeleton = await screen.findByTestId('email-list-loading')
    expect(skeleton).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('table')).toBe(null)
    expect(screen.queryByTestId('email-list')).toBe(null)

    release()

    expect(await screen.findByText('Landed')).toBeVisible()
    expect(screen.queryByTestId('email-list-loading')).toBe(null)
  })

  it('scrolls its rows 16 px inside the sides and the bottom of the frame of a team mailbox only', async () => {
    const server = makeFakeJmapServer({
      emails: [makeEmail({ id: 'e1', subject: 'Landed' })]
    })
    const { unmount } = renderList(server)
    const list = await screen.findByTestId('email-list')
    expect(list.closest('.u-ph-1, .u-pb-1')).toBe(null)
    unmount()

    renderWithProviders(
      <TeamMailboxEmbedProvider rootId="team-root">
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 100_000, itemHeight: 56 }}
        >
          <EmailList mailboxId="mailbox-inbox" />
        </VirtuosoMockContext.Provider>
      </TeamMailboxEmbedProvider>,
      {
        route: '/mailbox/mailbox-inbox',
        path: '/mailbox/:mailboxId',
        withJmapSession: true,
        jmapServer: server
      }
    )
    const framed = await screen.findByTestId('email-list')
    expect(framed.closest('.u-ph-1.u-pb-1')).not.toBe(null)
  })

  it('names the folder in a level-1 heading, for the screen readers', async () => {
    renderList(makeFakeJmapServer({ emails: [] }))

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Inbox'
    })
    expect(heading).toHaveClass('u-visuallyhidden')
  })

  it('shows a list that failed to load as a section of the folder view, under its h1', async () => {
    const server = makeFakeJmapServer({ emails: makeEmails(2) })
    server.methodErrors.set('Email/query', 'serverFail')
    renderList(server)

    const error = await screen.findByTestId('email-list-error')
    expect(error).toHaveAttribute('role', 'alert')
    expect(
      within(error).getByRole('heading', {
        level: 2,
        name: 'Error! An error occurred. Please try again later.'
      })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Inbox' })).toBe(
      screen.getByTestId('email-list-title')
    )
    await waitFor(() => {
      expect(document.title).toBe('Inbox - Twake Mail')
    })
    server.methodErrors.delete('Email/query')
    await userEvent.click(within(error).getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Email 0')).toBeInTheDocument()
    expect(screen.queryByTestId('email-list-error')).toBe(null)
  })

  it('shows the error with Retry when the server never answers, and recovers once it does', async () => {
    jest.useFakeTimers()
    try {
      const server = makeFakeJmapServer({ emails: makeEmails(2) })
      const release = server.holdRequests('Email/query')
      renderList(server)
      await waitFor(() => {
        expect(server.calledMethods()).toContain('Email/query')
      })

      act(() => {
        jest.advanceTimersByTime(JMAP_REQUEST_TIMEOUT_MS)
      })

      const error = await screen.findByTestId('email-list-error')
      release()
      fireEvent.click(within(error).getByRole('button', { name: 'Retry' }))
      expect(await screen.findByText('Email 0')).toBeInTheDocument()
    } finally {
      jest.useRealTimers()
    }
  })

  it('shows the empty view for a mailbox without emails', async () => {
    renderList(makeFakeJmapServer({ emails: [] }))

    expect(await screen.findByTestId('empty-thread-view')).toHaveTextContent(
      'You don’t have any emails in this folder.'
    )
    expect(screen.queryByTestId('email-list')).toBe(null)
  })

  it('says that no email matches the filter, without the hint', async () => {
    renderWithProviders(
      <ListFilterProvider>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 100_000, itemHeight: 56 }}
        >
          <EmailList mailboxId="mailbox-inbox" />
        </VirtuosoMockContext.Provider>
      </ListFilterProvider>,
      {
        route: '/mailbox/mailbox-inbox',
        path: '/mailbox/:mailboxId',
        withJmapSession: true,
        jmapServer: makeFakeJmapServer({ emails: makeEmails(2) })
      }
    )
    await screen.findAllByTestId('email-list-item')

    await userEvent.click(screen.getByTestId('list-filter-button'))
    await userEvent.click(await screen.findByTestId('quick-filter-unread'))

    const empty = await screen.findByTestId('empty-thread-view')
    expect(empty).toHaveTextContent(
      'There are no emails that match your current filter.'
    )
    expect(empty).not.toHaveTextContent('Start to compose emails.')
  })

  it('lists under "Unread" only unread emails when the index lags behind', async () => {
    // The index still sees the first page of emails unread: they were read
    // since
    const read = makeEmails(EMAIL_LIST_PAGE_SIZE + 2)
    const indexed = read.map(email => ({ ...email, keywords: {} }))
    const server = makeFakeJmapServer({
      emails: [
        ...read.slice(0, EMAIL_LIST_PAGE_SIZE),
        ...indexed.slice(EMAIL_LIST_PAGE_SIZE)
      ]
    })
    renderWithProviders(
      <ListFilterProvider>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 100_000, itemHeight: 56 }}
        >
          <EmailList mailboxId="mailbox-inbox" />
        </VirtuosoMockContext.Provider>
      </ListFilterProvider>,
      {
        route: '/mailbox/mailbox-inbox',
        path: '/mailbox/:mailboxId',
        withJmapSession: true,
        jmapServer: server
      }
    )
    await screen.findAllByTestId('email-list-item')
    answerQueriesFromStaleIndex(server, indexed)

    await userEvent.click(screen.getByTestId('list-filter-button'))
    await userEvent.click(await screen.findByTestId('quick-filter-unread'))

    await waitFor(() => {
      expect(
        screen.getAllByTestId('email-list-item').map(row => row.textContent)
      ).toEqual([
        expect.stringContaining('Email 30'),
        expect.stringContaining('Email 31')
      ])
    })
    expect(screen.queryByTestId('empty-thread-view')).toBe(null)
    // The rows left out do not count: two rows, and the header row
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '3')
  })

  it('shows the error of a next page when the pages loaded list nothing', async () => {
    const read = makeEmails(EMAIL_LIST_PAGE_SIZE + 2)
    const indexed = read.map(email => ({ ...email, keywords: {} }))
    const server = makeFakeJmapServer({ emails: read })
    renderWithProviders(
      <ListFilterProvider>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 100_000, itemHeight: 56 }}
        >
          <EmailList mailboxId="mailbox-inbox" />
        </VirtuosoMockContext.Provider>
      </ListFilterProvider>,
      {
        route: '/mailbox/mailbox-inbox',
        path: '/mailbox/:mailboxId',
        withJmapSession: true,
        jmapServer: server
      }
    )
    await screen.findAllByTestId('email-list-item')
    answerQueriesFromStaleIndex(server, indexed)
    const staleQuery = server.handlers.get('Email/query')
    // The first page, all stale, loads; the next one fails
    server.handlers.set('Email/query', args => {
      server.methodErrors.set('Email/query', 'serverFail')
      return staleQuery?.(args)
    })

    await userEvent.click(screen.getByTestId('list-filter-button'))
    await userEvent.click(await screen.findByTestId('quick-filter-unread'))

    expect(await screen.findByTestId('email-list-error')).toBeInTheDocument()
  })

  describe('offline', () => {
    afterEach(() => {
      onlineManager.setOnline(true)
      jest.restoreAllMocks()
    })

    it('says there is no connection instead of the empty view', async () => {
      renderList(makeFakeJmapServer({ emails: [] }))
      await screen.findByTestId('empty-thread-view')

      setOnline(false)

      expect(screen.getByTestId('email-list-offline')).toHaveTextContent(
        'No internet connection, try again later.'
      )
      expect(screen.queryByTestId('empty-thread-view')).toBe(null)

      setOnline(true)

      expect(await screen.findByTestId('empty-thread-view')).toBeVisible()
    })

    it('keeps the emails already listed', async () => {
      renderList(
        makeFakeJmapServer({
          emails: [makeEmail({ id: 'e1', subject: 'Kept' })]
        })
      )
      await screen.findByText('Kept')

      setOnline(false)

      expect(screen.getByText('Kept')).toBeVisible()
      expect(screen.queryByTestId('email-list-offline')).toBe(null)
    })

    it('shows the offline view, not skeletons, while a first load waits for the network', async () => {
      const server = makeFakeJmapServer({
        emails: [makeEmail({ id: 'e1', subject: 'Landed' })]
      })
      const release = server.holdRequests('Email/query')
      renderList(server)
      await screen.findByTestId('email-list-loading')

      setOnline(false)

      expect(screen.getByTestId('email-list-offline')).toBeVisible()
      expect(screen.queryByTestId('email-list-loading')).toBe(null)

      setOnline(true)
      release()

      expect(await screen.findByText('Landed')).toBeVisible()
      expect(screen.queryByTestId('email-list-offline')).toBe(null)
    })
  })

  it('shows the recipients in the Sent folder', async () => {
    renderList(
      makeFakeJmapServer({
        emails: [
          makeEmail({
            id: 'sent',
            mailboxIds: { 'mailbox-sent': true },
            to: [
              { name: 'Bob Dupont', email: 'bob@example.com' },
              { name: null, email: 'carol@example.com' }
            ]
          })
        ]
      }),
      'mailbox-sent'
    )

    expect(
      await screen.findByTestId('email-list-item-sender')
    ).toHaveTextContent('Bob Dupont, carol@example.com')
  })

  it('shows the recipients in the Drafts of a team mailbox, known by its name', async () => {
    renderList(
      makeFakeJmapServer({
        mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()],
        emails: [
          makeEmail({
            id: 'team-draft',
            mailboxIds: { 'team-drafts': true },
            keywords: { $draft: true },
            to: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
          })
        ]
      }),
      'team-drafts'
    )

    expect(
      await screen.findByTestId('email-list-item-sender')
    ).toHaveTextContent('Bob Dupont')
  })

  it('shows the recipients in the Sent folder of a team mailbox, known by its name', async () => {
    renderList(
      makeFakeJmapServer({
        mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()],
        emails: [
          makeEmail({
            id: 'team-sent',
            mailboxIds: { 'team-sent': true },
            from: [{ name: null, email: 'team@example.com' }],
            to: [{ name: null, email: 'alice@example.com' }]
          })
        ]
      }),
      'team-sent'
    )

    expect(
      await screen.findByTestId('email-list-item-sender')
    ).toHaveTextContent('alice@example.com')
  })

  it('says that a draft has no recipient yet', async () => {
    renderList(
      makeFakeJmapServer({
        emails: [
          makeEmail({
            id: 'draft',
            subject: 'QA tpl',
            mailboxIds: { 'mailbox-drafts': true },
            keywords: { $draft: true, $seen: true },
            to: []
          })
        ]
      }),
      'mailbox-drafts'
    )

    const row = await screen.findByTestId('email-list-item')
    expect(within(row).getByTestId('email-list-item-sender')).toHaveTextContent(
      'No recipient'
    )
    expect(within(row).getByRole('link')).toHaveAccessibleName(
      /^No recipient, QA tpl/
    )
  })

  it('opens an email on click', async () => {
    renderList(makeFakeJmapServer({ emails: makeEmails(1) }))

    await userEvent.click(await screen.findByText('Email 0'))

    expect(screen.getByText('Opened e0 of mailbox-inbox')).toBeVisible()
  })

  it('stars and unstars an email', async () => {
    const server = makeFakeJmapServer({ emails: makeEmails(1) })
    const release = server.holdRequests('Email/set')
    renderList(server)
    const star = await screen.findByTestId('email-list-item-star')
    expect(star).toHaveAccessibleName('Starred')
    expect(star).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(star)

    expect(star).toHaveAttribute('aria-pressed', 'true')
    // A toggle keeps its name, the state is in aria-pressed
    expect(star).toHaveAccessibleName('Starred')
    release()
    await waitFor(() => {
      expect(server.emails[0]?.keywords).toEqual({
        $seen: true,
        $flagged: true
      })
    })

    await userEvent.click(star)

    await waitFor(() => {
      expect(server.emails[0]?.keywords).toEqual({ $seen: true })
    })
    expect(star).toHaveAttribute('aria-pressed', 'false')
  })

  it('makes each row a link named by the state, the sender and the subject', async () => {
    renderList(
      makeFakeJmapServer({
        emails: [
          makeEmail({
            id: 'new',
            subject: 'Fresh news',
            preview: 'Hello Alice',
            keywords: { $flagged: true }
          })
        ]
      })
    )

    const link = await screen.findByRole('link', {
      name: 'Unread, Starred, Bob Dupont, Fresh news Hello Alice'
    })
    expect(link).toHaveAttribute('href', '/mailbox/mailbox-inbox/email/new')
    expect(screen.getByRole('table', { name: 'Messages' })).toContainElement(
      link
    )
    expect(
      screen.getAllByRole('columnheader').map(header => header.textContent)
    ).toEqual([
      'Selection, Status',
      'Sender',
      'Subject',
      'Attachment, Date, Actions'
    ])
  })

  it('shows the first letter of the sender, hidden from assistive technologies, and reaches the row actions by keyboard', async () => {
    renderList(makeFakeJmapServer({ emails: makeEmails(1) }))
    const row = await screen.findByTestId('email-list-item')

    expect(within(row).getByTestId('email-list-item-avatar')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    within(row).getByTestId('email-list-item-star').focus()
    // The link of the row, then its actions
    await userEvent.tab()
    await userEvent.tab()
    await userEvent.tab()

    expect(
      within(row).getByRole('button', { name: 'Mark as unread' })
    ).toHaveFocus()
  })

  it('opens an email from the keyboard', async () => {
    renderList(makeFakeJmapServer({ emails: makeEmails(2) }))
    const [first] = await screen.findAllByRole('link')
    first?.focus()

    await userEvent.keyboard('{ArrowDown}{Enter}')

    expect(screen.getByText('Opened e1 of mailbox-inbox')).toBeVisible()
  })

  it('marks an email as read, then unread, from its row actions', async () => {
    const server = makeFakeJmapServer({
      emails: [makeEmail({ id: 'new', subject: 'Fresh news' })]
    })
    renderList(server)
    const row = await screen.findByTestId('email-list-item')

    await userEvent.click(
      within(row).getByRole('button', { name: 'Mark as read' })
    )

    expect(row).not.toHaveAttribute('data-unread')
    await waitFor(() => {
      expect(server.emails[0]?.keywords).toEqual({ $seen: true })
    })

    await userEvent.click(
      within(row).getByRole('button', { name: 'Mark as unread' })
    )

    await waitFor(() => {
      expect(server.emails[0]?.keywords).toEqual({})
    })
    expect(row).toHaveAttribute('data-unread', 'true')
  })

  it('announces the emails that arrive, not the ones loaded by scrolling', async () => {
    const server = makeFakeJmapServer({ emails: makeEmails(2) })
    const { queryClient } = renderList(server)
    await screen.findAllByTestId('email-list-item')
    expect(screen.getByTestId('new-emails-status')).toHaveTextContent(/^$/)

    server.emails.push(
      makeEmail({
        id: 'pushed',
        subject: 'Pushed',
        receivedAt: '2026-06-01T00:00:00Z'
      })
    )
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: threadKeys.all(FAKE_ACCOUNT_ID)
      })
    })

    expect(await screen.findByText('Pushed')).toBeVisible()
    expect(screen.getByTestId('new-emails-status')).toHaveTextContent(
      'You have new messages'
    )
  })

  it('does not announce the drafts and sent messages the user saves', async () => {
    const server = makeFakeJmapServer({ emails: makeEmails(2) })
    const { queryClient } = renderList(server)
    await screen.findAllByTestId('email-list-item')

    server.emails.push(
      makeEmail({
        id: 'draft',
        subject: 'Saved draft',
        receivedAt: '2026-06-01T00:00:00Z',
        keywords: { $draft: true, $seen: true }
      }),
      makeEmail({
        id: 'sent',
        subject: 'Sent copy',
        receivedAt: '2026-06-01T00:00:01Z',
        keywords: { $seen: true }
      })
    )
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: threadKeys.all(FAKE_ACCOUNT_ID)
      })
    })

    expect(await screen.findByText('Sent copy')).toBeVisible()
    expect(screen.getByText('Saved draft')).toBeVisible()
    expect(screen.getByTestId('new-emails-status')).toHaveTextContent(/^$/)
  })

  it('gives the focus back to the email the user comes back from', async () => {
    renderList(makeFakeJmapServer({ emails: makeEmails(3) }), 'mailbox-inbox', {
      focusEmailId: 'e0'
    })

    // The first row: virtuoso does not render a list scrolled to another
    // row without layout (jsdom); the e2e keyboard spec covers that case
    const [row] = await screen.findAllByTestId('email-list-item')
    if (!row) throw new Error('No row')
    await waitFor(() => {
      expect(within(row).getByRole('link')).toHaveFocus()
    })
  })

  it('focuses the first row when that email left the list', async () => {
    renderList(makeFakeJmapServer({ emails: makeEmails(3) }), 'mailbox-inbox', {
      focusEmailId: 'deleted'
    })

    const [row] = await screen.findAllByTestId('email-list-item')
    if (!row) throw new Error('No row')
    await waitFor(() => {
      expect(within(row).getByRole('link')).toHaveFocus()
    })
  })

  it('focuses the row again once a closing menu dropped it', async () => {
    renderList(makeFakeJmapServer({ emails: makeEmails(3) }), 'mailbox-inbox', {
      focusEmailId: 'e0'
    })
    const [row] = await screen.findAllByTestId('email-list-item')
    if (!row) throw new Error('No row')
    const link = within(row).getByRole('link')
    await waitFor(() => {
      expect(link).toHaveFocus()
    })

    link.blur()

    await waitFor(() => {
      expect(link).toHaveFocus()
    })
  })

  describe('on a phone', () => {
    beforeEach(() => {
      mockViewport({ width: 390, touch: true })
    })
    afterEach(resetViewport)

    it('shows each email on three lines beside its avatar, as tmail-flutter, the link named by its content', async () => {
      renderList(
        makeFakeJmapServer({
          emails: [
            makeEmail({
              id: 'new',
              subject: 'Fresh news',
              preview: 'Hello Alice',
              receivedAt: '2026-10-04T08:30:00Z',
              keywords: { $flagged: true },
              hasAttachment: true
            })
          ]
        })
      )

      const row = await screen.findByTestId('email-list-item')
      expect(
        screen.getAllByRole('columnheader').map(header => header.textContent)
      ).toEqual(['Selection', 'Message'])
      const link = within(row).getByRole('link')
      expect(link).toHaveAccessibleName(
        /^Unread, Starred, Bob Dupont Attachment .+ Fresh news Hello Alice$/
      )
      expect(link).toContainElement(
        within(row).getByTestId('email-list-item-date')
      )
      expect(within(row).getByTestId('unread-status-icon')).toBeInTheDocument()
    })

    it('selects a row from its avatar, as tmail-flutter', async () => {
      renderList(
        makeFakeJmapServer({
          emails: [makeEmail({ id: 'new', subject: 'Fresh news' })]
        })
      )
      const row = await screen.findByTestId('email-list-item')
      const avatar = within(row).getByRole('checkbox', {
        name: 'Select Fresh news'
      })
      expect(avatar).toHaveAttribute('aria-checked', 'false')

      await userEvent.click(avatar)

      expect(avatar).toHaveAttribute('aria-checked', 'true')
    })

    it('selects a row held down (a context menu on Android), then selects a tapped row instead of opening it', async () => {
      renderList(
        makeFakeJmapServer({
          emails: [
            makeEmail({ id: 'first', subject: 'Fresh news' }),
            makeEmail({ id: 'second', subject: 'Old news' })
          ]
        })
      )
      const [first, second] = await screen.findAllByTestId('email-list-item')
      if (first === undefined || second === undefined) throw new Error('rows')
      const avatarOf = (row: HTMLElement): HTMLElement =>
        within(row).getByRole('checkbox', { name: /^Select / })

      fireEvent.contextMenu(first)

      expect(avatarOf(first)).toHaveAttribute('aria-checked', 'true')
      expect(screen.queryByTestId('email-context-menu')).toBe(null)

      await userEvent.click(within(second).getByRole('link'))

      expect(avatarOf(second)).toHaveAttribute('aria-checked', 'true')
      // Highlighted as the selected rows of Teammail 1.1
      expect(second).toHaveClass('Mui-selected')
      expect(screen.getByTestId('selection-toolbar-count')).toHaveTextContent(
        '2 selected'
      )
    })

    it('keeps the menu of a row on a right click in a narrow window with a mouse', async () => {
      mockViewport({ width: 390, touch: false })
      renderList(
        makeFakeJmapServer({
          emails: [makeEmail({ id: 'first', subject: 'Fresh news' })]
        })
      )
      const row = await screen.findByTestId('email-list-item')

      fireEvent.contextMenu(row, { clientX: 120, clientY: 80 })

      expect(await screen.findByTestId('email-context-menu')).toBeVisible()
      // Under the menu, out of the accessibility tree
      expect(
        within(row).getByTestId('email-list-item-checkbox')
      ).toHaveAttribute('aria-checked', 'false')
    })

    it('selects every row from "Select all" under the selection bar, and clears them from it', async () => {
      renderList(makeFakeJmapServer({ emails: makeEmails(3) }))
      const [row] = await screen.findAllByTestId('email-list-item')
      if (row === undefined) throw new Error('No row')
      await userEvent.click(
        within(row).getByRole('checkbox', { name: /^Select / })
      )
      const selectAll = screen.getByRole('checkbox', { name: 'Select all' })
      expect(selectAll).not.toBeChecked()

      await userEvent.click(selectAll)

      expect(screen.getByTestId('selection-toolbar-count')).toHaveTextContent(
        '3 selected'
      )
      expect(selectAll).toBeChecked()

      await userEvent.click(selectAll)

      expect(screen.queryByTestId('selection-toolbar')).toBe(null)
    })

    it('leaves room for the floating button after the last row', async () => {
      const { container } = renderList(
        makeFakeJmapServer({ emails: makeEmails(2) })
      )

      await screen.findAllByTestId('email-list-item')
      expect(container.querySelector('tfoot tr')).toHaveAttribute(
        'aria-hidden',
        'true'
      )
    })
  })

  describe('on a tablet', () => {
    afterEach(resetViewport)

    function renderTwoRows(): void {
      renderList(
        makeFakeJmapServer({
          emails: [
            makeEmail({ id: 'first', subject: 'Fresh news' }),
            makeEmail({ id: 'second', subject: 'Old news' })
          ]
        })
      )
    }
    const avatarOf = (row: HTMLElement): HTMLElement =>
      within(row).getByTestId('email-list-item-checkbox')

    it('with a touch screen, selects as a phone does: a long press, then a tap, a round check', async () => {
      mockViewport({ width: 820, touch: true })
      renderTwoRows()
      const [first, second] = await screen.findAllByTestId('email-list-item')
      if (first === undefined || second === undefined) throw new Error('rows')

      // A long press, as Android reports it
      fireEvent.contextMenu(first)
      await userEvent.click(within(second).getByRole('link'))

      expect(avatarOf(first)).toHaveAttribute('aria-checked', 'true')
      expect(avatarOf(second)).toHaveAttribute('aria-checked', 'true')
      expect(second).toHaveClass('Mui-selected')
      expect(avatarOf(second).querySelector('svg')).toHaveAttribute(
        'width',
        '20'
      )
      expect(
        screen.getByRole('checkbox', { name: 'Select all' })
      ).toBeInTheDocument()
    })

    it('turns every avatar into a checkbox while a row is selected, and back once none is', async () => {
      mockViewport({ width: 820, touch: false })
      renderTwoRows()
      const [first, second] = await screen.findAllByTestId('email-list-item')
      if (first === undefined || second === undefined) throw new Error('rows')
      const avatarIn = (row: HTMLElement): HTMLElement | null =>
        within(avatarOf(row)).queryByTestId('email-list-item-avatar')
      expect(avatarIn(second)).not.toBe(null)

      await userEvent.click(avatarOf(first))

      expect(avatarOf(second)).toHaveAttribute('aria-checked', 'false')
      expect(avatarIn(second)).toBe(null)

      await userEvent.click(avatarOf(first))

      expect(avatarIn(first)).not.toBe(null)
      expect(avatarIn(second)).not.toBe(null)
    })

    it('with a mouse, keeps the checked box, the menu of a row and its links', async () => {
      mockViewport({ width: 820, touch: false })
      renderTwoRows()
      const [first] = await screen.findAllByTestId('email-list-item')
      if (first === undefined) throw new Error('rows')

      await userEvent.click(avatarOf(first))

      expect(avatarOf(first)).toHaveAttribute('aria-checked', 'true')
      expect(avatarOf(first).querySelector('svg')).not.toHaveAttribute(
        'width',
        '20'
      )
      expect(first).not.toHaveClass('Mui-selected')
      expect(
        screen.getByRole('button', { name: 'Select all' })
      ).toHaveAttribute('aria-pressed', 'false')

      fireEvent.contextMenu(first, { clientX: 120, clientY: 80 })

      expect(await screen.findByTestId('email-context-menu')).toBeVisible()
    })
  })

  it('lists an email the server cannot read as unavailable, with the others', async () => {
    const server = makeFakeJmapServer({ emails: makeEmails(3) })
    server.lostContents.add('e1')
    renderList(server)

    expect(await screen.findByText('Email 0')).toBeInTheDocument()
    expect(screen.getByText('Email 2')).toBeInTheDocument()
    const rows = screen.getAllByTestId('email-list-item')
    expect(rows).toHaveLength(3)
    expect(
      screen
        .getByText('This message is unavailable')
        .closest('[data-testid="email-list-item"]')
    ).toBe(rows[1])
    expect(screen.queryByTestId('email-list-error')).toBe(null)
  })

  it('lists a conversation the server cannot read as unavailable, with the others', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    const server = makeFakeJmapServer({ emails: makeEmails(2) })
    server.lostContents.add('e0')
    renderList(server)

    expect(await screen.findByText('Email 1')).toBeInTheDocument()
    expect(screen.getAllByTestId('email-list-item')).toHaveLength(2)
    expect(screen.getByText('This message is unavailable')).toBeInTheDocument()
    window.localStorage.clear()
  })

  it('shows one row per conversation with its size when threads are on', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'first',
          threadId: 'kick-off',
          subject: 'Kick-off',
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'reply',
          threadId: 'kick-off',
          subject: 'Re: Kick-off',
          receivedAt: '2026-10-02T08:00:00Z'
        }),
        makeEmail({ id: 'other', subject: 'Lunch' })
      ]
    })
    renderList(server)

    const rows = await screen.findAllByTestId('email-list-item')
    expect(rows).toHaveLength(2)
    const conversation = screen.getByRole('link', { name: /Re: Kick-off/ })
    expect(conversation).toHaveAccessibleName(/2 messages/)
    const query = server.requests
      .flatMap(request => request.methodCalls)
      .find(([name]) => name === 'Email/query')
    expect(query?.[1].collapseThreads).toBe(true)
    window.localStorage.clear()
  })

  it('names a conversation by its participants, its size and its state', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'first',
          threadId: 'plan',
          subject: 'Plan',
          from: [{ name: 'Bob Dupont', email: 'bob@example.com' }],
          keywords: { $seen: true, $flagged: true },
          hasAttachment: true,
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'mine',
          threadId: 'plan',
          subject: 'Re: Plan',
          mailboxIds: { 'mailbox-sent': true },
          from: [{ name: 'Alice Martin', email: FAKE_USERNAME }],
          to: [{ name: 'Bob Dupont', email: 'bob@example.com' }],
          keywords: { $seen: true },
          receivedAt: '2026-10-02T08:00:00Z'
        }),
        makeEmail({
          id: 'last',
          threadId: 'plan',
          subject: 'Re: Plan',
          from: [{ name: 'Carol Petit', email: 'carol@example.com' }],
          receivedAt: '2026-10-03T08:00:00Z'
        })
      ]
    })
    renderList(server)

    const row = await screen.findByTestId('email-list-item')
    expect(row).toHaveAttribute('data-email-id', 'last')
    expect(row).toHaveAttribute('data-unread', 'true')
    expect(within(row).getByTestId('email-list-item-sender')).toHaveTextContent(
      /^Bob Dupont, Me, Carol Petit$/
    )
    // Beside the names, out of their ellipsis
    expect(
      within(row).getByTestId('email-list-item-thread-count')
    ).toHaveTextContent('(3)')
    expect(within(row).getByRole('link')).toHaveAccessibleName(
      /^Unread, Starred, Bob Dupont, Me, Carol Petit, 3 messages, Re: Plan/
    )
    expect(
      within(row).getByRole('img', { name: 'Attachment' })
    ).toBeInTheDocument()
    expect(
      within(row).getByRole('button', { name: 'Starred' })
    ).toHaveAttribute('aria-pressed', 'true')
    window.localStorage.clear()
  })

  it('names the owner of a mailbox delegated to the user instead of "Me" (#698)', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    writeMailboxView(FAKE_USERNAME, {
      kind: 'delegated',
      accountId: 'account-boss'
    })
    const server = makeFakeJmapServer({
      delegatedAccounts: [
        { accountId: 'account-boss', name: 'boss@example.com' }
      ],
      emails: [
        makeEmail({
          id: 'first',
          threadId: 'lunch',
          subject: 'Team lunch',
          mailboxIds: { 'mailbox-sent': true },
          from: [{ name: 'Boss QA', email: 'boss@example.com' }],
          keywords: { $seen: true },
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'last',
          threadId: 'lunch',
          subject: 'Re: Team lunch',
          from: [{ name: null, email: FAKE_USERNAME }],
          receivedAt: '2026-10-02T08:00:00Z'
        })
      ]
    })
    renderList(server)

    const row = await screen.findByTestId('email-list-item')
    expect(within(row).getByTestId('email-list-item-sender')).toHaveTextContent(
      /^Boss QA, alice@example\.com$/
    )
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('shows the email of a conversation whose thread the server lost', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'orphan',
          threadId: 'lost',
          subject: 'Old news',
          from: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
        })
      ]
    })
    server.lostThreads.add('lost')
    renderList(server)

    const row = await screen.findByTestId('email-list-item')
    expect(row).toHaveAttribute('data-unread', 'true')
    expect(within(row).getByTestId('email-list-item-sender')).toHaveTextContent(
      /^Bob Dupont$/
    )
    window.localStorage.clear()
  })

  it('reads and stars every email of a conversation from its row', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'first',
          threadId: 'plan',
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'last',
          threadId: 'plan',
          keywords: { $seen: true },
          receivedAt: '2026-10-03T08:00:00Z'
        })
      ]
    })
    renderList(server)
    // Rows render again as their emails change: read them each time
    const row = (): HTMLElement => screen.getByTestId('email-list-item')
    await screen.findByTestId('email-list-item')

    await userEvent.click(
      within(row()).getByRole('button', { name: 'Starred' })
    )
    await userEvent.click(
      await within(row()).findByRole('button', { name: 'Mark as read' })
    )

    await waitFor(() => {
      expect(server.emails.map(email => email.keywords)).toEqual([
        { $flagged: true, $seen: true },
        { $seen: true, $flagged: true }
      ])
    })
    expect(row()).not.toHaveAttribute('data-unread')
    window.localStorage.clear()
  })

  it('stands a conversation row for its email alone until the folders load', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    const server = makeFakeJmapServer({
      emails: [
        makeEmail({
          id: 'deleted',
          threadId: 'plan',
          subject: 'Plan',
          mailboxIds: { 'mailbox-trash': true },
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'reply',
          threadId: 'plan',
          subject: 'Re: Plan',
          receivedAt: '2026-10-03T08:00:00Z'
        })
      ]
    })
    const release = server.holdRequests('Mailbox/get')
    try {
      renderList(server)
      const row = await screen.findByTestId('email-list-item')
      expect(
        screen.getByRole('link', { name: /Re: Plan/ })
      ).not.toHaveAccessibleName(/2 messages/)

      await userEvent.click(
        within(row).getByRole('button', { name: 'Mark as read' })
      )
      release()

      await waitFor(() => {
        const updated = server.requests
          .flatMap(request => request.methodCalls)
          .filter(([name]) => name === 'Email/set')
          .flatMap(([, args]) => Object.keys(args.update ?? {}))
        expect(updated).toEqual(['reply'])
      })
    } finally {
      release()
      window.localStorage.clear()
    }
  })

  it('shows on a conversation row the labels of the email that stands for it', async () => {
    window.localStorage.setItem('twake-mail.preferences.thread', 'true')
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES,
      emails: [
        makeEmail({
          id: 'first',
          threadId: 'plan',
          subject: 'Plan',
          keywords: { $seen: true, work: true },
          receivedAt: '2026-10-01T08:00:00Z'
        }),
        makeEmail({
          id: 'last',
          threadId: 'plan',
          subject: 'Re: Plan',
          keywords: { $seen: true, urgent: true },
          receivedAt: '2026-10-03T08:00:00Z'
        })
      ]
    })
    installFakeLabels(server, [
      { id: 'work', displayName: 'Work', keyword: 'work', color: '#273891' },
      {
        id: 'urgent',
        displayName: 'Urgent',
        keyword: 'urgent',
        color: '#F44336'
      }
    ])
    renderList(server)

    // As tmail-flutter (thread_view.dart: presentationEmail.getLabelList):
    // the labels of the last email, not the union of the conversation
    const row = await screen.findByTestId('email-list-item')
    expect(await within(row).findByTestId('label-chip')).toHaveTextContent(
      'Urgent'
    )
    expect(within(row).queryByText('Work')).toBe(null)
    window.localStorage.clear()
  })

  it('hides the label chips once "Display labels" is turned off', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES,
      emails: [
        makeEmail({
          id: 'plan',
          subject: 'Plan',
          keywords: { $seen: true, work: true }
        })
      ]
    })
    installFakeLabels(server, [
      { id: 'work', displayName: 'Work', keyword: 'work', color: '#273891' }
    ])
    renderList(server)
    const row = await screen.findByTestId('email-list-item')
    expect(await within(row).findByTestId('label-chips')).toBeInTheDocument()

    // The labels stay in the cache of the query this disables
    act(() => {
      window.localStorage.setItem('twake-mail.preferences.labels', 'false')
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'twake-mail.preferences.labels' })
      )
    })

    expect(within(row).queryByTestId('label-chips')).toBe(null)
    window.localStorage.clear()
  })

  describe('label chips of a row', () => {
    afterEach(resetViewport)

    function renderThreeLabels(): void {
      const server = makeFakeJmapServer({
        capabilities: FAKE_LINAGORA_CAPABILITIES,
        emails: [
          makeEmail({
            id: 'plan',
            subject: 'Plan',
            keywords: { $seen: true, design: true, urgent: true, home: true }
          })
        ]
      })
      installFakeLabels(server, [
        { id: 'design', displayName: 'Design', keyword: 'design' },
        { id: 'urgent', displayName: 'Urgent', keyword: 'urgent' },
        { id: 'home', displayName: 'Home', keyword: 'home' }
      ])
      renderList(server)
    }

    it('shows three on a desktop, as tmail-flutter', async () => {
      mockViewport({ width: 1440, touch: false })
      renderThreeLabels()

      const row = await screen.findByTestId('email-list-item')
      const chips = await within(row).findAllByTestId('label-chip')
      expect(chips.map(chip => chip.textContent)).toEqual([
        'Design',
        'Home',
        'Urgent'
      ])
      expect(within(row).queryByTestId('label-chip-more')).toBe(null)
    })

    it('shows one then "+N" on a phone', async () => {
      mockViewport({ width: 390, touch: true })
      renderThreeLabels()

      const row = await screen.findByTestId('email-list-item')
      expect(await within(row).findAllByTestId('label-chip')).toHaveLength(1)
      expect(within(row).getByTestId('label-chip-more')).toHaveTextContent('+2')
    })
  })

  describe('Templates folder', () => {
    function serverWithTemplates(
      templates: ReturnType<typeof makeEmail>[]
    ): FakeJmapServer {
      return makeFakeJmapServer({
        mailboxes: [
          ...makeDefaultMailboxes(),
          makeMailbox({ id: 'mailbox-templates', name: 'Templates' })
        ],
        emails: templates
      })
    }

    it('says there is no template yet and offers to create one', async () => {
      renderList(serverWithTemplates([]), 'mailbox-templates')

      const empty = await screen.findByTestId('empty-thread-view')
      expect(empty).toHaveTextContent('No templates yet')
      expect(
        within(empty).getByRole('button', { name: 'Create' })
      ).toBeInTheDocument()
    })

    it('lists the templates with their mark, without star nor correspondent, and the template actions', async () => {
      renderList(
        serverWithTemplates([
          makeEmail({
            id: 'template-1',
            mailboxIds: { 'mailbox-templates': true },
            keywords: { $seen: true },
            subject: 'Weekly report',
            preview: 'Done this week',
            to: [{ name: null, email: 'boss@example.com' }]
          })
        ]),
        'mailbox-templates'
      )
      const row = await screen.findByTestId('email-list-item')

      expect(
        within(row).getByTestId('email-list-item-subject')
      ).toHaveTextContent('Weekly report')
      expect(within(row).getByTestId('email-list-item-avatar')).toHaveAttribute(
        'aria-hidden',
        'true'
      )
      expect(within(row).queryByTestId('email-list-item-star')).toBe(null)
      expect(within(row).queryByTestId('email-list-item-sender')).toBe(null)
      expect(within(row).getByRole('link')).toHaveAccessibleName(/^Template, /)
      // No filter for templates
      expect(screen.queryByTestId('list-filter-button')).toBe(null)
      expect(
        screen.getByRole('button', { name: 'Create a template' })
      ).toBeInTheDocument()

      await userEvent.hover(row)

      expect(
        await within(row).findByRole('button', { name: 'Use template' })
      ).toBeInTheDocument()
      expect(
        within(row).getByRole('button', { name: 'Edit template' })
      ).toBeInTheDocument()
      expect(
        within(row).queryByRole('button', { name: 'Mark as unread' })
      ).toBe(null)
    })

    it('shows no star on a starred template, nor says it', async () => {
      renderList(
        serverWithTemplates([
          makeEmail({
            id: 'template-1',
            mailboxIds: { 'mailbox-templates': true },
            keywords: { $seen: true, $flagged: true },
            subject: 'Weekly report'
          })
        ]),
        'mailbox-templates'
      )
      const row = await screen.findByTestId('email-list-item')

      expect(within(row).queryByTestId('email-list-item-star')).toBe(null)
      expect(within(row).getByRole('link')).not.toHaveAccessibleName(/Starred/)
    })

    describe.each([
      ['a phone', 390],
      ['a tablet', 820]
    ])('on %s', (_screen, width) => {
      beforeEach(() => {
        mockViewport({ width, touch: true })
      })
      afterEach(resetViewport)

      function renderTemplatesWithComposer(): void {
        renderWithProviders(
          <ComposerProvider>
            <VirtuosoMockContext.Provider
              value={{ viewportHeight: 100_000, itemHeight: 56 }}
            >
              <EmailList mailboxId="mailbox-templates" />
            </VirtuosoMockContext.Provider>
          </ComposerProvider>,
          {
            route: { pathname: '/mailbox/mailbox-templates', state: null },
            path: '/mailbox/:mailboxId',
            withJmapSession: true,
            jmapServer: serverWithTemplates([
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
            ])
          }
        )
      }

      it('offers "Use template" at the end of the row, which opens a new message from it', async () => {
        renderTemplatesWithComposer()
        const row = await screen.findByTestId('email-list-item')

        await userEvent.click(
          within(row).getByRole('button', { name: 'Use template' })
        )

        expect(
          await screen.findByRole('button', { name: 'Send' })
        ).toBeInTheDocument()
        expect(screen.getByRole('textbox', { name: 'Subject' })).toHaveValue(
          'Weekly report'
        )
      })

      it('still edits the template on a tap on the row', async () => {
        renderTemplatesWithComposer()
        const row = await screen.findByTestId('email-list-item')

        await userEvent.click(within(row).getByRole('link'))

        expect(
          await screen.findByTestId('composer-save-template-button')
        ).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Send' })).toBe(null)
      })
    })
  })
})
