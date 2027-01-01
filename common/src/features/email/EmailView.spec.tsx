import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'
import { Route } from 'react-router'
import { LINAGORA_CAPABILITIES } from '@linagora/jmap-client-ts/linagora'

import {
  FAKE_ACCOUNT_ID,
  makeBodyPart,
  makeEmail,
  makeEmailWithBody,
  makeFakeJmapServer,
  makeIdentity,
  makeMailbox,
  type FakeEmail,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { AIBOT_CAPABILITY } from '@common/features/scribe/scribe'
import {
  AI_LABEL_CATEGORIZATION_KEY,
  REMOTE_IMAGES_SETTING_KEY
} from '@common/features/settings/serverSettings'
import { TeamMailboxPane } from '@common/layout/TeamMailboxPane'
import { readObjectUrl } from '@common/testing/objectUrls'
import { renderWithProviders } from '@common/testing/renderWithProviders'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeLabels,
  installFakeSettings
} from '@common/testing/fakeLinagora'
import { listEmailsOneByOne } from '@common/testing/emailsOneByOne'

import { EMAIL_FRAME_SANDBOX } from './EmailBodyFrame'
import { EmailView } from './EmailView'
import { NEEDS_ACTION } from './keywords'
import { trustedSendersStorageKey } from './trustedSenders'

const TRACKED_HTML =
  '<p>Newsletter</p><img src="https://tracker.example.com/open.gif" alt="">'

function renderView(
  jmapServer: FakeJmapServer,
  emailId = 'e1'
): ReturnType<typeof renderWithProviders> {
  return renderWithProviders(
    <EmailView emailId={emailId} backPath="/mailbox/mailbox-inbox" />,
    {
      route: `/mailbox/mailbox-inbox/email/${emailId}`,
      path: '/mailbox/:mailboxId/email/:emailId',
      withJmapSession: true,
      jmapServer,
      routes: <Route path="/mailbox/:mailboxId" element={<p>The list</p>} />
    }
  )
}

/** The document the body frame loads, from its blob: URL */
async function findBodyDocument(): Promise<string> {
  const frame = await screen.findByTestId('email-view-body')
  await waitFor(() => {
    expect(frame).toHaveAttribute('src')
  })
  return (await readObjectUrl(frame.getAttribute('src') ?? '')) ?? ''
}

