import {
  createClient,
  JmapRequestError,
  JmapSetError,
  type EmailAddress,
  type EmailCreate,
  type FetchFunction,
  type JmapClient
} from '@linagora/jmap-client-ts'
import { METHOD_CAPABILITIES } from '@common/jmap/methodCapabilities'

import {
  FAKE_ACCOUNT_ID,
  FAKE_SESSION_URL,
  makeEmail,
  makeFakeJmapServer,
  makeMailbox,
  makeTeamMailboxes,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'

import {
  buildEmail,
  ensureTemplatesMailbox,
  IDENTITY_HEADER,
  identityReplyTo,
  isRequestTooLarge,
  mailUserAgent,
  readFailure,
  saveDraft,
  sendEmail,
  type BuildPurpose,
  type ComposedMessage
} from './composeEmail'
import { InlineImageStore } from './InlineImageStore'

const MAILBOX_IDS = { drafts: 'mailbox-drafts', sent: 'mailbox-sent' }

function makeClient(server: FakeJmapServer, fetch?: FetchFunction): JmapClient {
  return createClient({
    sessionUrl: FAKE_SESSION_URL,
    fetch: fetch ?? server.fetch,
    methodCapabilities: METHOD_CAPABILITIES
  })
}

function draft(subject: string): EmailCreate {
  return {
    mailboxIds: { [MAILBOX_IDS.drafts]: true },
    keywords: { $draft: true, $seen: true },
    from: [{ name: null, email: 'alice@example.com' }],
    to: [{ name: null, email: 'bob@example.com' }],
    subject,
    bodyValues: { text: { value: subject } },
    textBody: [{ partId: 'text', type: 'text/plain' }]
  }
}

function serverWithDraft(): FakeJmapServer {
  return makeFakeJmapServer({
    emails: [
      makeEmail({
        id: 'draft-old',
        mailboxIds: { [MAILBOX_IDS.drafts]: true },
        keywords: { $draft: true, $seen: true },
        subject: 'Old version'
      })
    ]
  })
}

function subjectsOf(server: FakeJmapServer): (string | null)[] {
  return server.emails
    .filter(email => MAILBOX_IDS.drafts in email.mailboxIds)
    .map(email => email.subject)
}

/** Whether any request sent so far destroyed something */
function destroyCalls(server: FakeJmapServer): unknown[] {
  return server.requests
    .flatMap(request => request.methodCalls)
    .filter(([name, args]) => name === 'Email/set' && 'destroy' in args)
    .map(([, args]) => args.destroy)
}

/** A fetch losing the requests that destroy emails, while `failing` */
function losingDestroys(
  server: FakeJmapServer,
  state: { failing: boolean }
): FetchFunction {
  return async (input, init) => {
    const body = typeof init?.body === 'string' ? init.body : ''
    if (state.failing && body.includes('"destroy"')) {
      throw new TypeError('Network error')
    }
    return server.fetch(input, init)
  }
}

describe('saveDraft', () => {
  let warn: jest.SpyInstance

  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    warn.mockRestore()
  })

  it('creates the new version, then destroys the previous one in a second request', async () => {
    const server = serverWithDraft()
    const client = makeClient(server)

    const result = await saveDraft(
      client,
      FAKE_ACCOUNT_ID,
      draft('New version'),
      ['draft-old'],
      new InlineImageStore(client, FAKE_ACCOUNT_ID)
    )

    expect(subjectsOf(server)).toEqual(['New version'])
    expect(result.leftovers).toEqual([])
    const [save, destroy] = server.requests.slice(-2)
    expect(save?.methodCalls.map(([name]) => name)).toEqual([
      'Email/set',
      'Email/get'
    ])
    expect(save?.methodCalls[0]?.[1]).not.toHaveProperty('destroy')
    expect(destroy?.methodCalls).toEqual([
      [
        'Email/set',
        { accountId: FAKE_ACCOUNT_ID, destroy: ['draft-old'] },
        expect.any(String)
      ]
    ])
  })

  it('leaves the previous version untouched when the creation is refused', async () => {
    const server = serverWithDraft()
    server.setErrors.set('draft', 'overQuota')
    const client = makeClient(server)

    const saving = saveDraft(
      client,
      FAKE_ACCOUNT_ID,
      draft('Too big'),
      ['draft-old'],
      new InlineImageStore(client, FAKE_ACCOUNT_ID)
    )

    await expect(saving).rejects.toBeInstanceOf(JmapSetError)
    await expect(saving).rejects.toMatchObject({
      notCreated: { draft: { type: 'overQuota' } }
    })
    expect(subjectsOf(server)).toEqual(['Old version'])
    expect(destroyCalls(server)).toEqual([])
  })

  it('returns the previous version when its destruction is refused, and destroys it with the next save', async () => {
    const server = serverWithDraft()
    server.setErrors.set('draft-old', 'forbidden')
    const client = makeClient(server)
    const images = new InlineImageStore(client, FAKE_ACCOUNT_ID)

    const first = await saveDraft(
      client,
      FAKE_ACCOUNT_ID,
      draft('Second'),
      ['draft-old'],
      images
    )
    expect(first.leftovers).toEqual(['draft-old'])
    expect(subjectsOf(server)).toEqual(['Old version', 'Second'])

    server.setErrors.clear()
    const second = await saveDraft(
      client,
      FAKE_ACCOUNT_ID,
      draft('Third'),
      [first.emailId, ...first.leftovers],
      images
    )
    expect(second.leftovers).toEqual([])
    expect(subjectsOf(server)).toEqual(['Third'])
  })

  it('returns the previous version when the destroy request is lost', async () => {
    const server = serverWithDraft()
    const state = { failing: true }
    const client = makeClient(server, losingDestroys(server, state))
    const images = new InlineImageStore(client, FAKE_ACCOUNT_ID)

    const first = await saveDraft(
      client,
      FAKE_ACCOUNT_ID,
      draft('Second'),
      ['draft-old'],
      images
    )
    expect(first.leftovers).toEqual(['draft-old'])
    expect(subjectsOf(server)).toEqual(['Old version', 'Second'])

    state.failing = false
    const second = await saveDraft(
      client,
      FAKE_ACCOUNT_ID,
      draft('Third'),
      [first.emailId, ...first.leftovers],
      images
    )
    expect(second.leftovers).toEqual([])
    expect(subjectsOf(server)).toEqual(['Third'])
  })

  it('does not keep a previous version already gone', async () => {
    const server = makeFakeJmapServer()
    const client = makeClient(server)

    const result = await saveDraft(
      client,
      FAKE_ACCOUNT_ID,
      draft('Alone'),
      ['draft-destroyed-elsewhere'],
      new InlineImageStore(client, FAKE_ACCOUNT_ID)
    )

    expect(result.leftovers).toEqual([])
    expect(subjectsOf(server)).toEqual(['Alone'])
  })
})

