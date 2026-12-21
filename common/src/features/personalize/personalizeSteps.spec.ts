import { parseSeenSteps } from './personalizeSteps'

describe('parseSeenSteps', () => {
  it('reads the stored list, nothing from a missing or broken value', () => {
    expect(parseSeenSteps('["split-view","future-step"]')).toEqual([
      'split-view',
      'future-step'
    ])
    expect(parseSeenSteps(null)).toEqual([])
    expect(parseSeenSteps('{')).toEqual([])
    expect(parseSeenSteps('{"seen":[]}')).toEqual([])
    expect(parseSeenSteps('["split-view",3]')).toEqual(['split-view'])
  })
})