describe('EmailView', () => {
  listEmailsOneByOne()

  it('shows the headers of the email', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'e1',
              subject: 'Quarterly report',
              // The header leaves the year out for the current year
              receivedAt: `${new Date().getFullYear()}-02-14T10:30:00Z`,
              cc: [{ name: null, email: 'carol@example.com' }]
            },
            { text: 'Hello' }
          )
        ]
      })
    )

    expect(await screen.findByTestId('email-view-subject')).toHaveTextContent(
      'Quarterly report'
    )
    expect(screen.getByTestId('email-view-from')).toHaveTextContent(
      'Bob Dupont <bob@example.com>'
    )
    expect(screen.getByTestId('email-view-to')).toHaveTextContent(
      /^To:\s*Alice Martin$/
    )
    expect(screen.getByTestId('email-view-cc')).toHaveTextContent(
      /^Cc:\s*carol@example.com/
    )
    expect(screen.getByTestId('email-view-date')).toHaveTextContent(
      'Feb 14, 10:30 AM'
    )
    expect(screen.queryByTestId('email-view-bcc')).toBe(null)
  })

  it('names who sent an email for the team mailbox it is from', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'e1',
              subject: 'Press briefing',
              from: [{ name: 'Communication', email: 'team@example.com' }],
              sender: [{ name: 'Carol Petit', email: 'carol@example.com' }]
            },
            { text: 'Hello' }
          ),
          makeEmailWithBody(
            {
              id: 'e2',
              subject: 'Own',
              sender: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
            },
            { text: 'Hello' }
          )
        ]
      })
    )

    expect(await screen.findByTestId('email-view-sender')).toHaveTextContent(
      /^Sent by:\s*Carol Petit <carol@example.com>$/
    )
  })

  it('names no one else when Sender is the author', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'e1',
              subject: 'Own',
              sender: [{ name: 'Bob Dupont', email: 'bob@example.com' }]
            },
            { text: 'Hello' }
          )
        ]
      })
    )

    expect(await screen.findByTestId('email-view-subject')).toHaveTextContent(
      'Own'
    )
    expect(screen.queryByTestId('email-view-sender')).toBe(null)
  })

  it('keeps the comma in the button of the address before it, out of its name', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'e1',
              to: [
                { name: 'Alice Martin', email: 'alice@example.com' },
                { name: 'Carol Dupont', email: 'carol@example.com' }
              ]
            },
            { text: 'Hello' }
          )
        ]
      })
    )

    const to = await screen.findByTestId('email-view-to')
    const [alice, carol] = within(to).getAllByTestId('email-address')
    expect(alice).toHaveTextContent(/^Alice Martin,$/)
    expect(alice).toHaveAccessibleName('Alice Martin')
    expect(carol).toHaveTextContent(/^Carol Dupont$/)
  })

  it.each([
    [
      'Good signature',
      'email-smime-good-signature',
      'The authenticity of this message had been verified with SMime signature.'
    ],
    [
      'Bad signature',
      'email-smime-bad-signature',
      'This message failed SMime signature verification.'
    ]
  ])(
    'shows the S/MIME status "%s" next to the sender, explained in a tooltip',
    async (status, testId, text) => {
      const user = userEvent.setup()
      renderView(
        makeFakeJmapServer({
          emails: [
            makeEmailWithBody(
              { id: 'e1', headers: { 'X-SMIME-Status': status } },
              { text: 'Hello' }
            )
          ]
        })
      )

      const sender = await screen.findByTestId('email-view-from')
      const mark = within(sender).getByRole('img', { name: text })
      expect(mark).toHaveAttribute('data-testid', testId)

      await user.hover(mark)

      expect(await screen.findByRole('tooltip')).toHaveTextContent(text)
    }
  )

  it.each([['Not signed'], [undefined]])(
    'shows no S/MIME status when the header says %s',
    async status => {
      renderView(
        makeFakeJmapServer({
          emails: [
            makeEmailWithBody(
              {
                id: 'e1',
                headers:
                  status === undefined ? {} : { 'X-SMIME-Status': status }
              },
              { text: 'Hello' }
            )
          ]
        })
      )

      await screen.findByTestId('email-view-from')
      expect(screen.queryByTestId('email-smime-good-signature')).toBe(null)
      expect(screen.queryByTestId('email-smime-bad-signature')).toBe(null)
    }
  )

  it('renders the sanitized body in an iframe that cannot run scripts', async () => {
    const server = makeFakeJmapServer({
      emails: [
        makeEmailWithBody(
          { id: 'e1' },
          {
            html: '<p>Hello <b>Alice</b></p><script>alert("XSSRobot")</script><img src="x" onerror="alert(1)">'
          }
        )
      ]
    })
    renderView(server)

    const frame = await screen.findByTestId('email-view-body')
    const document = await findBodyDocument()

    expect(frame).toHaveAttribute('sandbox', EMAIL_FRAME_SANDBOX)
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts')
    expect(document).toContain('<p>Hello <b>Alice</b></p>')
    expect(document).not.toMatch(/<script|XSSRobot|onerror/)
    // Sent with the other calls the view makes at once (Mailbox/get…)
    expect(server.callsOf('Email/get')[0]).toEqual(
      expect.objectContaining({
        ids: ['e1'],
        fetchHTMLBodyValues: true,
        properties: expect.arrayContaining(['htmlBody', 'bodyValues'])
      })
    )
  })

  it('shows a plain text body as text', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            { id: 'e1' },
            { text: 'Lorem <ipsum>\ndolor sit amet' }
          )
        ]
      })
    )

    expect(await findBodyDocument()).toContain(
      '<div class="tmail-plain-text">Lorem &lt;ipsum&gt;\ndolor sit amet</div>'
    )
  })

  it('downloads the inline images and frees them when closed', async () => {
    const createObjectURL = jest.spyOn(URL, 'createObjectURL')
    const revokeObjectURL = jest.spyOn(URL, 'revokeObjectURL')
    // The URL of the image, not of the body frame document
    const imageUrl = (): string | undefined => {
      const index = createObjectURL.mock.calls.findIndex(
        // Blobs of the Fetch API of Node, not of jsdom: no instanceof
        ([object]) => 'size' in object && object.type !== 'text/html'
      )
      const result: unknown = createObjectURL.mock.results[index]?.value
      return typeof result === 'string' ? result : undefined
    }
    const server = makeFakeJmapServer({
      emails: [
        makeEmailWithBody(
          {
            id: 'e1',
            attachments: [
              makeBodyPart({
                type: 'image/png',
                blobId: 'blob-logo',
                cid: '<logo@example.com>',
                disposition: 'inline',
                name: 'logo.png'
              })
            ]
          },
          { html: '<p>Our logo</p><img src="cid:logo@example.com">' }
        )
      ]
    })
    server.blobs.set('blob-logo', 'PNG')
    const { unmount } = renderView(server)

    await waitFor(async () => {
      expect(await findBodyDocument()).toContain(`<img src="${imageUrl()}">`)
    })
    expect(screen.queryByTestId('attachment-item')).toBe(null)

    unmount()

    expect(revokeObjectURL).toHaveBeenCalledWith(imageUrl())
  })

  it('downloads the first 50 inline images, the others on demand', async () => {
    const createObjectURL = jest.spyOn(URL, 'createObjectURL')
    const imageUrlCount = (): number =>
      createObjectURL.mock.calls.filter(
        ([object]) => 'size' in object && object.type === 'image/png'
      ).length
    const cids = Array.from({ length: 60 }, (_, index) => `img${index}`)
    const server = makeFakeJmapServer({
      emails: [
        makeEmailWithBody(
          {
            id: 'e1',
            attachments: cids.map(cid =>
              makeBodyPart({
                type: 'image/png',
                blobId: `blob-${cid}`,
                cid: `<${cid}@example.com>`,
                disposition: 'inline',
                name: `${cid}.png`
              })
            )
          },
          {
            html: cids.map(cid => `<img src="cid:${cid}@example.com">`).join('')
          }
        )
      ]
    })
    cids.forEach(cid => server.blobs.set(`blob-${cid}`, 'PNG'))
    const user = userEvent.setup()
    renderView(server)

    const banner = await screen.findByTestId('hidden-inline-images-banner')
    expect(banner).toHaveTextContent('10 more images are not shown')
    await waitFor(async () => {
      expect((await findBodyDocument()).match(/<img src="blob:/g)?.length).toBe(
        50
      )
    })
    expect(imageUrlCount()).toBe(50)

    await user.click(screen.getByRole('button', { name: 'Show all images' }))

    await waitFor(async () => {
      expect((await findBodyDocument()).match(/<img src="blob:/g)?.length).toBe(
        60
      )
    })
    expect(screen.queryByTestId('hidden-inline-images-banner')).toBe(null)
  })

  it('lists the attachments and downloads them', async () => {
    const createObjectURL = jest.spyOn(URL, 'createObjectURL')
    const click = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined)
    const server = makeFakeJmapServer({
      emails: [
        makeEmailWithBody(
          {
            id: 'e1',
            hasAttachment: true,
            attachments: [
              makeBodyPart({
                type: 'application/zip',
                blobId: 'blob-report',
                name: 'report.zip',
                size: 12_345,
                disposition: 'attachment'
              })
            ]
          },
          { text: 'See attached' }
        )
      ]
    })
    server.blobs.set('blob-report', 'PK')
    renderView(server)

    const attachment = await screen.findByTestId('attachment-item')
    expect(attachment).toHaveTextContent('report.zip')
    expect(attachment).toHaveTextContent('12.3 kB')

    await userEvent.click(
      within(attachment).getByRole('button', { name: 'Download report.zip' })
    )

    await waitFor(() => {
      expect(click).toHaveBeenCalledTimes(1)
    })
    // Blob of the Fetch API of Node, not of jsdom: check its content size
    expect(
      createObjectURL.mock.calls.map(([object]) =>
        'size' in object ? object.size : null
      )
    ).toContain(2)
  })

  it('goes back to the mailbox', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [makeEmailWithBody({ id: 'e1' }, { text: 'Hello' })]
      })
    )

    await screen.findByTestId('email-view-subject')
    await userEvent.click(screen.getByTestId('email-view-back-button'))

    expect(screen.getByText('The list')).toBeVisible()
  })

  it('goes back to the mailbox while the email still loads', async () => {
    const server = makeFakeJmapServer({
      emails: [makeEmailWithBody({ id: 'e1' }, { text: 'Hello' })]
    })
    const release = server.holdRequests('Email/get')
    renderView(server)

    expect(await screen.findByTestId('email-view-loading')).toBeVisible()
    await userEvent.click(screen.getByTestId('email-view-back-button'))

    expect(screen.getByText('The list')).toBeVisible()
    release()
  })

  it('moves the focus to the subject when it opens', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody({ id: 'e1', subject: 'Focused' }, { text: 'Hi' })
        ]
      })
    )

    expect(await screen.findByTestId('email-view-subject')).toHaveFocus()
  })

  describe('avatar of the sender', () => {
    const server = (): FakeJmapServer =>
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'e1',
              from: [{ name: 'Bob', email: 'bob@example.com' }]
            },
            { text: 'Hi' }
          )
        ]
      })

    it('opens the card of the sender, as its name', async () => {
      const user = userEvent.setup()
      renderView(server())

      await user.click(await screen.findByTestId('email-view-sender-avatar'))

      const card = await screen.findByRole('dialog', { name: 'Bob' })
      expect(card).toBeVisible()
      await user.keyboard('{Escape}')
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Bob' })).toBe(null)
      })
      expect(
        within(screen.getByTestId('email-view-from')).getByTestId(
          'email-address'
        )
      ).toHaveFocus()
    })

    it('adds no tab stop: the keyboard goes from the subject to the name', async () => {
      const user = userEvent.setup()
      renderView(server())

      expect(await screen.findByTestId('email-view-subject')).toHaveFocus()
      await user.tab()

      expect(
        within(screen.getByTestId('email-view-from')).getByTestId(
          'email-address'
        )
      ).toHaveFocus()
    })
  })

  describe('remote content', () => {
    // Outside the domain of the user (alice@example.com)
    const OUTSIDER = { name: 'News', email: 'news@newsletter.example.org' }

    afterEach(() => {
      window.localStorage.clear()
    })

    /** A server whose user chose to block remote content */
    function blockingServer(emails: FakeEmail[]): FakeJmapServer {
      const server = makeFakeJmapServer({
        capabilities: FAKE_LINAGORA_CAPABILITIES,
        emails
      })
      installFakeSettings(server, { [REMOTE_IMAGES_SETTING_KEY]: 'false' })
      return server
    }

    it('shows remote images without a banner when the user did not choose to block them', async () => {
      renderView(
        makeFakeJmapServer({
          capabilities: FAKE_LINAGORA_CAPABILITIES,
          emails: [
            makeEmailWithBody(
              { id: 'e1', from: [OUTSIDER] },
              { html: TRACKED_HTML }
            )
          ]
        })
      )

      await waitFor(async () => {
        expect(await findBodyDocument()).toContain(
          'src="https://tracker.example.com/open.gif"'
        )
      })
      expect(await findBodyDocument()).toContain('referrerpolicy="no-referrer"')
      expect(screen.queryByTestId('remote-content-banner')).toBe(null)
    })

    it('shows remote images, as by default, until the settings are read, then follows them', async () => {
      const server = blockingServer([
        makeEmailWithBody(
          { id: 'e1', from: [OUTSIDER] },
          { html: TRACKED_HTML }
        )
      ])
      const release = server.holdRequests('Settings/get')
      renderView(server)

      await waitFor(async () => {
        expect(await findBodyDocument()).toContain(
          'src="https://tracker.example.com/open.gif"'
        )
      })
      expect(screen.queryByTestId('remote-content-banner')).toBe(null)

      release()
      expect(
        await screen.findByTestId('remote-content-banner')
      ).toHaveTextContent('Remote images hidden')
      expect(await findBodyDocument()).not.toContain('tracker.example.com')
    })

    it('shows remote images, as by default, when the settings cannot be read', async () => {
      const server = blockingServer([
        makeEmailWithBody(
          { id: 'e1', from: [OUTSIDER] },
          { html: TRACKED_HTML }
        )
      ])
      server.methodErrors.set('Settings/get', 'serverFail')
      const { queryClient } = renderView(server)

      await waitFor(() => {
        expect(
          queryClient
            .getQueryCache()
            .findAll({ queryKey: ['settings'] })
            .some(query => query.state.status === 'error')
        ).toBe(true)
      })
      await waitFor(async () => {
        expect(await findBodyDocument()).toContain(
          'src="https://tracker.example.com/open.gif"'
        )
      })
      expect(screen.queryByTestId('remote-content-banner')).toBe(null)
    })

    it('keeps blocking when reading the settings again fails', async () => {
      const server = blockingServer([
        makeEmailWithBody(
          { id: 'e1', from: [OUTSIDER] },
          { html: TRACKED_HTML }
        )
      ])
      const { queryClient } = renderView(server)
      await screen.findByTestId('remote-content-banner')

      server.methodErrors.set('Settings/get', 'serverFail')
      await act(async () => {
        await queryClient.refetchQueries({ queryKey: ['settings'] })
        // The body is built again after the settings change
        await new Promise(resolve => setTimeout(resolve, 100))
      })

      expect(screen.getByTestId('remote-content-banner')).toBeVisible()
      expect(await findBodyDocument()).not.toContain('tracker.example.com')
    })

    it('hides remote images until the user shows them', async () => {
      renderView(
        blockingServer([
          makeEmailWithBody(
            { id: 'e1', from: [OUTSIDER] },
            { html: TRACKED_HTML }
          )
        ])
      )

      const banner = await screen.findByTestId('remote-content-banner')
      expect(banner).toHaveAttribute('role', 'status')
      expect(banner).toHaveTextContent('Remote images hidden')
      const blocked = await findBodyDocument()
      expect(blocked).toContain('<p>Newsletter</p>')
      expect(blocked).not.toContain('tracker.example.com')
      expect(blocked).toContain('img-src data: blob:;')

      await userEvent.click(screen.getByRole('button', { name: 'Show' }))

      expect(screen.queryByTestId('remote-content-banner')).toBe(null)
      await waitFor(async () => {
        expect(await findBodyDocument()).toContain(
          'src="https://tracker.example.com/open.gif"'
        )
      })
      expect(await findBodyDocument()).toContain('referrerpolicy="no-referrer"')
      expect(screen.getByTestId('email-view-subject')).toHaveFocus()
    })

    it('does not ask again when the view mounts again', async () => {
      // Resizing the window switches the layout, which mounts the view again
      function RemountableView(): ReactElement {
        const [mount, setMount] = useState(0)
        return (
          <>
            <button type="button" onClick={() => setMount(mount + 1)}>
              Remount
            </button>
            <EmailView
              key={mount}
              emailId="e1"
              backPath="/mailbox/mailbox-inbox"
            />
          </>
        )
      }
      renderWithProviders(<RemountableView />, {
        route: '/mailbox/mailbox-inbox/email/e1',
        path: '/mailbox/:mailboxId/email/:emailId',
        withJmapSession: true,
        jmapServer: blockingServer([
          makeEmailWithBody(
            { id: 'e1', from: [OUTSIDER] },
            { html: TRACKED_HTML }
          )
        ])
      })

      await screen.findByTestId('remote-content-banner')
      await userEvent.click(screen.getByRole('button', { name: 'Show' }))
      await userEvent.click(screen.getByRole('button', { name: 'Remount' }))

      expect(await findBodyDocument()).toContain('tracker.example.com')
      expect(screen.queryByTestId('remote-content-banner')).toBe(null)
    })

    it('always shows the remote images of a trusted sender', async () => {
      const server = blockingServer([
        makeEmailWithBody(
          { id: 'e1', from: [OUTSIDER] },
          { html: TRACKED_HTML }
        ),
        makeEmailWithBody(
          { id: 'e2', from: [OUTSIDER] },
          { html: TRACKED_HTML }
        )
      ])
      const { unmount } = renderView(server)

      await userEvent.click(
        await screen.findByRole('button', {
          name: 'Always show for this sender'
        })
      )
      expect(
        JSON.parse(
          window.localStorage.getItem(
            trustedSendersStorageKey(FAKE_ACCOUNT_ID)
          ) ?? '[]'
        )
      ).toEqual(['news@newsletter.example.org'])
      unmount()

      renderView(server, 'e2')
      expect(await findBodyDocument()).toContain('tracker.example.com')
      expect(screen.queryByTestId('remote-content-banner')).toBe(null)
    })

    it('shows the remote images of a sender of the domain of the user', async () => {
      renderView(
        blockingServer([
          makeEmailWithBody({ id: 'e1' }, { html: TRACKED_HTML })
        ])
      )

      expect(await findBodyDocument()).toContain('tracker.example.com')
      expect(screen.queryByTestId('remote-content-banner')).toBe(null)
    })

    it('shows the remote images of every sender when the user wants them always', async () => {
      const server = makeFakeJmapServer({
        capabilities: FAKE_LINAGORA_CAPABILITIES,
        emails: [
          makeEmailWithBody(
            { id: 'e1', from: [OUTSIDER] },
            { html: TRACKED_HTML }
          )
        ]
      })
      installFakeSettings(server, { [REMOTE_IMAGES_SETTING_KEY]: 'true' })
      renderView(server)

      await waitFor(async () => {
        expect(await findBodyDocument()).toContain(
          'src="https://tracker.example.com/open.gif"'
        )
      })
      expect(screen.queryByTestId('remote-content-banner')).toBe(null)
    })

    it('shows no banner for an email without remote content', async () => {
      renderView(
        makeFakeJmapServer({
          emails: [makeEmailWithBody({ id: 'e1' }, { html: '<p>Plain</p>' })]
        })
      )

      expect(await findBodyDocument()).toContain('<p>Plain</p>')
      expect(screen.queryByTestId('remote-content-banner')).toBe(null)
    })
  })

  it('offers the answers the email allows', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'e1',
              cc: [{ name: null, email: 'carol@example.com' }],
              headers: { 'List-Post': '<mailto:team@example.com>' }
            },
            { text: 'Hello' }
          )
        ]
      })
    )
    const answers = await screen.findByRole('group', { name: 'Reply actions' })
    expect(
      Array.from(
        answers.querySelectorAll('button'),
        button => button.textContent
      )
    ).toEqual(['Reply all', 'Reply to list', 'Reply', 'Forward'])
  })

  it('scrolls between its bars, 16 px inside the sides, in the pane of a team mailbox only', async () => {
    const server = makeFakeJmapServer({
      emails: [makeEmailWithBody({ id: 'e1' }, { text: 'Hello' })]
    })
    const { unmount } = renderView(server)
    const subject = await screen.findByTestId('email-view-subject')
    const view = screen.getByTestId('email-view')
    // The subject bar sits in the column itself, and pads itself
    const subjectBar = subject.parentElement?.parentElement
    expect(subjectBar?.parentElement).toBe(view)
    expect(subjectBar).toHaveStyle({ paddingLeft: '16px' })
    expect(subjectBar?.nextElementSibling).toHaveClass('u-ph-1')
    unmount()

    renderWithProviders(
      <TeamMailboxPane>
        <EmailView emailId="e1" backPath="/mailbox/mailbox-inbox" />
      </TeamMailboxPane>,
      {
        route: '/mailbox/mailbox-inbox/email/e1',
        path: '/mailbox/:mailboxId/email/:emailId',
        withJmapSession: true,
        jmapServer: server
      }
    )
    const insetSubject = await screen.findByTestId('email-view-subject')
    const [toolbar, scroller, replyBar] = Array.from(
      screen.getByTestId('email-view').children
    )
    expect(toolbar).toContainElement(
      screen.getByTestId('email-view-back-button')
    )
    expect(replyBar).toContainElement(
      screen.getByRole('group', { name: 'Reply actions' })
    )
    expect(scroller).toContainElement(insetSubject)
    expect(scroller).toHaveStyle({ marginLeft: '16px', marginRight: '16px' })
    const insetSubjectBar = insetSubject.parentElement?.parentElement
    expect(insetSubjectBar).toHaveStyle({ paddingLeft: '0px' })
    expect(insetSubjectBar?.nextElementSibling).toHaveClass('u-ph-half')
  })

  it('puts the "Action required" tag on the line of the subject, as tmail-flutter', async () => {
    renderView(
      makeFakeJmapServer({
        capabilities: {
          [AIBOT_CAPABILITY]: {},
          [LINAGORA_CAPABILITIES.settings]: {}
        },
        settings: { [AI_LABEL_CATEGORIZATION_KEY]: 'true' },
        emails: [
          makeEmailWithBody(
            { id: 'e1', keywords: { $seen: true, [NEEDS_ACTION]: true } },
            { text: 'Hello' }
          )
        ]
      })
    )

    const tag = await screen.findByTestId('action-required-tag')
    const subjectBar =
      screen.getByTestId('email-view-subject').parentElement?.parentElement
    expect(subjectBar).toContainElement(tag)
  })

  it('gives the "Action required" tag the height of the labels on the line of the subject', async () => {
    const server = makeFakeJmapServer({
      capabilities: {
        ...FAKE_LINAGORA_CAPABILITIES,
        [AIBOT_CAPABILITY]: {}
      },
      settings: { [AI_LABEL_CATEGORIZATION_KEY]: 'true' },
      emails: [
        makeEmailWithBody(
          {
            id: 'e1',
            keywords: { $seen: true, [NEEDS_ACTION]: true, hr: true }
          },
          { text: 'Hello' }
        )
      ]
    })
    installFakeLabels(server, [
      { id: 'hr', displayName: 'vietnam-rh', keyword: 'hr', color: '#273891' }
    ])
    renderView(server)

    const tag = await screen.findByTestId('action-required-tag')
    const label = await screen.findByTestId('label-chip')
    expect(tag).toHaveStyle({ height: '16px' })
    expect(label).toHaveStyle({ height: '16px' })
  })

  it('offers no "Reply all" to an email between the sender and the user', async () => {
    renderView(
      makeFakeJmapServer({
        emails: [makeEmailWithBody({ id: 'e1' }, { text: 'Only to me' })]
      })
    )
    const answers = await screen.findByRole('group', { name: 'Reply actions' })
    expect(
      Array.from(
        answers.querySelectorAll('button'),
        button => button.textContent
      )
    ).toEqual(['Reply', 'Forward'])
  })

  it('says when the server failed to give the email (serverFail), and loads it on Retry (tf#3487)', async () => {
    const server = makeFakeJmapServer({
      emails: [makeEmailWithBody({ id: 'e1' }, { html: '<p>Hello</p>' })]
    })
    server.methodErrors.set('Email/get', 'serverFail')
    renderView(server)

    const error = await screen.findByTestId('email-view-error')
    expect(error).toHaveAttribute('role', 'alert')
    expect(screen.queryByTestId('email-view-body')).toBe(null)
    // Like any view: the page is named, the error is the h1, Retry has the
    // focus, and the way back to the list stays
    expect(
      within(error).getByRole('heading', {
        level: 1,
        name: 'Error! An error occurred. Please try again later.'
      })
    ).toBeInTheDocument()
    expect(document.title).toBe('Error - Twake Mail')
    expect(within(error).getByRole('button', { name: 'Retry' })).toHaveFocus()
    expect(screen.getByTestId('email-view-back-button')).toBeVisible()
    server.methodErrors.delete('Email/get')
    await userEvent.click(within(error).getByRole('button', { name: 'Retry' }))

    expect(await findBodyDocument()).toContain('<p>Hello</p>')
    expect(screen.queryByTestId('email-view-error')).toBe(null)
  })

  it('says when the email does not exist', async () => {
    renderView(makeFakeJmapServer({ emails: [makeEmail({ id: 'other' })] }))

    expect(await screen.findByTestId('email-not-found')).toHaveTextContent(
      'This message no longer exists'
    )
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'This message no longer exists'
      })
    ).toBeInTheDocument()
    expect(document.title).toBe('This message no longer exists - Twake Mail')
  })

  it('goes back to the list from an email that failed to load', async () => {
    const server = makeFakeJmapServer({
      emails: [makeEmailWithBody({ id: 'e1' }, { html: '<p>Hello</p>' })]
    })
    server.methodErrors.set('Email/get', 'serverFail')
    renderView(server)

    await screen.findByTestId('email-view-error')
    await userEvent.click(screen.getByTestId('email-view-back-button'))

    expect(await screen.findByText('The list')).toBeInTheDocument()
  })

  it('goes back to the list from an email that does not exist', async () => {
    renderView(makeFakeJmapServer({ emails: [makeEmail({ id: 'other' })] }))

    await screen.findByTestId('email-not-found')
    await userEvent.click(screen.getByTestId('email-view-back-button'))

    expect(await screen.findByText('The list')).toBeInTheDocument()
  })

  describe('read receipts', () => {
    function serverAsking(keywords: Record<string, true> = {}): FakeJmapServer {
      return makeFakeJmapServer({
        capabilities: { 'urn:ietf:params:jmap:mdn': {} },
        emails: [
          makeEmailWithBody(
            {
              id: 'e1',
              subject: 'Please confirm',
              keywords: { $seen: true, ...keywords },
              headers: { 'Disposition-Notification-To': 'bob@example.com' }
            },
            { text: 'Hello' }
          )
        ]
      })
    }

    it('sends the read receipt the sender asked for, once accepted', async () => {
      const jmapServer = serverAsking()
      renderView(jmapServer)

      const dialog = await screen.findByRole('dialog', {
        name: 'Read receipt request'
      })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Yes' }))

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'A read receipt has been sent.'
      )
      expect(jmapServer.mdnSent).toEqual([
        expect.objectContaining({
          forEmailId: 'e1',
          subject: 'Read: Please confirm',
          disposition: {
            actionMode: 'manual-action',
            sendingMode: 'mdn-sent-manually',
            type: 'displayed'
          }
        })
      ])
      expect(jmapServer.emails[0]?.keywords).toEqual({
        $seen: true,
        $mdnsent: true
      })
    })

    /** The identity and the receiver of the read receipt sent, once accepted */
    async function acceptReceipt(
      jmapServer: FakeJmapServer
    ): Promise<{ identityId: unknown; textBody: unknown }> {
      renderView(jmapServer)
      const dialog = await screen.findByRole('dialog', {
        name: 'Read receipt request'
      })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Yes' }))
      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'A read receipt has been sent.'
      )
      const call = jmapServer.requests
        .flatMap(request => request.methodCalls)
        .find(([name]) => name === 'MDN/send')
      return {
        identityId: call?.[1].identityId,
        textBody: jmapServer.mdnSent[0]?.textBody
      }
    }

    it('goes out from the team mailbox the email is in, naming it', async () => {
      const jmapServer = serverAsking()
      const namespace = 'TeamMailbox[team@example.com]'
      jmapServer.mailboxes.push(
        makeMailbox({ id: 'team', name: 'team', namespace }),
        makeMailbox({
          id: 'team-inbox',
          name: 'INBOX',
          parentId: 'team',
          namespace
        })
      )
      jmapServer.identities.push(
        makeIdentity({
          id: 'identity-team',
          email: 'team@example.com',
          mayDelete: true
        })
      )
      const email = jmapServer.emails[0]
      if (email) email.mailboxIds = { 'team-inbox': true }

      const sent = await acceptReceipt(jmapServer)

      expect(sent.identityId).toBe('identity-team')
      expect(sent.textBody).toContain('Message was read by team@example.com')
    })

    it('goes out from the alias the email was sent to', async () => {
      const jmapServer = serverAsking()
      jmapServer.identities.push(
        makeIdentity({
          id: 'identity-sales',
          email: 'sales@example.com',
          mayDelete: true
        })
      )
      const email = jmapServer.emails[0]
      if (email) email.to = [{ name: null, email: 'Sales@example.com' }]

      const sent = await acceptReceipt(jmapServer)

      expect(sent.identityId).toBe('identity-sales')
      expect(sent.textBody).toContain('Message was read by sales@example.com')
    })

    it('sends nothing when declined, nor asks once it was sent', async () => {
      const jmapServer = serverAsking()
      const { unmount } = renderView(jmapServer)
      const dialog = await screen.findByRole('dialog', {
        name: 'Read receipt request'
      })
      await userEvent.click(within(dialog).getByRole('button', { name: 'No' }))
      expect(jmapServer.mdnSent).toEqual([])
      unmount()

      renderView(serverAsking({ $mdnsent: true }))
      await screen.findByTestId('email-view-subject')
      expect(screen.queryByRole('dialog')).toBe(null)
    })

    it('does not ask once an IMAP client sent it ($MDNSent)', async () => {
      renderView(serverAsking({ $MDNSent: true }))
      await screen.findByTestId('email-view-subject')
      expect(screen.queryByRole('dialog')).toBe(null)
    })
  })
})
