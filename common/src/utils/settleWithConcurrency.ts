/**
 * `Promise.allSettled(items.map(task))`, with at most `limit` tasks in
 * flight: the next item starts when one ends. The results keep the order of
 * the items.
 */
export async function settleWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  const results = new Array<PromiseSettledResult<R>>(items.length)
  // One queue for every worker: each takes the next item when it is free
  const queue = items.entries()
  const worker = async (): Promise<void> => {
    for (const [index, item] of queue) {
      try {
        results[index] = { status: 'fulfilled', value: await task(item) }
      } catch (reason: unknown) {
        results[index] = { status: 'rejected', reason }
      }
    }
  }
  const workerCount = Math.max(1, Math.min(limit, items.length))
  await Promise.all(Array.from({ length: workerCount }, worker))
  return results
}
