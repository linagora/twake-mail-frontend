import { describe, expect, it } from 'vitest'
import { makeIdentity } from '@common/testing/fakeJmapServer'

import { fingerprint, newMessageContent } from './composerContent'

describe('newMessageContent', () => {
  const identities = [
    makeIdentity({ id: 'alice', email: 'alice@example.com' }),
    makeIdentity({ id: 'team', email: 'Team@example.com', name: 'team' })
  ]

  it('writes from the default identity', () => {
    expect(newMessageContent(identities).identityId).toBe('alice')
  })

  it('writes from the identity of an address, without case', () => {
    expect(
      newMessageContent(identities, undefined, 'team@example.com').identityId
    ).toBe('team')
  })

  it('falls back to the default identity when no identity has the address', () => {
    expect(
      newMessageContent(identities, undefined, 'other@example.com').identityId
    ).toBe('alice')
  })
})

describe('fingerprint', () => {
  const recipients = { to: [], cc: [], bcc: [], replyTo: [] }

  it('takes empty lines at the end of the body for no change', () => {
    // A click below the quote adds one, the user has written nothing
    expect(fingerprint(null, recipients, 'Hi', '<p>Hello</p><p></p>', [])).toBe(
      fingerprint(null, recipients, 'Hi', '<p>Hello</p>', [])
    )
  })

  it('takes several of them for none either', () => {
    expect(
      fingerprint(null, recipients, 'Hi', '<p>Hello</p><p></p><p></p>', [])
    ).toBe(fingerprint(null, recipients, 'Hi', '<p>Hello</p>', []))
  })

  it('takes any other change of the body for one', () => {
    expect(
      fingerprint(null, recipients, 'Hi', '<p>Hello</p><p>A</p>', [])
    ).not.toBe(fingerprint(null, recipients, 'Hi', '<p>Hello</p>', []))
  })
})
