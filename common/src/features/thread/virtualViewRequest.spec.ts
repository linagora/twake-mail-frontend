import { virtualViewRequest } from './virtualViewRequest'

const STARRED = {
  filter: { hasKeyword: '$flagged' },
  sort: [{ property: 'receivedAt', isAscending: false }],
  isListFiltered: true
} as const

describe('virtualViewRequest', () => {
  it('keeps the request of the view without conversations', () => {
    expect(virtualViewRequest(STARRED, false, ['trash', 'spam'])).toBe(STARRED)
  })

  it('groups the emails by conversation, out of the Trash and the Spam', () => {
    expect(virtualViewRequest(STARRED, true, ['trash', 'spam'])).toEqual({
      filter: {
        operator: 'AND',
        conditions: [
          { hasKeyword: '$flagged' },
          { inMailboxOtherThan: ['trash', 'spam'] }
        ]
      },
      sort: STARRED.sort,
      isListFiltered: true,
      collapseThreads: true
    })
  })

  it('groups them alone when the account has neither Trash nor Spam', () => {
    expect(virtualViewRequest(STARRED, true, [])).toEqual({
      ...STARRED,
      collapseThreads: true
    })
  })
})
