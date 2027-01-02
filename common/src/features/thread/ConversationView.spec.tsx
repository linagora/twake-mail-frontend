import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import {
  FAKE_ACCOUNT_ID,
  FAKE_USERNAME,
  makeDefaultMailboxes,
  makeEmailWithBody,
  makeFakeJmapServer,
  makeMailbox,
  makeTeamMailboxes,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeLabels
} from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'
import { AIBOT_CAPABILITY } from '@common/features/scribe/scribe'
import { AI_LABEL_CATEGORIZATION_KEY } from '@common/features/settings/serverSettings'
import { NEEDS_ACTION } from '@common/features/email/keywords'
import { ComposerProvider } from '@common/features/composer/ComposerProvider'
import { LabelActionsProvider } from '@common/features/labels/LabelActionsProvider'
import { TeamMailboxEmbedProvider } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import { TeamMailboxPane } from '@common/layout/TeamMailboxPane'

import { ConversationView } from './ConversationView'
import {
  CONVERSATION_PAGE_SIZE,
  MAX_EXPANDED_UNREAD
} from './conversationWindow'
import { patchConversation } from './patchConversation'
import { conversationKeys, type ConversationData } from './queries'

const THREAD = 'thread-1'

function makeServer(
  capabilities: Record<string, unknown> = {}
): FakeJmapServer {
  const email = (
    id: string,
    day: number,
    overrides: Parameters<typeof makeEmailWithBody>[0] = { id }
  ): ReturnType<typeof makeEmailWithBody> =>
    makeEmailWithBody(
      {
        threadId: THREAD,
        subject: 'Project kick-off',
        preview: `Preview ${id}`,
        receivedAt: `2026-10-0${day}T08:00:00Z`,
        keywords: { $seen: true },
        ...overrides,
        id
      },
      { text: `Body of ${id}` }
    )
  return makeFakeJmapServer({
    capabilities,
    emails: [
      email('a', 1, {
        id: 'a',
        from: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
      }),
      email('b', 2, {
        id: 'b',
        keywords: {},
        from: [{ name: 'Carol', email: 'carol@example.com' }]
      }),
      email('c', 3, {
        id: 'c',
        subject: 'Re: Project kick-off',
        from: [{ name: 'Dan', email: 'dan@example.com' }]
      }),
      // The copy in Sent of an email the user sent to themselves
      email('own', 4, {
        id: 'own',
        mailboxIds: { 'mailbox-sent': true },
        from: [{ name: null, email: FAKE_USERNAME }],
        to: [{ name: null, email: FAKE_USERNAME }]
      })
    ]
  })
}

async function renderConversation(
  server: FakeJmapServer,
  { emailId = 'c', fromList = false } = {}
): Promise<ReturnType<typeof renderWithProviders>> {
  const result = renderWithProviders(
    <ConversationView
      threadId={THREAD}
      emailId={emailId}
      fromList={fromList}
      onBack={jest.fn()}
    />,
    { withJmapSession: true, jmapServer: server }
  )
  await screen.findByRole('list', { name: 'Messages of the conversation' })
  return result
}

/** The header of a message, a button expanding or collapsing it */
function toggle(name: RegExp): HTMLElement {
  const found = screen
    .getAllByTestId('conversation-message-toggle')
    .filter(element => name.test(element.textContent))
  const [first, ...others] = found
  if (first === undefined || others.length > 0) {
    throw new Error(`${found.length} toggles match ${name}`)
  }
  return first
}

/** A message of the conversation, named by its sender */
function messageOf(name: RegExp): HTMLElement {
  const message = toggle(name).closest('li')
  if (message === null) throw new Error(`no message for ${name.source}`)
  return message
}

/** The actions of the whole conversation, beside the back button */
function conversationActions(): HTMLElement {
  return screen.getByRole('toolbar', { name: 'Conversation actions' })
}

/** Opens the "More" menu of the toolbar, with the actions on every message */
async function openConversationMenu(): Promise<HTMLElement> {
  await userEvent.click(
    within(conversationActions()).getByRole('button', { name: 'More' })
  )
  return screen.getByTestId('conversation-menu')
}

/** The actions of an expanded message, named by its sender and date */
function messageActions(name: RegExp): HTMLElement {
  return screen.getByRole('group', {
    name: new RegExp(`^Actions on the message from ${name.source}`)
  })
}

