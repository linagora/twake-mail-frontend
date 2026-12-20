import { describe, expect, it } from 'vitest'
import { createClient, type JmapClient } from '@linagora/jmap-client-ts'
import { METHOD_CAPABILITIES } from '@common/jmap/methodCapabilities'

import {
  FAKE_ACCOUNT_ID,
  FAKE_SESSION_URL,
  makeBodyPart,
  makeEmailWithBody,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'

import { loadDraftContent } from './composerContent'
import { InlineImageStore } from './InlineImageStore'
import { loadReplyContent, type ReplyLabels } from './replyContent'
import { makeIsSelf } from './replyRecipients'

const LABELS: ReplyLabels = {
  quote: {
    replyHeader: (date, address) => `On ${date}, ${address} wrote:`,
    dateTime: (date, time) => `${date} at ${time}`,
    forwarded: 'Forwarded message',
    subject: 'Subject',
    date: 'Date',
    from: 'From',
    to: 'To',
    cc: 'Cc',
    bcc: 'Bcc',
    replyTo: 'Reply to'
  },
  replyPrefix: 'Re:',
  forwardPrefix: 'Fwd:'
}

/** An email whose HTML body the server also lists, nameless, among its attachments (#1394) */
function serverWithBodyAsAttachment(): FakeJmapServer {
  return makeFakeJmapServer({
    emails: [
      makeEmailWithBody(
        {
          id: 'e1',
          attachments: [
            makeBodyPart({
              partId: '1',
              blobId: 'blob-body',
              type: 'text/html',
              disposition: 'inline'
            })
          ]
        },
        { html: '<p>Your build has one issue</p>' }
      )
    ]
  })
}

function makeClient(server: FakeJmapServer): JmapClient {
  return createClient({
    sessionUrl: FAKE_SESSION_URL,
    fetch: server.fetch,
    methodCapabilities: METHOD_CAPABILITIES
  })
}

describe('the body the server lists among the attachments', () => {
  it('is not attached to a forward', async () => {
    const client = makeClient(serverWithBodyAsAttachment())

    const content = await loadReplyContent(
      client,
      FAKE_ACCOUNT_ID,
      { emailId: 'e1', action: 'forward' },
      [],
      [],
      new InlineImageStore(client, FAKE_ACCOUNT_ID),
      LABELS,
      'en',
      makeIsSelf([]),
      () => false
    )

    expect(content.attachments).toEqual([])
  })

  it('is not attached to an email edited as new', async () => {
    const client = makeClient(serverWithBodyAsAttachment())

    const content = await loadDraftContent(
      client,
      FAKE_ACCOUNT_ID,
      'e1',
      [],
      new InlineImageStore(client, FAKE_ACCOUNT_ID),
      { asNew: true }
    )

    expect(content.attachments).toEqual([])
  })
})
