// The screen that jsdomScreen gives jsdom
if (window.innerWidth !== 1280) {
  throw new Error(
    `jsdom no longer takes the screen of jsdomScreen: ${window.innerWidth} px`
  )
}

// Without matchMedia, as before jsdom 31, the specs see a desktop without
// hover (useScreenSize, useRowActivation) and set another screen themselves
// (mockViewport)
Reflect.deleteProperty(window, 'matchMedia')

// jsdom has no layout engine, hence no ResizeObserver, which MUI uses to
// measure some components
class ResizeObserverStub implements ResizeObserver {
  observe(): void {
    // nothing to measure without layout
  }
  unobserve(): void {
    // nothing to measure without layout
  }
  disconnect(): void {
    // nothing to measure without layout
  }
}

globalThis.ResizeObserver = ResizeObserverStub

// jsdom has no layout either for ranges and points, which ProseMirror (the
// rich text editor) reads to scroll the selection into view
const emptyRects = (): DOMRectList => Object.assign([], { item: () => null })
Range.prototype.getClientRects = emptyRects
Range.prototype.getBoundingClientRect = (): DOMRect => new DOMRect()
document.elementFromPoint = (): Element | null => null

// Nor scrolling: the active option of a combobox is scrolled into view
Element.prototype.scrollIntoView = (): void => undefined
Element.prototype.scrollTo = (): void => undefined
