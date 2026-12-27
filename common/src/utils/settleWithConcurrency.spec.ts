import { settleWithConcurrency } from './settleWithConcurrency'

describe('settleWithConcurrency', () => {
  it('runs at most the limit of tasks at once', async () => {
    let running = 0
    let mostRunning = 0
    const items = Array.from({ length: 1000 }, (_, index) => index)

    await settleWithConcurrency(items, 4, async item => {
      running += 1
      mostRunning = Math.max(mostRunning, running)
      await new Promise(resolve => setTimeout(resolve, 0))
      running -= 1
      return item
    })

    expect(mostRunning).toBe(4)
  })

  it('settles every item, in the order of the items', async () => {
    const results = await settleWithConcurrency(
      [3, 1, 2, 0],
      2,
      async delay => {
        await new Promise(resolve => setTimeout(resolve, delay))
        if (delay === 1) throw new Error('failed')
        return delay * 10
      }
    )

    expect(results).toEqual([
      { status: 'fulfilled', value: 30 },
      { status: 'rejected', reason: new Error('failed') },
      { status: 'fulfilled', value: 20 },
      { status: 'fulfilled', value: 0 }
    ])
  })

  it('settles nothing without items', async () => {
    expect(
      await settleWithConcurrency([], 4, () => Promise.resolve(1))
    ).toEqual([])
  })
})
