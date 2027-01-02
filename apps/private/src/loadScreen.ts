import { failedChunk } from '@common/app/failedChunk'

/** A screen of its own chunk, or why the chunk did not load */
export type LoadedScreen<T> =
  { ok: true; value: T } | { ok: false; error: unknown }

/**
 * Loads the chunk of a screen before the first render of the app, instead of
 * a `lazy` component behind `<Suspense>`: React holds the content of a
 * boundary that showed its fallback for up to 300 ms (its reveal throttle),
 * even when the chunk was in the cache, and a login waits for that commit.
 * A chunk that does not load is told (`failedChunk`), then rendered as the
 * crash screen of the app, whose Retry reloads the page (`ScreenLoadFailed`).
 */
export async function loadScreen<T>(
  load: () => Promise<T>
): Promise<LoadedScreen<T>> {
  try {
    return { ok: true, value: await load().catch(failedChunk) }
  } catch (error: unknown) {
    return { ok: false, error }
  }
}
