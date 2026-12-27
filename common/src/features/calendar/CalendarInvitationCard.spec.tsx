import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CalendarEvent } from '@linagora/jmap-client-ts/linagora'
import { Route } from 'react-router'

import { EmailView } from '@common/features/email/EmailView'
import {
  makeBodyPart,
  makeEmailWithBody,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { listEmailsOneByOne } from '@common/testing/emailsOneByOne'
import { renderWithProviders } from '@common/testing/renderWithProviders'

const CALENDAR = 'com:linagora:params:calendar:event'

const INVITATION: CalendarEvent = {
  uid: 'weekly-sync',
  title: 'Weekly sync',
  description:
    'Agenda: <b>roadmap</b>\n-_-_-_-_-_-_-_-\nJoin: https://meet.example.com/x\n-_-_-_-_-_-_-_-\nNotes at https://docs.example.com/sync',
  utcStart: '2026-10-12T08:00:00Z',
  utcEnd: '2026-10-12T09:00:00Z',
  location: 'Room 42',
  method: 'REQUEST',
  sequence: 0,
  organizer: { name: 'Olivia', mailto: 'olivia@example.com' },
  participants: [
    {
      name: 'Alice',
      mailto: 'alice@example.com',
      participationStatus: 'NEEDS-ACTION'
    },
    {
      name: 'Carol',
      mailto: 'carol@example.com',
      participationStatus: 'ACCEPTED'
    }
  ],
  extensionFields: {
    'X-OPENPAAS-VIDEOCONFERENCE': ['https://meet.example.com/weekly-sync']
  },
  recurrenceRules: [
    { frequency: 'weekly', interval: 2, byDay: ['mo'], count: 5 }
  ]
}

function makeServer(
  event: CalendarEvent,
  {
    capability = { replySupportedLanguage: ['en', 'fr'], counterSupport: true },
    attendance = 'needsAction'
  }: {
    capability?: Record<string, unknown> | null
    attendance?: string | null
  } = {}
): FakeJmapServer {
  const server = makeFakeJmapServer({
    emails: [
      makeEmailWithBody(
        {
          id: 'e1',
          subject: 'Invitation: Weekly sync',
          from: [{ name: 'Olivia', email: 'olivia@example.com' }],
          hasAttachment: true,
          attachments: [
            makeBodyPart({
              partId: '3',
              blobId: 'b-cal',
              type: 'text/calendar'
            }),
            makeBodyPart({
              partId: '4',
              blobId: 'b-ics',
              type: 'application/ics',
              name: 'invite.ics'
            })
          ]
        },
        { text: 'You are invited' }
      )
    ],
    capabilities: capability === null ? {} : { [CALENDAR]: capability }
  })
  server.handlers.set('CalendarEvent/parse', args => ({
    accountId: args.accountId,
    parsed: { 'b-ics': [event] }
  }))
  server.handlers.set('CalendarEventAttendance/get', args =>
    attendance === null
      ? { error: 'serverFail' }
      : {
          accountId: args.accountId,
          list: [
            { blobId: 'b-ics', eventAttendanceStatus: attendance, isFree: true }
          ]
        }
  )
  return server
}

function renderView(server: FakeJmapServer): void {
  renderWithProviders(
    <EmailView emailId="e1" backPath="/mailbox/mailbox-inbox" />,
    {
      route: '/mailbox/mailbox-inbox/email/e1',
      path: '/mailbox/:mailboxId/email/:emailId',
      withJmapSession: true,
      jmapServer: server,
      routes: <Route path="/mailbox/:mailboxId" element={<p>The list</p>} />
    }
  )
}

describe('CalendarInvitationCard', () => {
  listEmailsOneByOne()

  it('nests the headings of the event under the heading of its message', async () => {
    renderView(makeServer(INVITATION))

    await screen.findByRole('region', { name: 'Event: Weekly sync' })
    await screen.findByText('Agenda: roadmap', { exact: false })

    const levels = screen
      .getAllByRole('heading')
      .map(heading => Number(heading.tagName.slice(1)))
    expect(levels[0]).toBe(1)
    expect(levels.filter(level => level === 1)).toHaveLength(1)
    const messages = screen.getAllByRole('heading', { level: 2 })
    expect(messages).toHaveLength(1)
    expect(messages[0]).toHaveTextContent('Olivia')
    expect(
      screen.getByRole('heading', { level: 3, name: 'Weekly sync' })
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { level: 4, name: 'Description' })
    ).toBeVisible()
    // No level is skipped
    expect(
      levels.every(
        (level, index) => index === 0 || level - (levels[index - 1] ?? 0) < 2
      )
    ).toBe(true)
  })

  it('shows the event of the .ics attachment', async () => {
    const server = makeServer({
      ...INVITATION,
      participants: [
        ...(INVITATION.participants ?? []),
        { name: 'Alice', mailto: 'alice@example.com' },
        {
          name: 'Dave',
          mailto: 'dave@example.com',
          participationStatus: 'TENTATIVE'
        },
        ...['erin', 'frank', 'grace', 'heidi'].map(name => ({
          name: null,
          mailto: `${name}@example.com`
        }))
      ]
    })
    renderView(server)

    const card = await screen.findByRole('region', {
      name: 'Event: Weekly sync'
    })
    expect(within(card).getByTestId('calendar-event-banner')).toHaveTextContent(
      'Olivia has invited you to a meeting'
    )
    expect(
      within(card).getByRole('heading', { name: 'Weekly sync' })
    ).toBeVisible()
    expect(
      within(card).getByTestId('calendar-event-recurrence')
    ).toHaveTextContent('Every 2 weeks, on Monday, 5 times')
    expect(within(card).getByTestId('calendar-event-where')).toHaveTextContent(
      'Room 42'
    )
    // Shown and copied, not joined (tmail-flutter #4622)
    expect(
      within(card).getByRole('link', {
        name: 'https://meet.example.com/weekly-sync'
      })
    ).toHaveAttribute('href', 'https://meet.example.com/weekly-sync')
    expect(
      within(card).getByRole('button', { name: 'Copy link' })
    ).toBeVisible()
    // After the card, as text, without the video conference section
    const description = screen.getByTestId('calendar-event-description')
    expect(description).toHaveTextContent(
      'Agenda: roadmapNotes at https://docs.example.com/sync'
    )
    expect(description.querySelector('b')).toBe(null)
    expect(
      within(description).getByRole('link', {
        name: 'https://docs.example.com/sync'
      })
    ).toHaveAttribute('target', '_blank')
    // The organizer, then the first attendees with their answer
    const people = within(card).getAllByTestId('calendar-event-person')
    expect(people.map(person => person.textContent)).toEqual([
      'Olivia <olivia@example.com> - Organizer',
      'Alice <alice@example.com> · awaiting reply',
      'Carol <carol@example.com> · accepted',
      'Dave <dave@example.com> · maybe',
      'erin@example.com'
    ])
    // As tmail-flutter, a person opens the card of its address
    await userEvent.click(within(card).getByRole('link', { name: /^Alice/ }))
    const addressCard = await screen.findByRole('dialog', { name: 'Alice' })
    expect(within(addressCard).getByText('alice@example.com')).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Alice' })).toBe(null)
    })
    await userEvent.click(
      within(card).getByRole('button', { name: 'See all attendees (8)' })
    )
    expect(within(card).getAllByTestId('calendar-event-person')).toHaveLength(8)
    expect(within(card).getByRole('button', { name: 'Hide' })).toHaveAttribute(
      'aria-expanded',
      'true'
    )
    expect(server.callsOf('CalendarEvent/parse')).toEqual([
      { accountId: 'account-alice', blobIds: ['b-ics'] }
    ])
    // The nameless calendar part is the card; the named file stays listed
    expect(screen.getAllByTestId('attachment-item')).toHaveLength(1)
    expect(
      within(screen.getByTestId('attachment-item')).getByTitle(
        'invite.ics (0 bytes)'
      )
    ).toBeVisible()
  })

  it('answers Yes in the UI language and shows the answer', async () => {
    const server = makeServer(INVITATION)
    server.handlers.set('CalendarEvent/accept', args => ({
      accountId: args.accountId,
      accepted: ['weekly-sync']
    }))
    renderView(server)

    const yes = await screen.findByRole('button', { name: 'Yes' })
    expect(yes).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('group', { name: 'Attending?' })).toBeVisible()
    await userEvent.click(yes)

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You will attend this meeting'
    )
    expect(screen.getByRole('button', { name: 'Yes' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(server.callsOf('CalendarEvent/accept')).toEqual([
      { accountId: 'account-alice', blobIds: ['b-ics'], language: 'en' }
    ])
  })

  it('tells an answer failed, logs why and keeps the previous one', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    const server = makeServer(INVITATION, { attendance: 'tentativelyAccepted' })
    server.handlers.set('CalendarEvent/reject', args => ({
      accountId: args.accountId,
      notRejected: {
        'b-ics': { type: 'serverFail', description: 'No CalDAV' }
      }
    }))
    renderView(server)

    expect(
      await screen.findByRole('button', { name: 'Maybe' })
    ).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'No' }))

    const toast = await screen.findByTestId('toast')
    expect(toast).toHaveTextContent('Event reply was sent unsuccessfully!')
    expect(toast).not.toHaveTextContent('No CalDAV')
    expect(consoleError).toHaveBeenCalledWith(
      '[calendar] Cannot answer the invitation',
      { type: 'serverFail', description: 'No CalDAV' }
    )
    expect(screen.getByRole('button', { name: 'Maybe' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    jest.restoreAllMocks()
  })

  it('tells an answer given elsewhere and reads the answer again', async () => {
    const server = makeServer(INVITATION)
    server.handlers.set('CalendarEvent/accept', args => {
      // Answered from another client after the card loaded
      server.handlers.set('CalendarEventAttendance/get', attendanceArgs => ({
        accountId: attendanceArgs.accountId,
        list: [
          { blobId: 'b-ics', eventAttendanceStatus: 'accepted', isFree: true }
        ]
      }))
      return {
        accountId: args.accountId,
        notAccepted: { 'b-ics': { type: 'invalidPatch', description: null } }
      }
    })
    renderView(server)

    const yes = await screen.findByRole('button', { name: 'Yes' })
    expect(yes).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(yes)

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You have already given this answer to the invitation'
    )
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Yes' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
    })
  })

  it('reads the answer again after a failure', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const server = makeServer(INVITATION)
    server.handlers.set('CalendarEvent/maybe', args => {
      server.handlers.set('CalendarEventAttendance/get', attendanceArgs => ({
        accountId: attendanceArgs.accountId,
        list: [
          { blobId: 'b-ics', eventAttendanceStatus: 'rejected', isFree: true }
        ]
      }))
      return {
        accountId: args.accountId,
        notMaybe: { 'b-ics': { type: 'serverFail', description: 'No CalDAV' } }
      }
    })
    renderView(server)

    await userEvent.click(await screen.findByRole('button', { name: 'Maybe' }))

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Event reply was sent unsuccessfully!'
    )
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'No' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
    })
    jest.restoreAllMocks()
  })

  it('tells the event was canceled and drops the answers', async () => {
    const server = makeServer(INVITATION)
    server.handlers.set('CalendarEvent/maybe', args => {
      // tmail-backend reports the refused answer as given
      server.handlers.set('CalendarEventAttendance/get', attendanceArgs => ({
        accountId: attendanceArgs.accountId,
        list: [
          {
            blobId: 'b-ics',
            eventAttendanceStatus: 'tentativelyAccepted',
            isFree: true
          }
        ]
      }))
      return {
        accountId: args.accountId,
        notMaybe: {
          'b-ics': {
            type: 'eventCancelled',
            description: 'The event you reply to has been cancelled'
          }
        }
      }
    })
    renderView(server)

    await userEvent.click(await screen.findByRole('button', { name: 'Maybe' }))

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'This event was canceled'
    )
    expect(screen.getByTestId('calendar-event-canceled')).toHaveTextContent(
      'This event was canceled'
    )
    expect(screen.queryByRole('group', { name: 'Attending?' })).toBe(null)
    expect(screen.queryByRole('button', { name: 'Maybe' })).toBe(null)
    expect(server.callsOf('CalendarEventAttendance/get')).toHaveLength(1)
  })

  it('moves the focus to the warning when the answer it held goes away', async () => {
    const server = makeServer(INVITATION)
    server.handlers.set('CalendarEvent/accept', args => ({
      accountId: args.accountId,
      notAccepted: { 'b-ics': { type: 'eventCancelled' } }
    }))
    renderView(server)

    const yes = await screen.findByRole('button', { name: 'Yes' })
    yes.focus()
    await userEvent.keyboard('{Enter}')

    const warning = await screen.findByTestId('calendar-event-canceled')
    await waitFor(() => {
      expect(warning).toHaveFocus()
    })
  })

  it('offers only Yes on a counter proposal, which accepts it', async () => {
    const server = makeServer({ ...INVITATION, method: 'COUNTER' })
    server.handlers.set('CalendarEventCounter/accept', args => ({
      accountId: args.accountId,
      accepted: ['b-ics']
    }))
    renderView(server)

    expect(
      await screen.findByTestId('calendar-event-banner')
    ).toHaveTextContent('An attendee has proposed changes to the event')
    expect(screen.queryByRole('button', { name: 'No' })).toBe(null)
    expect(screen.queryByRole('button', { name: 'Maybe' })).toBe(null)
    expect(
      screen.getByRole('button', { name: 'Mail to attendees' })
    ).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }))

    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'You accepted the proposed time for this meeting'
    )
    expect(server.callsOf('CalendarEventCounter/accept')).toEqual([
      { accountId: 'account-alice', blobIds: ['b-ics'] }
    ])
  })

  it('shows the card when the server cannot tell the answer', async () => {
    renderView(makeServer(INVITATION, { attendance: null }))

    expect(await screen.findByRole('button', { name: 'Yes' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
  })

  it('offers no answer on a cancellation', async () => {
    renderView(makeServer({ ...INVITATION, method: 'CANCEL' }))

    expect(
      await screen.findByTestId('calendar-event-banner')
    ).toHaveTextContent('Olivia has canceled a meeting')
    expect(screen.queryByRole('group', { name: 'Attending?' })).toBe(null)
    expect(
      screen.getByRole('button', { name: 'Mail to attendees' })
    ).toBeVisible()
  })

  it('warns a user who is not invited', async () => {
    renderView(
      makeServer({
        ...INVITATION,
        participants: [{ name: 'Carol', mailto: 'carol@example.com' }]
      })
    )

    expect(
      await screen.findByTestId('calendar-event-not-invited')
    ).toHaveTextContent('You are not invited to this event.')
    expect(screen.queryByRole('group', { name: 'Attending?' })).toBe(null)
  })

  it.each([
    ['plain text', 'Join online meeting<https://join.skype.com/x>'],
    ['HTML', '<p>Join online meeting<https://join.skype.com/x></p>']
  ])(
    'shows the meeting link Outlook writes in angle brackets, in %s (tf#3347)',
    async (_, description) => {
      renderView(makeServer({ ...INVITATION, description }))

      const text = await screen.findByTestId('calendar-event-description')
      expect(text).toHaveTextContent(
        'Join online meeting<https://join.skype.com/x>'
      )
      expect(
        within(text).getByRole('link', { name: 'https://join.skype.com/x' })
      ).toHaveAttribute('href', 'https://join.skype.com/x')
    }
  )

  it('leaves out the video conference block of the old marker (tf#4819)', async () => {
    const marker =
      '-::~:~::~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~::~:~::-'
    renderView(
      makeServer({
        ...INVITATION,
        description: `Agenda: roadmap\n\n${marker}\nVisio: https://meet.example.com/x\n\nPlease do not edit this section.\n${marker}`
      })
    )

    const text = await screen.findByTestId('calendar-event-description')
    expect(text).toHaveTextContent(/^Description\s*Agenda: roadmap$/)
  })

  it('tells an update of one occurrence of a recurring event', async () => {
    const server = makeServer({
      ...INVITATION,
      title: 'Weekly sync (moved once)',
      method: 'REQUEST',
      sequence: 1,
      utcStart: '2026-11-03T10:00:00Z',
      utcEnd: '2026-11-03T11:00:00Z',
      timeZone: 'Europe/Paris',
      recurrenceRules: []
    })
    server.blobs.set(
      'b-ics',
      [
        'BEGIN:VCALENDAR',
        'METHOD:REQUEST',
        'BEGIN:VEVENT',
        'UID:weekly-sync',
        'RECURRENCE-ID;TZID=Europe/Paris:20261103T090000',
        'DTSTART;TZID=Europe/Paris:20261103T110000',
        'END:VEVENT',
        'END:VCALENDAR'
      ].join('\r\n')
    )
    renderView(server)

    const occurrence = await screen.findByTestId('calendar-event-occurrence')
    // 09:00 in Paris, in the UTC of the tests
    expect(occurrence).toHaveTextContent(
      'This occurrence only (originally Tuesday, November 3, 2026 at 8:00 AM)'
    )
    expect(screen.queryByTestId('calendar-event-recurrence')).toBe(null)
  })

  it('says nothing of an occurrence for a one-off event', async () => {
    const server = makeServer({ ...INVITATION, recurrenceRules: [] })
    server.blobs.set(
      'b-ics',
      'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:weekly-sync\r\nEND:VEVENT\r\nEND:VCALENDAR'
    )
    renderView(server)

    expect(await screen.findByTestId('calendar-event-card')).toBeVisible()
    expect(screen.queryByTestId('calendar-event-occurrence')).toBe(null)
  })

  it('takes a recurring event for the whole series', async () => {
    const server = makeServer(INVITATION)
    server.blobs.set(
      'b-ics',
      'BEGIN:VEVENT\r\nRECURRENCE-ID:20261012T080000Z\r\nEND:VEVENT'
    )
    renderView(server)

    expect(await screen.findByTestId('calendar-event-recurrence')).toBeVisible()
    expect(screen.queryByTestId('calendar-event-occurrence')).toBe(null)
  })

  it('reads the recurrence id the server gives', async () => {
    renderView(
      makeServer({
        ...INVITATION,
        recurrenceRules: [],
        recurrenceId: '20261012T080000Z'
      })
    )

    expect(
      await screen.findByTestId('calendar-event-occurrence')
    ).toHaveTextContent(
      'This occurrence only (originally Monday, October 12, 2026 at 8:00 AM)'
    )
  })

  it('reads no event without the capability', async () => {
    const server = makeServer(INVITATION, { capability: null })
    renderView(server)

    expect(await screen.findByTestId('email-view-subject')).toBeVisible()
    await waitFor(() => {
      expect(server.calledMethods()).toContain('Email/get')
    })
    expect(screen.queryByTestId('calendar-event-card')).toBe(null)
    expect(server.callsOf('CalendarEvent/parse')).toEqual([])
  })
})
