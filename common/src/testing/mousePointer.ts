/**
 * jsdom has no layout: `document.elementFromPoint` (null in
 * `setupDomTests`) gives `element` from now on, as if the mouse pointer
 * rested over it, wherever the events say it is
 */
export function pointMouseAt(element: Element | null): void {
  document.elementFromPoint = (): Element | null => element
}