describe('sendEmail', () => {
  it('keeps every version of the draft when the message is not created', async () => {
    const server = serverWithDraft()
    server.setErrors.set('message', 'tooLarge')
    const client = makeClient(server)

    const result = await sendEmail(
      client,
      FAKE_ACCOUNT_ID,
      'identity-alice',
      draft('Too large'),
      MAILBOX_IDS,
      ['draft-old']
    )

    expect(result).toMatchObject({
      ok: false,
      reason: 'tooLarge',
      draftId: null,
      leftovers: ['draft-old']
    })
    expect(subjectsOf(server)).toEqual(['Old version'])
    expect(destroyCalls(server)).toEqual([])
  })

  it('destroys every previous version of the draft once the message is created', async () => {
    const server = makeFakeJmapServer({
      emails: ['draft-old', 'draft-left'].map(id =>
        makeEmail({
          id,
          mailboxIds: { [MAILBOX_IDS.drafts]: true },
          keywords: { $draft: true, $seen: true }
        })
      )
    })
    const client = makeClient(server)

    const result = await sendEmail(
      client,
      FAKE_ACCOUNT_ID,
      'identity-alice',
      draft('Sent'),
      MAILBOX_IDS,
      ['draft-old', 'draft-left']
    )

    expect(result.ok).toBe(true)
    expect(subjectsOf(server)).toEqual([])
  })

  it('moves the sent message from Drafts to Sent', async () => {
    const server = makeFakeJmapServer()
    const client = makeClient(server)

    const result = await sendEmail(
      client,
      FAKE_ACCOUNT_ID,
      'identity-alice',
      draft('Sent'),
      MAILBOX_IDS,
      []
    )

    expect(result.ok).toBe(true)
    const sent = server.emails.find(email => email.subject === 'Sent')
    expect(sent?.mailboxIds).toEqual({ [MAILBOX_IDS.sent]: true })
    expect(sent?.keywords).toEqual({ $seen: true })
  })

  it('leaves the sent message in Drafts when there is no Sent folder', async () => {
    const server = makeFakeJmapServer()
    const client = makeClient(server)

    const result = await sendEmail(
      client,
      FAKE_ACCOUNT_ID,
      'identity-alice',
      draft('No Sent folder'),
      { drafts: MAILBOX_IDS.drafts, sent: null },
      []
    )

    expect(result.ok).toBe(true)
    const sent = server.emails.find(email => email.subject === 'No Sent folder')
    expect(sent?.mailboxIds).toEqual({ [MAILBOX_IDS.drafts]: true })
    expect(sent?.keywords).toEqual({ $seen: true })
  })
})

