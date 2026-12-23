import {
  EMPTY_SEARCH_FILTER,
  type SearchFilter
} from '@common/features/search/searchFilter'

import { quickActionsFor } from './quickActions'

function search(overrides: Partial<SearchFilter>): SearchFilter {
  return { ...EMPTY_SEARCH_FILTER, text: 'invoices', ...overrides }
}

describe('quickActionsFor', () => {
  it('offers to mark as read, then sort the sender, then the to-do, for unread emails of one sender', () => {
    expect(
      quickActionsFor(search({ unread: true, from: ['bob@example.com'] }))
    ).toEqual(['markRead', 'sortFuture', 'todo'])
  })

  it('offers to mark as read first for unread emails, completed with the to-do and the label', () => {
    expect(quickActionsFor(search({ unread: true }))).toEqual([
      'markRead',
      'todo',
      'label'
    ])
  })

  it('offers to sort the future emails of a search on one sender, completed with the to-do and the label', () => {
    expect(quickActionsFor(search({ from: ['bob@example.com'] }))).toEqual([
      'sortFuture',
      'todo',
      'label'
    ])
  })

  it('completes a plain search with the to-do, the label and the move', () => {
    expect(quickActionsFor(search({}))).toEqual(['todo', 'label', 'move'])
  })

  it('does not offer to sort the future emails of several senders', () => {
    expect(
      quickActionsFor(
        search({ from: ['bob@example.com', 'alice@example.com'] })
      )
    ).toEqual(['todo', 'label', 'move'])
  })

  it('never offers more than three', () => {
    const filters = [
      search({ unread: true, from: ['bob@example.com'] }),
      search({ unread: true }),
      search({ from: ['bob@example.com'] }),
      search({})
    ]
    for (const filter of filters) {
      expect(quickActionsFor(filter).length).toBeLessThanOrEqual(3)
    }
  })

  it('offers each action once', () => {
    const actions = quickActionsFor(
      search({ unread: true, from: ['bob@example.com'] })
    )
    expect(new Set(actions).size).toBe(actions.length)
  })

  it('does not depend on the order of the results', () => {
    expect(quickActionsFor(search({ sort: 'oldest' }))).toEqual(
      quickActionsFor(search({ sort: 'sizeDescending' }))
    )
  })
})