describe('ConversationView', () => {
  it('scrolls its messages between its bars, 16 px inside the sides, in the pane of a team mailbox', async () => {
    renderWithProviders(
      <TeamMailboxPane>
        <ConversationView threadId={THREAD} emailId="c" onBack={jest.fn()} />
      </TeamMailboxPane>,
      { withJmapSession: true, jmapServer: makeServer() }
    )
    const replyActions = await screen.findByTestId('email-reply-actions')
    const [toolbar, scroller, replyBar] = Array.from(
      screen.getByTestId('conversation-view').children
    )
    expect(toolbar).toBe(screen.getByTestId('conversation-toolbar'))
    expect(scroller).toHaveStyle({ marginLeft: '16px', marginRight: '16px' })
    expect(scroller).toContainElement(
      screen.getByRole('list', { name: 'Messages of the conversation' })
    )
    expect(scroller).not.toContainElement(replyActions)
    expect(replyBar).toContainElement(replyActions)
  })

  it('shows the messages of the thread, unread and last ones expanded', async () => {
    await renderConversation(makeServer())

    expect(screen.getByText('3 messages')).toBeVisible()
    expect(screen.getAllByTestId('conversation-message')).toHaveLength(3)
    expect(toggle(/Bob Dupont/)).toHaveAttribute('aria-expanded', 'false')
    expect(toggle(/Carol/)).toHaveAttribute('aria-expanded', 'true')
    expect(toggle(/Dan/)).toHaveAttribute('aria-expanded', 'true')
    expect(within(toggle(/Bob Dupont/)).getByText('Preview a')).toBeVisible()
  })

  describe('backend warnings', () => {
    function makeWarnedServer(): FakeJmapServer {
      const server = makeServer()
      const message = server.emails.find(email => email.id === 'c')
      if (message === undefined) throw new Error('no message c')
      message.headers = {
        'X-TWP-Message': ['level:error code:virus', 'level:info Plain text']
      }
      return server
    }

    it('shows the banners in the expanded message that has them, with the badge', async () => {
      await renderConversation(makeWarnedServer())

      const banners = await screen.findAllByTestId(/^twp-warning-\d$/)
      expect(banners).toHaveLength(2)
      expect(banners[0]).toHaveTextContent('This email is having virus')
      expect(banners[1]).toHaveTextContent('Plain text')
      expect(
        await screen.findAllByTestId('conversation-message-danger-badge')
      ).toHaveLength(1)
    })

    it('warns of a suspicious sender in the expanded message with X-Suspicious-DisplayName', async () => {
      const server = makeServer()
      const message = server.emails.find(email => email.id === 'c')
      if (message === undefined) throw new Error('no message c')
      message.headers = { 'X-Suspicious-DisplayName': 'true' }
      await renderConversation(server)

      const banner = await screen.findByTestId('twp-warning-0')
      expect(banner).toHaveTextContent(
        'This email is from an external sender imitating known users'
      )
      expect(screen.getAllByTestId(/^twp-warning-\d$/)).toHaveLength(1)
    })

    it('keeps a collapsed message plain, without banner nor badge', async () => {
      await renderConversation(makeServer())

      expect(screen.queryByTestId('twp-warnings')).toBeNull()
      expect(
        screen.queryByTestId('conversation-message-danger-badge')
      ).toBeNull()
    })

    it('dismisses one banner of a message with its keyword', async () => {
      const server = makeWarnedServer()
      await renderConversation(server)

      await userEvent.click(await screen.findByTestId('twp-warning-dismiss-1'))

      await waitFor(() => {
        expect(
          server.emails.find(email => email.id === 'c')?.keywords
        ).toHaveProperty('twp-warning-dismissed-1', true)
      })
      expect(screen.queryByTestId('twp-warning-1')).toBeNull()
      expect(screen.getByTestId('twp-warning-0')).toBeInTheDocument()
    })
  })

  describe('the message it opens on', () => {
    let scrollIntoView: jest.SpyInstance

    beforeEach(() => {
      scrollIntoView = jest.spyOn(Element.prototype, 'scrollIntoView')
      mockViewport({ width: 1400 })
    })

    afterEach(() => {
      scrollIntoView.mockRestore()
      resetViewport()
    })

    it('is the email opened from a search result or a link, focused and scrolled to', async () => {
      await renderConversation(makeServer(), { emailId: 'b' })

      expect(toggle(/Carol/)).toHaveFocus()
      expect(scrollIntoView).toHaveBeenCalledWith({
        block: 'start',
        behavior: 'instant'
      })
      expect(scrollIntoView.mock.contexts[0]).toBe(toggle(/Carol/))
    })

    it('keeps the subject in view, not scrolled past, when it is the first message', async () => {
      await renderConversation(makeServer(), { emailId: 'a' })

      expect(toggle(/Bob Dupont/)).toHaveFocus()
      expect(toggle(/Bob Dupont/)).toHaveAttribute('aria-expanded', 'true')
      expect(scrollIntoView).toHaveBeenCalledWith({
        block: 'nearest',
        behavior: 'instant'
      })
      for (const context of scrollIntoView.mock.contexts) {
        expect(context).toBe(screen.getByTestId('conversation-subject'))
      }
    })

    it('is the first unread message from a list', async () => {
      await renderConversation(makeServer(), { fromList: true })

      expect(toggle(/Carol/)).toHaveFocus()
    })

    it('is the latest message from a list when all are read', async () => {
      const server = makeServer()
      const unread = server.emails.find(email => email.id === 'b')
      if (unread) unread.keywords = { $seen: true }
      await renderConversation(server, { fromList: true })

      expect(toggle(/Dan/)).toHaveFocus()
    })

    it('is described by the subject and count of the conversation, until the focus leaves', async () => {
      const user = userEvent.setup()
      await renderConversation(makeServer())

      const target = toggle(/Dan/)
      expect(target).toHaveAccessibleDescription(
        expect.stringContaining('3 messages')
      )
      expect(target).toHaveAccessibleDescription(
        expect.stringContaining('Re: Project kick-off')
      )
      await user.tab()
      expect(target).not.toHaveAttribute('aria-describedby')
    })

    it('is described by the subject and count only, not the labels of the conversation', async () => {
      const server = makeServer(FAKE_LINAGORA_CAPABILITIES)
      installFakeLabels(server, [
        { id: 'l1', displayName: 'Work', keyword: 'work', color: null }
      ])
      for (const email of server.emails) {
        email.keywords = { ...email.keywords, work: true }
      }
      renderWithProviders(
        <LabelActionsProvider>
          <ConversationView threadId={THREAD} emailId="c" onBack={jest.fn()} />
        </LabelActionsProvider>,
        { withJmapSession: true, jmapServer: server }
      )
      await screen.findByRole('list', { name: 'Messages of the conversation' })

      const description = toggle(/Dan/).getAttribute('aria-describedby') ?? ''
      const text = description
        .split(' ')
        .map(id => document.getElementById(id)?.textContent ?? '')
        .join(' ')
      expect(text).toContain('Re: Project kick-off')
      expect(text).toContain('3 messages')
      expect(text).not.toContain('Work')
    })

    it.each([false, true])(
      'scrolls at once, never smoothly, whatever the motion preference (reduced: %s)',
      async reducedMotion => {
        mockViewport({ width: 1400, reducedMotion })
        await renderConversation(makeServer())

        expect(scrollIntoView).toHaveBeenCalled()
        for (const [options] of scrollIntoView.mock.calls) {
          expect(options).toEqual({ block: 'start', behavior: 'instant' })
        }
      }
    )

    it('does not move the focus nor scroll when a message arrives, expands or collapses', async () => {
      const user = userEvent.setup()
      const server = makeServer()
      const { queryClient } = await renderConversation(server)
      await user.click(toggle(/Dan/))
      await user.click(toggle(/Dan/))
      const calls = scrollIntoView.mock.calls.length

      const reply = makeEmailWithBody(
        {
          id: 'd',
          threadId: THREAD,
          subject: 'Re: Project kick-off',
          preview: 'reply thread detail',
          receivedAt: '2026-10-05T08:00:00Z',
          keywords: { $seen: true },
          from: [{ name: 'Erin', email: 'erin@example.com' }]
        },
        { text: 'reply thread detail' }
      )
      server.addEmail(reply)
      act(() => {
        queryClient.setQueryData<ConversationData>(
          conversationKeys.detail(FAKE_ACCOUNT_ID, THREAD),
          data =>
            data
              ? patchConversation(data, THREAD, {
                  changed: [reply],
                  destroyed: [],
                  newStates: new Map()
                })
              : data
        )
      })
      await screen.findByRole('button', { name: /Erin/ })

      expect(scrollIntoView).toHaveBeenCalledTimes(calls)
      expect(toggle(/Dan/)).toHaveFocus()
    })
  })

  it('keeps the unread copy it shows of a mail delivered several times, expanded once read (#1390)', async () => {
    const server = makeServer()
    const bob = server.emails.find(email => email.id === 'a')
    if (bob === undefined) throw new Error('No email a')
    bob.messageId = ['news@example.com']
    server.emails.push({
      ...bob,
      id: 'a2',
      mailboxIds: { ...bob.mailboxIds },
      keywords: {}
    })
    const { queryClient } = await renderConversation(server)

    await waitFor(() => {
      const copy = queryClient
        .getQueryData<ConversationData>(
          conversationKeys.detail(FAKE_ACCOUNT_ID, THREAD)
        )
        ?.emails.find(email => email.id === 'a2')
      expect(copy?.keywords).toEqual({ $seen: true })
    })
    expect(toggle(/Bob/)).toHaveAttribute('aria-expanded', 'true')
  })

  it('shows a message unread while a hidden copy of it is (#1390)', async () => {
    const server = makeServer()
    const bob = server.emails.find(email => email.id === 'a')
    if (bob === undefined) throw new Error('No email a')
    bob.messageId = ['news@example.com']
    const copy = {
      ...bob,
      id: 'a2',
      mailboxIds: { ...bob.mailboxIds },
      keywords: { ...bob.keywords }
    }
    server.emails.push(copy)
    const { queryClient } = await renderConversation(server)
    expect(
      within(messageOf(/Bob/)).queryByTestId('conversation-message-unread')
    ).toBe(null)

    // Another client marks the hidden copy unread
    act(() => {
      queryClient.setQueryData<ConversationData>(
        conversationKeys.detail(FAKE_ACCOUNT_ID, THREAD),
        data =>
          data
            ? patchConversation(data, THREAD, {
                changed: [{ ...copy, keywords: {} }],
                destroyed: [],
                newStates: new Map()
              })
            : data
      )
    })

    expect(
      await within(messageOf(/Bob/)).findByTestId('conversation-message-unread')
    ).toBeVisible()
  })

  it('marks the unread message read once expanded', async () => {
    const server = makeServer()
    await renderConversation(server)

    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'b')?.keywords).toEqual({
        $seen: true
      })
    })
  })

  describe('a conversation an outside sender filled with unread replies (#1446)', () => {
    const COUNT = 500

    function makeLongServer(isSeen = false): FakeJmapServer {
      return makeFakeJmapServer({
        emails: Array.from({ length: COUNT }, (_, index) =>
          makeEmailWithBody(
            {
              id: `m${index}`,
              threadId: THREAD,
              subject: 'Flood',
              preview: `Preview m${index}`,
              receivedAt: new Date(
                Date.UTC(2026, 9, 1) + index * 60_000
              ).toISOString(),
              keywords: isSeen ? { $seen: true } : {},
              from: [{ name: `Sender ${index}`, email: 'spam@example.com' }]
            },
            { text: `Body of m${index}` }
          )
        )
      })
    }

    /** The bodies asked: one `Email/get` of body values per message */
    function bodyRequests(server: FakeJmapServer): number {
      return server.requests.flatMap(request =>
        request.methodCalls.filter(
          ([name, args]) =>
            name === 'Email/get' && args.fetchHTMLBodyValues === true
        )
      ).length
    }

    it(`mounts a window of it, loads and reads ${MAX_EXPANDED_UNREAD} unread bodies and the last one`, async () => {
      const server = makeLongServer()
      await renderConversation(server, { emailId: 'm0', fromList: true })

      expect(screen.getByText(`${COUNT} messages`)).toBeInTheDocument()
      expect(screen.getAllByTestId('conversation-message')).toHaveLength(
        MAX_EXPANDED_UNREAD + CONVERSATION_PAGE_SIZE
      )
      const expanded = screen
        .getAllByTestId('conversation-message-toggle')
        .filter(toggle => toggle.getAttribute('aria-expanded') === 'true')
      expect(expanded).toHaveLength(MAX_EXPANDED_UNREAD + 1)
      expect(
        screen.getByRole('button', {
          name: `${COUNT - MAX_EXPANDED_UNREAD - CONVERSATION_PAGE_SIZE} more messages`
        })
      ).toBeVisible()
      await waitFor(() => {
        expect(
          server.emails.filter(email => email.keywords.$seen === true)
        ).toHaveLength(MAX_EXPANDED_UNREAD + 1)
      })
      expect(bodyRequests(server)).toBeLessThanOrEqual(MAX_EXPANDED_UNREAD + 1)
    })

    it('shows a page more of its messages at a time, the first of them focused', async () => {
      const user = userEvent.setup()
      await renderConversation(makeLongServer(true), { emailId: 'm0' })
      const hidden = COUNT - 1 - CONVERSATION_PAGE_SIZE

      await user.click(
        screen.getByRole('button', { name: `${hidden} more messages` })
      )

      expect(screen.getAllByTestId('conversation-message')).toHaveLength(
        1 + 2 * CONVERSATION_PAGE_SIZE
      )
      expect(
        screen.getByRole('button', {
          name: `${hidden - CONVERSATION_PAGE_SIZE} more messages`
        })
      ).toBeVisible()
      const firstRevealed = COUNT - 2 * CONVERSATION_PAGE_SIZE
      expect(toggle(new RegExp(`Sender ${firstRevealed}(?!\\d)`))).toHaveFocus()
      expect(
        toggle(new RegExp(`Sender ${firstRevealed}(?!\\d)`))
      ).toHaveAttribute('aria-expanded', 'false')
    })

    it('mounts a window of it, not all its messages, once the folders load after a failure', async () => {
      const server = makeLongServer(true)
      server.methodErrors.set('Mailbox/get', 'serverFail')
      const { queryClient } = await renderConversation(server, {
        emailId: 'm0'
      })
      expect(screen.getAllByTestId('conversation-message')).toHaveLength(1)

      server.methodErrors.delete('Mailbox/get')
      await act(async () => {
        await queryClient.refetchQueries({ queryKey: ['mailbox'] })
      })

      await waitFor(() => {
        expect(screen.getAllByTestId('conversation-message')).toHaveLength(
          1 + CONVERSATION_PAGE_SIZE
        )
      })
      expect(
        screen.getByRole('button', {
          name: `${COUNT - 1 - CONVERSATION_PAGE_SIZE} more messages`
        })
      ).toBeVisible()
      expect(screen.getByTestId('conversation-announcement')).toHaveTextContent(
        ''
      )
    })
  })

  it('offers Unsubscribe on the message that has a link, and only there', async () => {
    const server = makeServer()
    const message = server.emails.find(email => email.id === 'c')
    if (message) {
      message.headers = { 'List-Unsubscribe': '<https://example.com/u?id=1>' }
    }
    const open = jest.spyOn(window, 'open').mockReturnValue(null)
    await renderConversation(server)

    const links = await screen.findAllByTestId('email-unsubscribe-link')
    expect(links).toHaveLength(1)
    const [link] = links
    if (!link) throw new Error('No Unsubscribe link')
    await userEvent.click(link)
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Unsubscribe'
      })
    )

    expect(open).toHaveBeenCalledWith(
      'https://example.com/u?id=1',
      '_blank',
      'noopener,noreferrer'
    )
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'c')?.keywords).toEqual({
        $seen: true,
        $unsubscribe: true
      })
    })
    open.mockRestore()
  })

  it('expands a collapsed message, its body loaded', async () => {
    await renderConversation(makeServer())

    await userEvent.click(toggle(/Bob Dupont/))

    expect(toggle(/Bob Dupont/)).toHaveAttribute('aria-expanded', 'true')
    expect(
      await screen.findByRole('region', { name: /Bob Dupont/ })
    ).toBeVisible()
  })

  it('stars the whole conversation in one request', async () => {
    const server = makeServer()
    await renderConversation(server)
    const before = server.requests.length

    await userEvent.click(
      within(await openConversationMenu()).getByRole('menuitem', {
        name: 'Mark as starred'
      })
    )

    expect(
      within(await openConversationMenu()).getByRole('menuitem', {
        name: 'Unstar'
      })
    ).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      const sets = server.requests
        .slice(before)
        .flatMap(request => request.methodCalls)
        .filter(
          ([name, args]) =>
            name === 'Email/set' && JSON.stringify(args).includes('$flagged')
        )
      expect(sets).toHaveLength(1)
      expect(Object.keys(sets[0]?.[1].update ?? {}).sort()).toEqual([
        'a',
        'b',
        'c'
      ])
    })
  })

  it('leaves out its messages in Trash, and moves the others only', async () => {
    const server = makeServer()
    server.updateEmail('a', { mailboxIds: { 'mailbox-trash': true } })
    await renderConversation(server)
    expect(screen.getAllByTestId('conversation-message-toggle')).toHaveLength(2)
    const before = server.requests.length

    await userEvent.click(
      within(await openConversationMenu()).getByRole('menuitem', {
        name: 'Mark as spam'
      })
    )

    await waitFor(() => {
      const updated = server.requests
        .slice(before)
        .flatMap(request => request.methodCalls)
        .filter(([name]) => name === 'Email/set')
        .flatMap(([, args]) => Object.keys(args.update ?? {}))
      expect(updated.sort()).toEqual(['b', 'c'])
    })
    expect(server.emails.find(email => email.id === 'a')?.mailboxIds).toEqual({
      'mailbox-trash': true
    })
  })

  describe('a conversation mixing a team email and a personal reply', () => {
    function makeMixedServer(): FakeJmapServer {
      return makeFakeJmapServer({
        mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()],
        emails: [
          makeEmailWithBody(
            {
              id: 'team-mail',
              threadId: THREAD,
              subject: 'Team question',
              receivedAt: '2026-10-01T08:00:00Z',
              keywords: { $seen: true },
              mailboxIds: { 'team-inbox': true },
              from: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
            },
            { text: 'Body of the team mail' }
          ),
          // The reply sent from the personal address, in the personal Sent
          makeEmailWithBody(
            {
              id: 'personal-reply',
              threadId: THREAD,
              subject: 'Re: Team question',
              receivedAt: '2026-10-02T08:00:00Z',
              keywords: { $seen: true },
              mailboxIds: { 'mailbox-sent': true },
              from: [{ name: 'Me Myself', email: FAKE_USERNAME }],
              to: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
            },
            { text: 'Body of the personal reply' }
          )
        ]
      })
    }

    it('shows only the messages of the team mailbox in its facade', async () => {
      renderWithProviders(
        <TeamMailboxEmbedProvider rootId="team">
          <ConversationView
            threadId={THREAD}
            emailId="team-mail"
            mailboxId="team-inbox"
            onBack={jest.fn()}
          />
        </TeamMailboxEmbedProvider>,
        { withJmapSession: true, jmapServer: makeMixedServer() }
      )

      const list = await screen.findByRole('list', {
        name: 'Messages of the conversation'
      })
      expect(within(list).getAllByRole('listitem')).toHaveLength(1)
      expect(toggle(/Bob Dupont/)).toBeInTheDocument()
      expect(screen.queryByText(/Me Myself/)).toBe(null)
      expect(screen.queryByText('Body of the personal reply')).toBe(null)
    })

    it('shows the personal reply too in the webmail', async () => {
      renderWithProviders(
        <ConversationView
          threadId={THREAD}
          emailId="team-mail"
          mailboxId="team-inbox"
          onBack={jest.fn()}
        />,
        { withJmapSession: true, jmapServer: makeMixedServer() }
      )

      const list = await screen.findByRole('list', {
        name: 'Messages of the conversation'
      })
      expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    })
  })

  it('offers neither Archive nor Spam in a team mailbox, its Trash being the team one', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        ...makeDefaultMailboxes(),
        makeMailbox({
          id: 'mailbox-archive',
          name: 'Archive',
          role: 'archive'
        }),
        ...makeTeamMailboxes()
      ],
      emails: [
        makeEmailWithBody(
          {
            id: 'c',
            threadId: THREAD,
            subject: 'Team mail',
            keywords: { $seen: true },
            mailboxIds: { 'team-inbox': true }
          },
          { text: 'Body of c' }
        )
      ]
    })
    renderWithProviders(
      <ConversationView
        threadId={THREAD}
        emailId="c"
        mailboxId="team-inbox"
        onBack={jest.fn()}
      />,
      { withJmapSession: true, jmapServer: server }
    )
    await screen.findByRole('list', { name: 'Messages of the conversation' })

    const menu = await openConversationMenu()
    expect(
      within(menu).queryByRole('menuitem', {
        name: 'Archive'
      })
    ).toBe(null)
    expect(
      within(menu).queryByRole('menuitem', {
        name: 'Mark as spam'
      })
    ).toBe(null)
    await userEvent.click(
      within(menu).getByRole('menuitem', {
        name: 'Move to trash'
      })
    )

    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'c')?.mailboxIds).toEqual(
        { 'team-trash': true }
      )
    })
  })

  describe('shown from Trash or Spam', () => {
    function renderFrom(
      mailboxId: string,
      onBack: () => void = jest.fn()
    ): FakeJmapServer {
      const server = makeServer()
      for (const email of server.emails) {
        if (email.id === 'a' || email.id === 'b') {
          email.mailboxIds = { [mailboxId]: true }
        }
      }
      renderWithProviders(
        <ConversationView
          threadId={THREAD}
          emailId="b"
          mailboxId={mailboxId}
          onBack={onBack}
        />,
        { withJmapSession: true, jmapServer: server }
      )
      return server
    }

    it('deletes it permanently from Trash, once confirmed, and goes back', async () => {
      const onBack = jest.fn()
      const server = renderFrom('mailbox-trash', onBack)
      await screen.findByRole('list', { name: 'Messages of the conversation' })

      const menu = await openConversationMenu()
      expect(
        within(menu).queryByRole('menuitem', {
          name: 'Move to trash'
        })
      ).toBe(null)
      await userEvent.click(
        within(menu).getByRole('menuitem', {
          name: 'Delete the conversation permanently'
        })
      )
      const dialog = await screen.findByRole('dialog')
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Delete' })
      )

      await waitFor(() => {
        expect(server.emails.map(email => email.id).sort()).toEqual([
          'c',
          'own'
        ])
      })
      await waitFor(() => {
        expect(onBack).toHaveBeenCalled()
      })
    })

    it('offers "Not spam" in Spam, not "Mark as spam"', async () => {
      const server = renderFrom('mailbox-spam')
      await screen.findByRole('list', { name: 'Messages of the conversation' })

      const menu = await openConversationMenu()
      expect(
        within(menu).queryByRole('menuitem', {
          name: 'Mark as spam'
        })
      ).toBe(null)
      expect(
        within(menu).getByRole('menuitem', {
          name: 'Delete the conversation permanently'
        })
      ).toBeVisible()
      await userEvent.click(
        within(menu).getByRole('menuitem', {
          name: 'Remove the conversation from spam'
        })
      )

      await waitFor(() => {
        expect(
          server.emails.find(email => email.id === 'a')?.mailboxIds
        ).toEqual({ 'mailbox-inbox': true })
      })
    })
  })

  it('adds a reply arriving while it is open, collapsed, and announces it', async () => {
    const server = makeServer()
    const { queryClient } = await renderConversation(server)
    // The unread message marked read: nothing in flight
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'b')?.keywords).toEqual({
        $seen: true
      })
    })

    const reply = makeEmailWithBody(
      {
        id: 'd',
        threadId: THREAD,
        subject: 'Re: Project kick-off',
        preview: 'reply thread detail',
        receivedAt: '2026-10-05T08:00:00Z',
        keywords: { $seen: true },
        from: [{ name: 'Erin', email: 'erin@example.com' }]
      },
      { text: 'reply thread detail' }
    )
    server.addEmail(reply)
    act(() => {
      queryClient.setQueryData<ConversationData>(
        conversationKeys.detail(FAKE_ACCOUNT_ID, THREAD),
        data =>
          data
            ? patchConversation(data, THREAD, {
                changed: [reply],
                destroyed: [],
                newStates: new Map()
              })
            : data
      )
    })

    expect(await screen.findByRole('button', { name: /Erin/ })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
    expect(
      within(toggle(/Erin/)).getByText('reply thread detail')
    ).toBeVisible()
    expect(screen.getByText('4 messages')).toBeVisible()
    expect(screen.getByTestId('conversation-announcement')).toHaveTextContent(
      'New message from Erin'
    )
  })

  it('adds a reply the user sent without announcing it', async () => {
    const server = makeServer()
    const { queryClient } = await renderConversation(server)
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'b')?.keywords).toEqual({
        $seen: true
      })
    })

    const sent = makeEmailWithBody(
      {
        id: 'd',
        threadId: THREAD,
        subject: 'Re: Project kick-off',
        preview: 'my own reply',
        receivedAt: '2026-10-05T08:00:00Z',
        keywords: { $seen: true },
        mailboxIds: { 'mailbox-sent': true },
        from: [{ name: null, email: FAKE_USERNAME }],
        to: [{ name: 'Dan', email: 'dan@example.com' }]
      },
      { text: 'my own reply' }
    )
    server.addEmail(sent)
    act(() => {
      queryClient.setQueryData<ConversationData>(
        conversationKeys.detail(FAKE_ACCOUNT_ID, THREAD),
        data =>
          data
            ? patchConversation(data, THREAD, {
                changed: [sent],
                destroyed: [],
                newStates: new Map()
              })
            : data
      )
    })

    expect(await screen.findByText('4 messages')).toBeVisible()
    expect(
      screen.getByTestId('conversation-announcement')
    ).toBeEmptyDOMElement()
  })

  it('marks the conversation unread, collapsed, and leaves it unread', async () => {
    const server = makeServer()
    await renderConversation(server)
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'b')?.keywords).toEqual({
        $seen: true
      })
    })

    // Read, its sender and preview are Regular; unread, Semi Bold, as a row
    // of the list
    const bob = (): HTMLElement =>
      within(toggle(/Bob Dupont/)).getByText('Bob Dupont')
    const bobPreview = (): HTMLElement =>
      within(toggle(/Bob Dupont/)).getByTestId('conversation-message-preview')
    expect(bob()).toHaveStyle({ fontWeight: 400 })
    expect(bobPreview()).toHaveStyle({ fontWeight: 400 })

    await userEvent.click(
      within(await openConversationMenu()).getByRole('menuitem', {
        name: 'Mark as unread'
      })
    )

    expect(toggle(/Dan/)).toHaveAttribute('aria-expanded', 'false')
    expect(bob()).toHaveStyle({ fontWeight: 600 })
    expect(bobPreview()).toHaveStyle({ fontWeight: 600 })
    await waitFor(() => {
      expect(
        server.emails
          .filter(email => ['a', 'b', 'c'].includes(email.id))
          .map(email => email.keywords)
      ).toEqual([{}, {}, {}])
    })
    expect(
      within(await openConversationMenu()).getByRole('menuitem', {
        name: 'Mark as read'
      })
    ).toBeVisible()
  })
})

