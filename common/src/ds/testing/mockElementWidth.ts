/**
 * Replaces `ResizeObserver` with one that reports widths for the elements
 * that `matches` accepts only (virtuoso and MUI observe other nodes too),
 * 1024 px as soon as they are observed. Install it before the render, and
 * `restore` it once the observers are created.
 */
export function mockElementWidth(matches: (element: Element) => boolean): {
  reportWidth: (width: number) => void
  restore: () => void
} {
  const reports: ((width: number) => void)[] = []
  class ResizeObserverMock implements ResizeObserver {
    readonly #callback: ResizeObserverCallback
    constructor(callback: ResizeObserverCallback) {
      this.#callback = callback
    }
    observe(target: Element): void {
      if (!matches(target)) return
      const report = (width: number): void => {
        this.#callback(
          [{ target, contentRect: { width } } as ResizeObserverEntry],
          this
        )
      }
      reports.push(report)
      report(1024)
    }
    unobserve(): void {
      // nothing to stop
    }
    disconnect(): void {
      // nothing to stop
    }
  }
  const stub = globalThis.ResizeObserver
  globalThis.ResizeObserver = ResizeObserverMock
  return {
    reportWidth: width => {
      for (const report of reports) report(width)
    },
    restore: () => {
      globalThis.ResizeObserver = stub
    }
  }
}