describe('readFailure', () => {
  it('names the addresses the server refused', () => {
    expect(
      readFailure({
        type: 'invalidRecipients',
        invalidRecipients: ['bob@example.com']
      })
    ).toEqual({
      reason: 'invalidRecipients',
      invalidRecipients: ['bob@example.com']
    })
  })

  it.each([
    ['Invalid mail address: a@-bad-.com in to header', 'a@-bad-.com'],
    [
      'Invalid mail address: <"x..y"@example.com> in cc header',
      '"x..y"@example.com'
    ]
  ])('reads the address named in %j', (description, address) => {
    expect(readFailure({ type: 'invalidArguments', description })).toEqual({
      reason: 'invalidRecipients',
      invalidRecipients: [address]
    })
  })

  it('reads a sending blocked until the domain is activated', () => {
    expect(
      readFailure({
        type: 'forbiddenToSend',
        description:
          'Domain activation is pending: mail DNS configuration is not validated'
      })
    ).toEqual({ reason: 'forbiddenToSend', invalidRecipients: [] })
  })

  it('keeps an invalidArguments that names no address generic', () => {
    expect(
      readFailure({ type: 'invalidArguments', description: 'Bad request' })
    ).toEqual({ reason: 'invalidArguments', invalidRecipients: [] })
  })

  it('reads a missing error as another failure', () => {
    expect(readFailure(undefined)).toEqual({
      reason: 'other',
      invalidRecipients: []
    })
  })
})