describe('ConversationView, an expanded message', () => {
  /** The emails of the thread, after the unread one was marked read */
  async function renderRead(server: FakeJmapServer): Promise<void> {
    await renderConversation(server)
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'b')?.keywords).toEqual({
        $seen: true
      })
    })
  }

  function setsSince(
    server: FakeJmapServer,
    before: number
  ): Record<string, unknown>[] {
    return server.requests
      .slice(before)
      .flatMap(request => request.methodCalls)
      .filter(([name]) => name === 'Email/set')
      .map(([, args]) => args)
  }

  it('has its own actions, outside its header, named by its sender and date', async () => {
    await renderRead(makeServer())

    const actions = messageActions(/Dan/)
    expect(actions).toHaveAccessibleName(/^Actions on the message from Dan, /)
    expect(
      within(actions).getByRole('button', { name: 'Starred' })
    ).toHaveAttribute('aria-pressed', 'false')
    expect(within(actions).getByRole('button', { name: 'More' })).toBeVisible()
    // No control nested in the button toggling the message
    expect(within(toggle(/Dan/)).queryByRole('button')).toBe(null)
  })

  it('stars that message only', async () => {
    const server = makeServer()
    await renderRead(server)
    const before = server.requests.length

    await userEvent.click(
      within(messageActions(/Dan/)).getByRole('button', { name: 'Starred' })
    )

    await waitFor(() => {
      expect(setsSince(server, before)).toHaveLength(1)
    })
    expect(Object.keys(setsSince(server, before)[0]?.update ?? {})).toEqual([
      'c'
    ])
    expect(
      within(messageActions(/Dan/)).getByRole('button', { name: 'Starred' })
    ).toHaveAttribute('aria-pressed', 'true')
    // The conversation is not starred: one message only is
    expect(
      within(await openConversationMenu()).getByRole('menuitem', {
        name: 'Mark as starred'
      })
    ).toBeVisible()
  })

  it('stars a message delivered by several mailing lists with its copies, in one toast (#1390)', async () => {
    const server = makeServer()
    const dan = server.emails.find(email => email.id === 'c')
    if (dan === undefined) throw new Error('No email c')
    dan.messageId = ['news@example.com']
    server.emails.push({
      ...dan,
      id: 'c2',
      mailboxIds: { ...dan.mailboxIds },
      keywords: { ...dan.keywords }
    })
    await renderRead(server)
    const before = server.requests.length

    await userEvent.click(
      within(messageActions(/Dan/)).getByRole('button', { name: 'Starred' })
    )

    await waitFor(() => {
      expect(setsSince(server, before)).toHaveLength(1)
    })
    expect(
      Object.keys(setsSince(server, before)[0]?.update ?? {}).sort()
    ).toEqual(['c', 'c2'])
    expect(await screen.findByTestId('toast')).toHaveTextContent(
      'Mail has been starred'
    )
  })

  it('collapses once marked unread, its header keeping the focus', async () => {
    const server = makeServer()
    await renderRead(server)

    await userEvent.click(
      within(messageActions(/Dan/)).getByRole('button', { name: 'More' })
    )
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Mark as unread' })
    )

    await waitFor(() => {
      expect(toggle(/Dan/)).toHaveAttribute('aria-expanded', 'false')
    })
    expect(toggle(/Dan/)).toHaveFocus()
    expect(server.emails.find(email => email.id === 'c')?.keywords).toEqual({})
    expect(server.emails.find(email => email.id === 'b')?.keywords).toEqual({
      $seen: true
    })
  })

  it('offers to mark read a message shown read while a hidden copy is unread', async () => {
    const server = makeServer()
    const dan = server.emails.find(email => email.id === 'c')
    if (dan === undefined) throw new Error('No email c')
    dan.messageId = ['news@example.com']
    const copy = {
      ...dan,
      id: 'c2',
      mailboxIds: { ...dan.mailboxIds },
      keywords: { ...dan.keywords }
    }
    server.emails.push(copy)
    const { queryClient } = await renderConversation(server)
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'c')?.keywords).toEqual({
        $seen: true
      })
    })
    // Another client marks the hidden copy unread
    server.updateEmail('c2', { keywords: {} })
    act(() => {
      queryClient.setQueryData<ConversationData>(
        conversationKeys.detail(FAKE_ACCOUNT_ID, THREAD),
        data =>
          data
            ? patchConversation(data, THREAD, {
                changed: [{ ...copy, keywords: {} }],
                destroyed: [],
                newStates: new Map()
              })
            : data
      )
    })

    await userEvent.click(
      within(messageActions(/Dan/)).getByRole('button', { name: 'More' })
    )
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Mark as read' })
    )

    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'c2')?.keywords).toEqual({
        $seen: true
      })
    })
  })

  it('reads none of its messages in Trash when the folders load after it', async () => {
    const server = makeServer()
    // Both unread: Carol's in Trash, Bob's in the Inbox
    server.updateEmail('b', { mailboxIds: { 'mailbox-trash': true } })
    server.updateEmail('a', { keywords: {} })
    const release = server.holdRequests('Mailbox/get')
    renderWithProviders(
      <ConversationView threadId={THREAD} emailId="c" onBack={jest.fn()} />,
      { withJmapSession: true, jmapServer: server }
    )
    await waitFor(() => {
      expect(server.calledMethods()).toContain('Thread/get')
    })
    release()

    await screen.findByRole('list', { name: 'Messages of the conversation' })
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'a')?.keywords).toEqual({
        $seen: true
      })
    })
    expect(server.emails.find(email => email.id === 'b')?.keywords).toEqual({})
  })

  it('offers the actions of Trash to its messages in Trash, shown from Trash', async () => {
    const server = makeServer()
    for (const email of server.emails) {
      if (email.id === 'a' || email.id === 'b') {
        email.mailboxIds = { 'mailbox-trash': true }
      }
    }
    renderWithProviders(
      <ConversationView
        threadId={THREAD}
        emailId="b"
        mailboxId="mailbox-trash"
        onBack={jest.fn()}
      />,
      { withJmapSession: true, jmapServer: server }
    )
    await screen.findByRole('list', { name: 'Messages of the conversation' })

    await userEvent.click(toggle(/Bob Dupont/))

    expect(
      within(messageActions(/Bob Dupont/)).getByRole('button', {
        name: 'Delete permanently'
      })
    ).toBeVisible()
    // Dan's reply, in the Inbox, stays out of it
    expect(screen.getAllByTestId('conversation-message-toggle')).toHaveLength(2)
  })

  it('offers the actions of the Inbox to its messages in the Inbox, its message in Trash left out', async () => {
    const server = makeServer()
    server.updateEmail('a', { mailboxIds: { 'mailbox-trash': true } })
    renderWithProviders(
      <ConversationView
        threadId={THREAD}
        emailId="c"
        mailboxId="mailbox-inbox"
        onBack={jest.fn()}
      />,
      { withJmapSession: true, jmapServer: server }
    )
    await screen.findByRole('list', { name: 'Messages of the conversation' })

    expect(
      within(messageActions(/Dan/)).getByRole('button', {
        name: 'Move to trash'
      })
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Delete permanently' })).toBe(
      null
    )
    expect(
      screen
        .getAllByTestId('conversation-message-toggle')
        .map(element => element.textContent)
    ).toEqual([expect.stringMatching(/Carol/), expect.stringMatching(/Dan/)])
  })

  it('shows and reads the opened message alone when the folders cannot load', async () => {
    const server = makeServer()
    // Bob's and Carol's messages are unread, the opened one is read
    server.updateEmail('a', { keywords: {} })
    server.methodErrors.set('Mailbox/get', 'serverFail')
    renderWithProviders(
      <ConversationView threadId={THREAD} emailId="c" onBack={jest.fn()} />,
      { withJmapSession: true, jmapServer: server }
    )
    await screen.findByRole('list', { name: 'Messages of the conversation' })
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })

    expect(screen.getAllByTestId('conversation-message-toggle')).toHaveLength(1)
    expect(server.callsOf('Email/set')).toEqual([])
  })

  it('opens the contact card of its sender', async () => {
    const server = makeServer(FAKE_LINAGORA_CAPABILITIES)
    await renderRead(server)

    // As tmail-flutter, on the line of the name, out of the toggle
    await userEvent.click(
      screen.getByRole('button', { name: 'Dan <dan@example.com>' })
    )

    const card = await screen.findByRole('dialog', { name: /Dan/ })
    expect(
      within(card).getByRole('button', { name: 'Copy email' })
    ).toBeVisible()
    expect(
      within(card).getByRole('button', { name: 'Compose email' })
    ).toBeVisible()
    expect(
      within(card).getByRole('button', {
        name: 'Create a rule with this email'
      })
    ).toBeVisible()
  })

  it('shows the labels of a one-message conversation once, with one ×, on the line of its subject (#668)', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES,
      emails: [
        makeEmailWithBody(
          {
            id: 'solo',
            threadId: THREAD,
            subject: 'Quarterly report draft',
            from: [{ name: 'Dan', email: 'dan@example.com' }],
            keywords: { $seen: true, work: true, home: true }
          },
          { text: 'Body of solo' }
        )
      ]
    })
    installFakeLabels(server, [
      { id: 'l1', displayName: 'Work', keyword: 'work', color: null },
      { id: 'l2', displayName: 'Home', keyword: 'home', color: null }
    ])
    renderWithProviders(
      <LabelActionsProvider>
        <ConversationView threadId={THREAD} emailId="solo" onBack={jest.fn()} />
      </LabelActionsProvider>,
      { withJmapSession: true, jmapServer: server }
    )
    const header = await screen.findByTestId('conversation-header')
    await within(header).findByRole('button', {
      name: 'Remove the label Work'
    })
    await screen.findByRole('region', { name: /Dan/ })

    for (const name of ['Work', 'Home']) {
      expect(
        screen.getAllByRole('button', { name: `Remove the label ${name}` })
      ).toHaveLength(1)
    }
    expect(screen.getAllByTestId('label-chip')).toHaveLength(2)

    await userEvent.click(
      within(header).getByRole('button', { name: 'Remove the label Work' })
    )
    await waitFor(() => {
      expect(server.emails[0]?.keywords).toEqual({ $seen: true, home: true })
    })
  })

  it('shows the labels of its messages on the line of the subject only, not in an expanded message, as tmail-flutter', async () => {
    const server = makeServer(FAKE_LINAGORA_CAPABILITIES)
    installFakeLabels(server, [
      { id: 'l1', displayName: 'Work', keyword: 'work', color: null }
    ])
    for (const email of server.emails) {
      if (email.id === 'b' || email.id === 'c') {
        email.keywords = { ...email.keywords, work: true }
      }
    }
    renderWithProviders(
      <LabelActionsProvider>
        <ConversationView threadId={THREAD} emailId="c" onBack={jest.fn()} />
      </LabelActionsProvider>,
      { withJmapSession: true, jmapServer: server }
    )
    const header = await screen.findByTestId('conversation-header')
    await within(header).findByRole('button', {
      name: 'Remove the label Work'
    })
    const dan = await screen.findByRole('region', { name: /Dan/ })

    expect(within(dan).queryByTestId('label-chip')).toBe(null)
    expect(
      screen.getAllByRole('button', { name: 'Remove the label Work' })
    ).toHaveLength(1)
  })

  it('keeps the "Action required" tag on its message, not on the line of the subject', async () => {
    const server = makeServer({
      ...FAKE_LINAGORA_CAPABILITIES,
      [AIBOT_CAPABILITY]: {}
    })
    server.settings[AI_LABEL_CATEGORIZATION_KEY] = 'true'
    for (const email of server.emails) {
      if (email.id === 'c') {
        email.keywords = { ...email.keywords, [NEEDS_ACTION]: true }
      }
    }
    await renderConversation(server)

    const dan = await screen.findByRole('region', { name: /Dan/ })
    const tag = await within(dan).findByTestId('action-required-tag')
    expect(screen.getAllByTestId('action-required-tag')).toEqual([tag])
    expect(screen.getByTestId('conversation-header')).not.toContainElement(tag)
  })

  it('leaves once none of its messages is left in the folder', async () => {
    const server = makeServer()
    const onBack = jest.fn()
    renderWithProviders(
      <ConversationView
        threadId={THREAD}
        emailId="c"
        mailboxId="mailbox-inbox"
        onBack={onBack}
      />,
      { withJmapSession: true, jmapServer: server }
    )
    await screen.findByRole('list', { name: 'Messages of the conversation' })
    const trash = async (name: RegExp): Promise<void> => {
      if (toggle(name).getAttribute('aria-expanded') === 'false') {
        await userEvent.click(toggle(name))
      }
      await userEvent.click(
        await within(messageActions(name)).findByRole('button', {
          name: 'Move to trash'
        })
      )
    }

    await trash(/Dan/)
    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'c')?.mailboxIds).toEqual(
        { 'mailbox-trash': true }
      )
    })
    // In Trash, it leaves the conversation, which stays open
    await waitFor(() => {
      expect(screen.getAllByTestId('conversation-message-toggle')).toHaveLength(
        2
      )
    })
    expect(onBack).not.toHaveBeenCalled()

    await trash(/Carol/)
    await trash(/Bob Dupont/)
    await waitFor(() => {
      expect(onBack).toHaveBeenCalledTimes(1)
    })
  })

  it('keeps the other messages when the result it was opened from goes to Trash', async () => {
    const server = makeServer()
    await renderConversation(server)

    await userEvent.click(
      await within(messageActions(/Dan/)).findByRole('button', {
        name: 'Move to trash'
      })
    )

    await waitFor(() => {
      expect(
        screen
          .getAllByTestId('conversation-message-toggle')
          .map(element => element.textContent)
      ).toEqual([
        expect.stringMatching(/Bob Dupont/),
        expect.stringMatching(/Carol/)
      ])
    })
  })

  it('shows the opened email alone when the server loses its thread', async () => {
    const server = makeServer()
    server.lostThreads.add(THREAD)

    await renderConversation(server, { emailId: 'c' })

    expect(toggle(/Dan/)).toBeVisible()
    expect(screen.getAllByTestId('conversation-message-toggle')).toHaveLength(1)
    expect(screen.queryByTestId('email-not-found')).toBe(null)
  })

  describe('a message the server cannot give (tf#3487, #654)', () => {
    it('says that its content could not be loaded, rather than an empty message, and loads it on Retry', async () => {
      const server = makeServer()
      let isFailing = true
      // The email of the message, not the list of the conversation
      server.handlers.set('Email/get', args =>
        isFailing &&
        args.fetchHTMLBodyValues === true &&
        Array.isArray(args.ids) &&
        args.ids.includes('c')
          ? { error: 'serverFail' }
          : undefined
      )
      await renderConversation(server, { emailId: 'c' })

      const message = messageOf(/Dan/)
      const alert = await within(message).findByTestId('email-body-error')
      expect(alert).toHaveAttribute('role', 'alert')
      expect(alert).toHaveTextContent(
        'The content of this message could not be loaded.'
      )
      expect(within(message).queryByTestId('email-view-body')).toBe(null)
      isFailing = false
      await userEvent.click(
        within(alert).getByRole('button', { name: 'Retry' })
      )

      expect(
        await within(message).findByTestId('email-view-body')
      ).toBeVisible()
      expect(screen.queryByTestId('email-body-error')).toBe(null)
      // The banner holding the focus went: the header of the message takes
      // it, never the page body (#666)
      await waitFor(() => {
        expect(toggle(/Dan/)).toHaveFocus()
      })
    })

    it('keeps the banner and the focus on Retry while the message still cannot be given (#666)', async () => {
      const server = makeServer()
      server.handlers.set('Email/get', args =>
        args.fetchHTMLBodyValues === true &&
        Array.isArray(args.ids) &&
        args.ids.includes('c')
          ? { error: 'serverFail' }
          : undefined
      )
      await renderConversation(server, { emailId: 'c' })
      const message = messageOf(/Dan/)
      const alert = await within(message).findByTestId('email-body-error')
      const calls = server.callsOf('Email/get').length
      const release = server.holdRequests('Email/get')

      await userEvent.click(
        within(alert).getByRole('button', { name: 'Retry' })
      )

      // While the server answers: the banner stays, not a placeholder
      await waitFor(() => {
        expect(server.callsOf('Email/get').length).toBeGreaterThan(calls)
      })
      expect(within(message).getByTestId('email-body-error')).toBe(alert)
      expect(within(alert).getByRole('button', { name: 'Retry' })).toHaveFocus()
      release()
      await new Promise(resolve => setTimeout(resolve, 10))
      // It failed again: still the same banner, the focus still on Retry
      expect(within(message).getByTestId('email-body-error')).toBe(alert)
      expect(within(alert).getByRole('button', { name: 'Retry' })).toHaveFocus()
    })

    it('gives the focus to the header of the message once its retried body shows (#666)', async () => {
      const server = makeServer()
      const email = server.emails.find(candidate => candidate.id === 'c')
      if (email === undefined) throw new Error('no email c')
      const { bodyValues } = email
      email.bodyValues = {}
      await renderConversation(server, { emailId: 'c' })
      const message = messageOf(/Dan/)
      const alert = await within(message).findByTestId('email-body-error')
      email.bodyValues = bodyValues

      within(alert).getByRole('button', { name: 'Retry' }).focus()
      await userEvent.keyboard('{Enter}')

      expect(
        await within(message).findByTestId('email-view-body')
      ).toBeVisible()
      await waitFor(() => {
        expect(toggle(/Dan/)).toHaveFocus()
      })
    })

    it('says so when its body comes without value', async () => {
      const server = makeServer()
      const email = server.emails.find(candidate => candidate.id === 'c')
      if (email === undefined) throw new Error('no email c')
      email.bodyValues = {}
      await renderConversation(server, { emailId: 'c' })

      const message = messageOf(/Dan/)
      expect(
        await within(message).findByTestId('email-body-error')
      ).toHaveTextContent('The content of this message could not be loaded.')
      expect(within(message).queryByTestId('email-view-body')).toBe(null)
      // The other messages show their body
      expect(screen.getAllByTestId('email-body-error')).toHaveLength(1)
    })
  })

  it('names the page and keeps the way back when the conversation fails to load', async () => {
    const server = makeServer()
    server.methodErrors.set('Email/get', 'serverFail')
    const onBack = jest.fn()
    renderWithProviders(
      <ConversationView threadId={THREAD} emailId="c" onBack={onBack} />,
      { withJmapSession: true, jmapServer: server }
    )

    const error = await screen.findByTestId('email-view-error')
    expect(
      within(error).getByRole('heading', {
        level: 1,
        name: 'Error! An error occurred. Please try again later.'
      })
    ).toBeInTheDocument()
    expect(document.title).toBe('Error - Twake Mail')
    expect(within(error).getByRole('button', { name: 'Retry' })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('keeps the way back when the conversation no longer exists', async () => {
    const server = makeServer()
    const onBack = jest.fn()
    renderWithProviders(
      <ConversationView
        threadId="thread-gone"
        emailId="gone"
        onBack={onBack}
      />,
      { withJmapSession: true, jmapServer: server }
    )

    await screen.findByTestId('email-not-found')
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'This conversation no longer exists'
      })
    ).toBeInTheDocument()
    expect(document.title).toBe(
      'This conversation no longer exists - Twake Mail'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })

  describe('a draft of the conversation', () => {
    function makeServerWithDraft(): FakeJmapServer {
      const server = makeServer()
      server.addEmail(
        makeEmailWithBody(
          {
            id: 'draft',
            threadId: THREAD,
            subject: 'Re: Project kick-off',
            preview: 'Not sent yet',
            receivedAt: '2026-10-05T08:00:00Z',
            mailboxIds: { 'mailbox-drafts': true },
            keywords: { $seen: true, $draft: true },
            from: [{ name: null, email: FAKE_USERNAME }],
            to: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
          },
          { text: 'Not sent yet' }
        )
      )
      return server
    }

    async function renderWithComposer(server: FakeJmapServer): Promise<void> {
      renderWithProviders(
        <ComposerProvider>
          <ConversationView threadId={THREAD} emailId="c" onBack={jest.fn()} />
        </ComposerProvider>,
        { withJmapSession: true, jmapServer: server }
      )
      await screen.findByRole('list', { name: 'Messages of the conversation' })
    }

    it('is marked as a draft, edited in the composer rather than answered', async () => {
      await renderWithComposer(makeServerWithDraft())

      const draft = toggle(/Draft/)
      expect(
        within(draft).getByTestId('conversation-message-draft')
      ).toHaveTextContent('Draft')
      const actions = await screen.findByRole('group', {
        name: 'Draft actions'
      })
      expect(
        screen.queryByRole('group', {
          name: /^Actions on the message from Me/
        })
      ).toBe(null)

      await userEvent.click(
        within(actions).getByRole('button', {
          name: 'Edit draft to Bob Dupont'
        })
      )

      const composer = await screen.findByRole('dialog', {
        name: 'Re: Project kick-off'
      })
      expect(
        await within(composer).findByRole('textbox', { name: 'Message body' })
      ).toHaveTextContent('Not sent yet')
    })

    it.each([
      ['from a folder', 'mailbox-inbox'],
      ['from a search', undefined]
    ])(
      'stays in Drafts, as the reply sent stays in Sent, when the conversation is archived %s',
      async (_from, mailboxId) => {
        const server = makeServerWithDraft()
        server.mailboxes.push(
          makeMailbox({
            id: 'mailbox-archive',
            name: 'Archive',
            role: 'archive'
          })
        )
        server.addEmail(
          makeEmailWithBody(
            {
              id: 'reply',
              threadId: THREAD,
              subject: 'Re: Project kick-off',
              receivedAt: '2026-10-04T09:00:00Z',
              mailboxIds: { 'mailbox-sent': true },
              keywords: { $seen: true },
              from: [{ name: null, email: FAKE_USERNAME }],
              to: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
            },
            { text: 'My reply' }
          )
        )
        renderWithProviders(
          <ComposerProvider>
            <ConversationView
              threadId={THREAD}
              emailId="c"
              mailboxId={mailboxId}
              onBack={jest.fn()}
            />
          </ComposerProvider>,
          { withJmapSession: true, jmapServer: server }
        )
        await screen.findByRole('list', {
          name: 'Messages of the conversation'
        })

        await userEvent.click(
          within(await openConversationMenu()).getByRole('menuitem', {
            name: 'Archive'
          })
        )

        await waitFor(() => {
          expect(
            server.emails.find(email => email.id === 'c')?.mailboxIds
          ).toEqual({ 'mailbox-archive': true })
        })
        const mailboxesOf = (id: string): Record<string, true> | undefined =>
          server.emails.find(email => email.id === id)?.mailboxIds
        expect(mailboxesOf('b')).toEqual({ 'mailbox-archive': true })
        expect(mailboxesOf('reply')).toEqual({ 'mailbox-sent': true })
        expect(mailboxesOf('draft')).toEqual({ 'mailbox-drafts': true })
      }
    )

    it('is deleted forever once confirmed', async () => {
      const server = makeServerWithDraft()
      await renderWithComposer(server)

      const actions = await screen.findByRole('group', {
        name: 'Draft actions'
      })
      await userEvent.click(
        within(actions).getByRole('button', {
          name: 'Delete draft to Bob Dupont'
        })
      )
      await userEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'Delete'
        })
      )

      await waitFor(() => {
        expect(server.emails.some(email => email.id === 'draft')).toBe(false)
      })
    })
  })
})

