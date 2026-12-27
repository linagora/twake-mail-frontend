import {
  CONVERSATION_PAGE_SIZE,
  conversationSlots,
  initiallyExpanded,
  initiallyShown,
  MAX_EXPANDED_UNREAD,
  revealedOfGap
} from './conversationWindow'

const SEEN_KEYWORDS: Record<string, true> = { $seen: true }
const NO_KEYWORDS: Record<string, true> = {}

function makeEmails(
  count: number,
  isSeen: (index: number) => boolean = () => true
): { id: string; keywords: Record<string, true> }[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `e${index}`,
    keywords: isSeen(index) ? SEEN_KEYWORDS : NO_KEYWORDS
  }))
}

describe('initiallyExpanded', () => {
  it('expands the unread messages, the last and the opened one', () => {
    const emails = makeEmails(4, index => index !== 1)

    expect([...initiallyExpanded(emails, 'e0')].sort()).toEqual([
      'e0',
      'e1',
      'e3'
    ])
  })

  it(`expands the first ${MAX_EXPANDED_UNREAD} unread messages only, however many (#1446)`, () => {
    const emails = makeEmails(500, () => false)

    expect([...initiallyExpanded(emails, 'e499')]).toEqual([
      ...Array.from({ length: MAX_EXPANDED_UNREAD }, (_, index) => `e${index}`),
      'e499'
    ])
  })
})

describe('the window of a conversation', () => {
  it('shows a short conversation whole', () => {
    const emails = makeEmails(CONVERSATION_PAGE_SIZE + 1)
    const shown = initiallyShown(emails, [])

    expect(
      conversationSlots(emails, id => shown.has(id)).every(
        slot => slot.kind === 'message'
      )
    ).toBe(true)
  })

  it('shows the first message, the last ones and the pinned ones, the others in gaps', () => {
    const emails = makeEmails(100)
    const shown = initiallyShown(emails, ['e10'])

    const slots = conversationSlots(emails, id => shown.has(id))

    expect(
      slots.map(slot =>
        slot.kind === 'gap' ? `gap ${slot.ids.length}` : slot.email.id
      )
    ).toEqual([
      'e0',
      'gap 9',
      'e10',
      `gap ${100 - 11 - CONVERSATION_PAGE_SIZE}`,
      ...emails.slice(-CONVERSATION_PAGE_SIZE).map(email => email.id)
    ])
  })

  it('shows a page of a gap at a time, the closest to the messages below it', () => {
    const ids = Array.from({ length: 50 }, (_, index) => `e${index}`)

    expect(revealedOfGap(ids)).toEqual(ids.slice(-CONVERSATION_PAGE_SIZE))
    expect(revealedOfGap(ids.slice(0, 3))).toEqual(['e0', 'e1', 'e2'])
  })
})