describe('buildEmail', () => {
  const message: ComposedMessage = {
    identityId: 'identity-alice',
    from: { name: 'Alice', email: 'alice@example.com' },
    to: [{ name: null, email: 'bob@example.com' }],
    subject: 'Options',
    editorHtml: '<p>Hello</p>',
    inReplyTo: null,
    references: null,
    readReceiptTo: 'alice@example.com',
    isImportant: true,
    identityReplyTo: [{ name: 'Alice', email: 'alice@example.com' }]
  }

  function build(
    input: ComposedMessage,
    purpose: BuildPurpose
  ): Promise<EmailCreate> {
    const server = makeFakeJmapServer()
    const images = new InlineImageStore(makeClient(server), FAKE_ACCOUNT_ID)
    return buildEmail(input, images, MAILBOX_IDS, purpose)
  }

  it('asks a read receipt and marks it important as tmail-flutter', async () => {
    const email = await build(message, 'send')

    expect(email).toMatchObject({
      'header:Disposition-Notification-To:asText': 'alice@example.com',
      'header:X-Priority:asText': '1',
      'header:Importance:asText': 'high',
      'header:Priority:asText': 'urgent'
    })
    // The delivering server writes Return-Path
    expect(
      Object.keys(email).filter(key => key.startsWith('header:Return-Path'))
    ).toEqual([])
    const plain = await build(
      { ...message, readReceiptTo: null, isImportant: false },
      'send'
    )
    expect(Object.keys(plain).filter(key => key.startsWith('header:'))).toEqual(
      []
    )
  })

  it('keeps the identity in the drafts and templates, not in the message sent', async () => {
    expect((await build(message, 'draft'))[IDENTITY_HEADER]).toBe(
      'identity-alice'
    )
    expect((await build(message, 'template'))[IDENTITY_HEADER]).toBe(
      'identity-alice'
    )
    expect(IDENTITY_HEADER in (await build(message, 'send'))).toBe(false)
  })

  it('names the user in Sender in the drafts and the message sent, never in templates', async () => {
    const team = {
      ...message,
      from: { name: 'Support', email: 'support@example.com' },
      sender: { name: 'Alice', email: 'alice@example.com' }
    }

    expect((await build(team, 'send')).sender).toEqual([
      { name: 'Alice', email: 'alice@example.com' }
    ])
    expect((await build(team, 'draft')).sender).toEqual([
      { name: 'Alice', email: 'alice@example.com' }
    ])
    expect('sender' in (await build(team, 'template'))).toBe(false)
    // Sent anonymously: only the team mailbox shows
    expect('sender' in (await build({ ...team, sender: null }, 'send'))).toBe(
      false
    )
  })

  it('sends with the Reply-To of the identity when none is typed, drafts without', async () => {
    expect((await build(message, 'send')).replyTo).toEqual([
      { name: 'Alice', email: 'alice@example.com' }
    ])
    expect((await build(message, 'draft')).replyTo).toBe(null)
    const typed = [{ name: null, email: 'replies@example.com' }]
    expect(
      (await build({ ...message, replyTo: typed }, 'send')).replyTo
    ).toEqual(typed)
  })

  it('sends the charset of a text file with its part, none for other files', async () => {
    const email = await build(
      {
        ...message,
        attachments: [
          {
            blobId: 'blob-notes',
            type: 'text/plain',
            name: 'notes.txt',
            size: 5,
            charset: 'ISO-8859-1'
          },
          {
            blobId: 'blob-report',
            type: 'application/pdf',
            name: 'report.pdf',
            size: 6,
            charset: null
          }
        ]
      },
      'send'
    )

    expect(email.attachments).toEqual([
      {
        blobId: 'blob-notes',
        type: 'text/plain',
        name: 'notes.txt',
        disposition: 'attachment',
        charset: 'ISO-8859-1'
      },
      {
        blobId: 'blob-report',
        type: 'application/pdf',
        name: 'report.pdf',
        disposition: 'attachment'
      }
    ])
  })

  it('uploads each quoted data: image once, however many times the draft is saved', async () => {
    // jsdom has no fetch: decode the data: URL as the browser would
    const originalFetch = globalThis.fetch
    globalThis.fetch = jest.fn(
      (url: string | URL | Request): Promise<Response> =>
        Promise.resolve(
          new Response(
            new Blob([url instanceof Request ? url.url : url.toString()], {
              type: 'image/png'
            })
          )
        )
    )
    const server = makeFakeJmapServer()
    let uploads = 0
    const counting: FetchFunction = (input, init) => {
      if (input.includes('/upload/')) uploads += 1
      return server.fetch(input, init)
    }
    const images = new InlineImageStore(
      makeClient(server, counting),
      FAKE_ACCOUNT_ID
    )
    const quoted = Array.from(
      { length: 10 },
      (_, index) =>
        `<img src="data:image/png;base64,${btoa(`image-${index}`)}">`
    ).join('')
    const reply = { ...message, editorHtml: `<p>Hi</p>${quoted}${quoted}` }

    const first = await buildEmail(reply, images, MAILBOX_IDS, 'draft')
    const second = await buildEmail(reply, images, MAILBOX_IDS, 'draft')

    expect(uploads).toBe(10)
    expect(images.toJSON()).toHaveLength(10)
    expect(second.attachments).toEqual(first.attachments)
    expect(first.attachments).toHaveLength(10)
    const html = Object.values(second.bodyValues ?? {})
      .map(part => part.value)
      .join('')
    expect(html).not.toContain('data:image')
    globalThis.fetch = originalFetch
  })

  it('names the client and the language of the UI on every email created', async () => {
    const described = {
      ...message,
      userAgent: 'Twake-Mail/1.2.3 Mozilla/5.0',
      language: 'fr'
    }
    const purposes: BuildPurpose[] = ['draft', 'template', 'send']
    for (const purpose of purposes) {
      const email = await build(described, purpose)
      expect(email).toMatchObject({
        'header:User-Agent:asText': 'Twake-Mail/1.2.3 Mozilla/5.0',
        'header:Accept-Language:asText': 'fr',
        htmlBody: [{ 'header:Content-Language:asText': 'fr' }],
        textBody: [{ 'header:Content-Language:asText': 'fr' }]
      })
      // RFC 8621: no Content-* header on the Email object, James refuses it
      expect(email).not.toHaveProperty(['header:Content-Language:asText'])
    }
  })
})

describe('mailUserAgent', () => {
  it('names Twake Mail and its version, then the browser', () => {
    expect(mailUserAgent('1.2.3', 'Mozilla/5.0 (X11; Linux x86_64)')).toBe(
      'Twake-Mail/1.2.3 Mozilla/5.0 (X11; Linux x86_64)'
    )
  })

  it('keeps the header on one line, and a version when none is known', () => {
    expect(mailUserAgent('', 'Mozilla/5.0\r\n  Gecko ')).toBe(
      'Twake-Mail/dev Mozilla/5.0 Gecko'
    )
    expect(mailUserAgent('1.2.3', '')).toBe('Twake-Mail/1.2.3')
  })
})

