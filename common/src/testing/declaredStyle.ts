/**
 * The value of `property` (`background-color`) as the style sheets write it
 * for `element`, `var(--x)` for instance: getComputedStyle gives the value it
 * resolves to, `rgb(…)`, since jsdom 31 as in browsers. The inline style wins,
 * then the last rule that matches, whatever its specificity; rules under a
 * media query are not read.
 */
export function declaredStyle(element: Element, property: string): string {
  const inline =
    element instanceof HTMLElement || element instanceof SVGElement
      ? element.style.getPropertyValue(property)
      : ''
  if (inline !== '') return inline
  let declared = ''
  for (const sheet of Array.from(element.ownerDocument.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules)) {
      if (!(rule instanceof CSSStyleRule) || !matches(element, rule)) continue
      const value = rule.style.getPropertyValue(property)
      if (value !== '') declared = value
    }
  }
  return declared
}

function matches(element: Element, rule: CSSStyleRule): boolean {
  try {
    return element.matches(rule.selectorText)
  } catch {
    // A pseudo-element (`::before`) is no selector of elements
    return false
  }
}
