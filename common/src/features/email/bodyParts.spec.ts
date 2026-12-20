import { describe, expect, it } from 'vitest'
import { makeBodyPart } from '@common/testing/fakeJmapServer'

import { withoutBodyParts } from './bodyParts'

describe('withoutBodyParts', () => {
  it('leaves out of the attachments a part the server lists as the body too (#1394)', () => {
    const html = makeBodyPart({
      partId: '2',
      blobId: 'b2',
      type: 'text/html',
      disposition: 'inline'
    })
    const file = makeBodyPart({
      partId: '3',
      blobId: 'b3',
      type: 'application/pdf',
      name: 'invoice.pdf'
    })

    expect(
      withoutBodyParts({
        htmlBody: [html],
        textBody: [],
        attachments: [html, file]
      }).attachments
    ).toEqual([file])
  })

  it('keeps a named text file the server lists as the body too', () => {
    // An inline notes.txt after the body (Apple Mail): James puts it in the
    // body and in the attachments
    const body = makeBodyPart({ partId: '2', blobId: 'b2', type: 'text/plain' })
    const notes = makeBodyPart({
      partId: '3',
      blobId: 'b3',
      type: 'text/plain',
      name: 'notes.txt',
      disposition: 'inline'
    })

    expect(
      withoutBodyParts({
        htmlBody: [body, notes],
        textBody: [body, notes],
        attachments: [notes]
      }).attachments
    ).toEqual([notes])
  })
})
