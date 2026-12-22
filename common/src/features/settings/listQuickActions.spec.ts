import {
  DEFAULT_LIST_QUICK_ACTIONS,
  parseListQuickActions,
  serializeListQuickActions
} from './listQuickActions'

describe('parseListQuickActions', () => {
  it('gives the buttons the list had before when the user chose none', () => {
    expect(parseListQuickActions(undefined)).toEqual(DEFAULT_LIST_QUICK_ACTIONS)
  })

  it('keeps the order of the user', () => {
    expect(parseListQuickActions('archive,toggle-seen,remove')).toEqual([
      'archive',
      'toggle-seen',
      'remove'
    ])
  })

  it('shows no quick action when the user emptied them all', () => {
    expect(parseListQuickActions('')).toEqual([])
  })

  it('skips the unknown and repeated actions, then keeps 4', () => {
    expect(
      parseListQuickActions('snooze, archive,archive,spam,move,label-as,remove')
    ).toEqual(['archive', 'spam', 'move', 'label-as'])
  })
})

describe('serializeListQuickActions', () => {
  it('writes the ids in their order, 4 at most', () => {
    expect(
      serializeListQuickActions([
        'spam',
        'archive',
        'move',
        'remove',
        'label-as'
      ])
    ).toBe('spam,archive,move,remove')
    expect(serializeListQuickActions([])).toBe('')
  })
})

describe('serializeListQuickActions with the stored value', () => {
  it('keeps the ids a newer version of the app wrote, after the chosen ones', () => {
    expect(
      serializeListQuickActions(['archive', 'move'], 'snooze,remove,snooze')
    ).toBe('archive,move,snooze')
  })
})
