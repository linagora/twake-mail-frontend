import { DRIVE_CARD_CLASS } from '@common/features/drive/driveCard'

import { SIGNATURE_CLASS, SIGNATURE_PREFIX_CLASS } from './emailHtml'

/**
 * The classes the composer itself writes in its inline blocks: any other
 * class or id would be matched by the style sheets and the lookups of the
 * app, since these blocks render in its page (a `u-pos-fixed` of twake-css
 * drawing over Twake Mail)
 */
const INLINE_BLOCK_CLASSES: ReadonlySet<string> = new Set([
  SIGNATURE_CLASS,
  SIGNATURE_PREFIX_CLASS,
  DRIVE_CARD_CLASS
])

/** The element and its descendants without ids nor classes of their own */
export function keepOnlyComposerClasses(element: Element): void {
  ;[element, ...element.querySelectorAll('*')].forEach(node => {
    node.removeAttribute('id')
    const kept = Array.from(node.classList).filter(name =>
      INLINE_BLOCK_CLASSES.has(name)
    )
    if (kept.length > 0) node.setAttribute('class', kept.join(' '))
    else node.removeAttribute('class')
  })
}
