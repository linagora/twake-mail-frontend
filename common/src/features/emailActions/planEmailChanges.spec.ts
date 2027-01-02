import {
  countMails,
  planEmailChanges,
  toEmailPatch,
  undoEmailChanges,
  type TargetEmail
} from './planEmailChanges'

const inInbox: TargetEmail = {
  id: 'e1',
  mailboxIds: { inbox: true },
  keywords: {}
}
const readInInbox: TargetEmail = {
  id: 'e2',
  mailboxIds: { inbox: true },
  keywords: { $seen: true }
}

describe('planEmailChanges', () => {
  it('moves an email out of the folder shown, path by path', () => {
    const [change] = planEmailChanges([inInbox], {
      kind: 'move',
      from: 'inbox',
      to: 'archive'
    })

    expect(change?.after).toEqual({
      id: 'e1',
      mailboxIds: { archive: true },
      keywords: {}
    })
    expect(change && toEmailPatch(change)).toEqual({
      'mailboxIds/inbox': null,
      'mailboxIds/archive': true
    })
  })

  it('keeps the other mailboxes of an email moved out of one of them', () => {
    const [change] = planEmailChanges(
      [{ ...inInbox, mailboxIds: { inbox: true, work: true } }],
      { kind: 'move', from: 'work', to: 'archive' }
    )

    expect(change?.after?.mailboxIds).toEqual({ inbox: true, archive: true })
  })

  it('takes an email out of all its mailboxes when not in the one given', () => {
    const [change] = planEmailChanges(
      [{ ...inInbox, mailboxIds: { a: true, b: true } }],
      { kind: 'move', from: null, to: 'trash' }
    )

    expect(change && toEmailPatch(change)).toEqual({
      'mailboxIds/a': null,
      'mailboxIds/b': null,
      'mailboxIds/trash': true
    })
  })

  it('marks an email read when moving it to spam', () => {
    const [change] = planEmailChanges([inInbox], {
      kind: 'move',
      from: 'inbox',
      to: 'spam',
      markSeen: true
    })

    expect(change && toEmailPatch(change)).toEqual({
      'mailboxIds/inbox': null,
      'mailboxIds/spam': true,
      'keywords/$seen': true
    })
  })

  it('leaves out the emails already in the state asked', () => {
    const changes = planEmailChanges([inInbox, readInInbox, inInbox], {
      kind: 'keyword',
      keyword: '$seen',
      isSet: true
    })

    expect(changes.map(change => change.before.id)).toEqual(['e1'])
    expect(changes[0] && toEmailPatch(changes[0])).toEqual({
      'keywords/$seen': true
    })
  })

  it('sets and takes off several keywords in one patch', () => {
    const [change] = planEmailChanges([readInInbox], {
      kind: 'keywords',
      keywords: { first: true, second: true, $seen: false }
    })

    expect(change && toEmailPatch(change)).toEqual({
      'keywords/$seen': null,
      'keywords/first': true,
      'keywords/second': true
    })
  })

  it('destroys emails with no patch', () => {
    const [change] = planEmailChanges([inInbox], { kind: 'destroy' })

    expect(change?.after).toBe(null)
    expect(change && toEmailPatch(change)).toBe(null)
  })
})

describe('undoEmailChanges', () => {
  const notCached = (): null => null

  it('undoes moves and keywords, not destructions', () => {
    const moved = planEmailChanges([inInbox], {
      kind: 'move',
      from: 'inbox',
      to: 'archive'
    })
    const destroyed = planEmailChanges([readInInbox], { kind: 'destroy' })

    const inverse = undoEmailChanges([...moved, ...destroyed], notCached)

    expect(inverse).toHaveLength(1)
    expect(inverse[0]?.after).toEqual(inInbox)
    expect(inverse[0] && toEmailPatch(inverse[0])).toEqual({
      'mailboxIds/archive': null,
      'mailboxIds/inbox': true
    })
  })

  it('puts back in its folder only an email moved again meanwhile', () => {
    const moved = planEmailChanges([inInbox], {
      kind: 'move',
      from: 'inbox',
      to: 'trash'
    })
    const movedAgain: TargetEmail = {
      ...inInbox,
      mailboxIds: { archive: true }
    }

    const [undo] = undoEmailChanges(moved, () => movedAgain)

    expect(undo?.after?.mailboxIds).toEqual({ inbox: true })
    expect(undo && toEmailPatch(undo)).toEqual({
      'mailboxIds/archive': null,
      'mailboxIds/inbox': true
    })
  })

  it('keeps a mailbox added meanwhile when still where it was moved', () => {
    const moved = planEmailChanges([inInbox], {
      kind: 'move',
      from: 'inbox',
      to: 'trash'
    })
    const alsoInWork: TargetEmail = {
      ...inInbox,
      mailboxIds: { trash: true, work: true }
    }

    const [undo] = undoEmailChanges(moved, () => alsoInWork)

    expect(undo && toEmailPatch(undo)).toEqual({
      'mailboxIds/trash': null,
      'mailboxIds/inbox': true
    })
  })

  it('leaves out an email already back where it was', () => {
    const moved = planEmailChanges([inInbox], {
      kind: 'move',
      from: 'inbox',
      to: 'trash'
    })

    expect(undoEmailChanges(moved, () => inInbox)).toEqual([])
  })

  it('undoes a keyword without moving back an email moved meanwhile', () => {
    const read = planEmailChanges([inInbox], {
      kind: 'keyword',
      keyword: '$seen',
      isSet: true
    })
    const readInArchive: TargetEmail = {
      ...inInbox,
      mailboxIds: { archive: true },
      keywords: { $seen: true, $flagged: true }
    }

    const [undo] = undoEmailChanges(read, () => readInArchive)

    expect(undo && toEmailPatch(undo)).toEqual({ 'keywords/$seen': null })
  })
})

describe('countMails', () => {
  it('counts once the copies of one Message-ID, and each email without one', () => {
    const copy = (id: string, messageId: string[] | null): TargetEmail => ({
      ...inInbox,
      id,
      messageId
    })

    expect(
      countMails([
        copy('a', ['news@example.com']),
        copy('b', ['news@example.com']),
        copy('c', ['other@example.com']),
        copy('d', null),
        copy('e', null)
      ])
    ).toBe(4)
  })
})
