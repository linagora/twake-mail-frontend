import { makeMailbox } from '@common/testing/fakeJmapServer'

import {
  canPatchMailboxes,
  patchMailboxes,
  toMailboxPatch,
  type MailboxChanges
} from './patchMailboxes'
import { MAILBOX_PROPERTIES, type MailboxListData } from './queries'

function data(state = 'm1'): MailboxListData {
  return {
    state,
    list: [
      makeMailbox({
        id: 'inbox',
        name: 'INBOX',
        role: 'inbox',
        unreadEmails: 2
      }),
      makeMailbox({ id: 'projects', name: 'Projects' })
    ]
  }
}

function changes(overrides: Partial<MailboxChanges> = {}): MailboxChanges {
  return {
    changed: [],
    destroyed: [],
    oldState: 'm1',
    newState: 'm2',
    ...overrides
  }
}

describe('patchMailboxes', () => {
  it('replaces the updated mailboxes and moves to the new state', () => {
    const patched = patchMailboxes(
      data(),
      changes({
        changed: [
          makeMailbox({
            id: 'inbox',
            name: 'INBOX',
            role: 'inbox',
            unreadEmails: 5
          })
        ]
      })
    )

    expect(patched.state).toBe('m2')
    expect(
      patched.list.map(mailbox => [mailbox.id, mailbox.unreadEmails])
    ).toEqual([
      ['inbox', 5],
      ['projects', 0]
    ])
  })

  it('keeps the properties the changes do not tell', () => {
    const before = data()

    const patched = patchMailboxes(
      before,
      changes({ changed: [{ id: 'inbox', unreadEmails: 5 }] })
    )

    expect(patched.list[0]).toEqual({ ...before.list[0], unreadEmails: 5 })
  })

  it('leaves out a mailbox that is not cached without all its properties', () => {
    const patched = patchMailboxes(
      data(),
      changes({ changed: [{ id: 'travel', unreadEmails: 5 }] })
    )

    expect(patched.list.map(mailbox => mailbox.id)).toEqual([
      'inbox',
      'projects'
    ])
  })

  it('adds the created mailboxes and removes the destroyed ones', () => {
    const patched = patchMailboxes(
      data(),
      changes({
        changed: [makeMailbox({ id: 'travel', name: 'Travel' })],
        destroyed: ['projects']
      })
    )

    expect(patched.list.map(mailbox => mailbox.id)).toEqual(['inbox', 'travel'])
  })

  it('keeps the mailboxes refetched since the changes started', () => {
    const refetched = data('m9')

    const patched = patchMailboxes(
      refetched,
      changes({
        changed: [{ id: 'inbox', unreadEmails: 5 }],
        destroyed: ['projects']
      })
    )

    expect(patched).toEqual(refetched)
  })
})

describe('canPatchMailboxes', () => {
  it('takes some properties of a cached mailbox, or a whole one', () => {
    expect(
      canPatchMailboxes(
        data(),
        changes({
          changed: [
            { id: 'inbox', unreadEmails: 5 },
            makeMailbox({ id: 'travel', name: 'Travel' })
          ]
        })
      )
    ).toBe(true)
  })

  it('refuses some properties of a mailbox that is not cached', () => {
    expect(
      canPatchMailboxes(
        data(),
        changes({ changed: [{ id: 'travel', unreadEmails: 5 }] })
      )
    ).toBe(false)
  })

  it('refuses changes that start from another state than the cached one', () => {
    expect(canPatchMailboxes(data('m9'), changes())).toBe(false)
  })

  it('takes changes the cache already has', () => {
    expect(canPatchMailboxes(data('m2'), changes())).toBe(true)
  })
})

describe('toMailboxPatch', () => {
  it('has only the properties asked for that the app reads', () => {
    const answer = {
      id: 'inbox',
      totalEmails: 7,
      unreadEmails: 5,
      totalThreads: 7,
      unreadThreads: 5
    }

    expect(
      toMailboxPatch(answer, [
        'totalEmails',
        'unreadEmails',
        'totalThreads',
        'unreadThreads'
      ])
    ).toEqual({ id: 'inbox', totalEmails: 7, unreadEmails: 5 })
  })

  it('empties a property asked for that the server left out', () => {
    expect(
      toMailboxPatch({ id: 'work', name: 'Work' }, ['name', 'parentId'])
    ).toEqual({ id: 'work', name: 'Work', parentId: null })
  })

  it('has every property the app reads, and no other, of a whole mailbox', () => {
    const { parentId, role, ...answer } = makeMailbox({
      id: 'work',
      name: 'Work',
      rights: { 'bob@example.com': ['l', 'r'] }
    })

    const patch = toMailboxPatch(answer, null)

    expect(Object.keys(patch).sort()).toEqual([...MAILBOX_PROPERTIES].sort())
    expect(patch).toMatchObject({ parentId, role })
  })
})