describe('ConversationView, a conversation of one message', () => {
  async function renderSolo(): Promise<void> {
    const server = makeFakeJmapServer({
      emails: [
        makeEmailWithBody(
          {
            id: 'solo',
            threadId: THREAD,
            subject: 'Lunch on Friday',
            from: [{ name: 'Alice Martin', email: 'alice@example.com' }],
            keywords: { $seen: true }
          },
          { text: 'Are you free on Friday?' }
        )
      ]
    })
    renderWithProviders(
      <ConversationView threadId={THREAD} emailId="solo" onBack={jest.fn()} />,
      { withJmapSession: true, jmapServer: server }
    )
    await screen.findByRole('list', { name: 'Messages of the conversation' })
    // Loaded: its actions no longer change under the pointer
    await screen.findByTestId('email-view-body')
  }

  it('keeps its message expanded when its header is clicked, the header saying it cannot collapse', async () => {
    await renderSolo()

    expect(toggle(/Alice Martin/)).toHaveAttribute('aria-expanded', 'true')
    expect(toggle(/Alice Martin/)).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(toggle(/Alice Martin/))

    expect(toggle(/Alice Martin/)).toHaveAttribute('aria-expanded', 'true')
  })

  it('keeps its message expanded once marked unread, from the message or the conversation', async () => {
    await renderSolo()

    await userEvent.click(
      within(messageActions(/Alice Martin/)).getByRole('button', {
        name: 'More'
      })
    )
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Mark as unread' })
    )
    expect(toggle(/Alice Martin/)).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(
      within(await openConversationMenu()).getByRole('menuitem', {
        name: 'Mark as read'
      })
    )
    await userEvent.click(
      within(await openConversationMenu()).getByRole('menuitem', {
        name: 'Mark as unread'
      })
    )
    expect(toggle(/Alice Martin/)).toHaveAttribute('aria-expanded', 'true')
  })
})