describe('identityReplyTo', () => {
  it('answers to the bare address of an identity named after it', () => {
    expect(
      identityReplyTo({
        name: 'alice@example.com',
        email: 'alice@example.com',
        replyTo: null
      })
    ).toEqual([{ name: null, email: 'alice@example.com' }])
  })

  it('names the Reply-To of the identity after it, else answers to the identity', () => {
    const identity = {
      name: 'Support',
      email: 'alice@example.com',
      // James leaves out the name it does not have
      replyTo: [{ email: 'replies@example.com' } as EmailAddress]
    }
    expect(identityReplyTo(identity)).toEqual([
      { name: 'Support', email: 'replies@example.com' }
    ])
    expect(identityReplyTo({ ...identity, replyTo: null })).toEqual([
      { name: 'Support', email: 'alice@example.com' }
    ])
    expect(identityReplyTo(undefined)).toEqual([])
  })
})

describe('ensureTemplatesMailbox', () => {
  /** Web Locks as a browser has them: one holder at a time per name */
  function installLocks(): () => void {
    const queues = new Map<string, Promise<unknown>>()
    const locks = {
      request: (
        name: string,
        task: () => Promise<unknown>
      ): Promise<unknown> => {
        const previous = queues.get(name) ?? Promise.resolve()
        const run = previous.then(task, task)
        queues.set(
          name,
          run.catch(() => undefined)
        )
        return run
      }
    }
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: locks
    })
    return () => {
      Reflect.deleteProperty(navigator, 'locks')
    }
  }

  function templatesFolders(server: FakeJmapServer): string[] {
    return server.mailboxes
      .filter(mailbox => mailbox.name === 'Templates')
      .map(mailbox => mailbox.id)
  }

  it('makes a single folder when two composers save their first template at once', async () => {
    const uninstall = installLocks()
    try {
      const server = makeFakeJmapServer()
      // Two tabs, two clients, the same account
      const ids = await Promise.all([
        ensureTemplatesMailbox(makeClient(server), FAKE_ACCOUNT_ID, null),
        ensureTemplatesMailbox(makeClient(server), FAKE_ACCOUNT_ID, null)
      ])

      expect(templatesFolders(server)).toHaveLength(1)
      expect(ids).toEqual([
        templatesFolders(server)[0],
        templatesFolders(server)[0]
      ])
    } finally {
      uninstall()
    }
  })

  it('reuses a folder made since the folders were read, whatever its case', async () => {
    const server = makeFakeJmapServer()
    server.mailboxes.push(makeMailbox({ id: 'late', name: 'templates' }))

    const id = await ensureTemplatesMailbox(
      makeClient(server),
      FAKE_ACCOUNT_ID,
      null
    )

    expect(id).toBe('late')
    expect(
      server.mailboxes.filter(m => m.name.toLowerCase() === 'templates')
    ).toHaveLength(1)
  })

  it('looks under the root of a team mailbox, not among the own folders', async () => {
    const server = makeFakeJmapServer({
      mailboxes: [
        makeMailbox({ id: 'own-templates', name: 'Templates' }),
        ...makeTeamMailboxes().filter(m => m.id !== 'team-templates')
      ]
    })

    const id = await ensureTemplatesMailbox(
      makeClient(server),
      FAKE_ACCOUNT_ID,
      'team'
    )

    expect(id).not.toBe('own-templates')
    expect(server.mailboxes.find(mailbox => mailbox.id === id)?.parentId).toBe(
      'team'
    )
  })
})

describe('isRequestTooLarge', () => {
  const problem = (limit?: string): JmapRequestError =>
    new JmapRequestError(
      {
        type: 'urn:ietf:params:jmap:error:limit',
        status: 400,
        ...(limit === undefined ? {} : { limit }),
        detail: 'Request size is exceeded'
      },
      400
    )

  it('recognizes the request refused for its size', () => {
    expect(isRequestTooLarge(problem('maxSizeRequest'))).toBe(true)
  })

  it('is false for another limit and for other errors', () => {
    expect(isRequestTooLarge(problem('maxCallsInRequest'))).toBe(false)
    expect(isRequestTooLarge(problem())).toBe(false)
    expect(isRequestTooLarge(new Error('boom'))).toBe(false)
  })
})
