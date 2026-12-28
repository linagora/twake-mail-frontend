import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { Identity } from '@linagora/jmap-client-ts'

import { sanitizeEmailHtml } from '@common/features/email/sanitizeEmailHtml'

import { SIGNATURE_PREFIX_CLASS } from './emailHtml'
import { keepOnlyComposerClasses } from './inlineBlockClasses'

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

/**
 * An HTML signature, shown in the page of the composer and of the settings:
 * sanitized as an email body (tags, attributes, CSS of tmail-flutter's
 * list), its images kept (the user's own, or PublicAsset URLs), without
 * style sheets, which would restyle the app, nor ids and classes other than
 * the composer's, which the app's style sheets and lookups would match (a
 * `u-pos-fixed` of twake-css drawing over Twake Mail)
 */
export function sanitizeSignature(html: string): string {
  const sanitized = sanitizeEmailHtml(html, { allowRemoteContent: true }).html
  const root = new DOMParser().parseFromString(
    `<body>${sanitized}</body>`,
    'text/html'
  ).body
  root.querySelectorAll('style').forEach(style => {
    style.remove()
  })
  keepOnlyComposerClasses(root)
  return root.innerHTML
}

/**
 * The signature block of an identity, as tmail-flutter writes it
 * (`asSignatureHtml`) but separated by `---` as the Figma: the HTML
 * signature, or the text one (escaped, its lines kept; tmail-flutter
 * inserts it raw). The text part keeps `-- ` (`SIGNATURE_PREFIX_CLASS`).
 * Null when the identity has none.
 */
export function signatureHtml(
  identity: Pick<Identity, 'htmlSignature' | 'textSignature'>
): string | null {
  const html = identity.htmlSignature.trim()
  const text = identity.textSignature.trim()
  if (html === '' && text === '') return null
  const content =
    html !== ''
      ? sanitizeSignature(html)
      : escapeHtml(text).replaceAll('\n', '<br>')
  return `<span class="${SIGNATURE_PREFIX_CLASS}">---</span><br>${content}<br>`
}

/** The editor HTML of the signature block (an inline HtmlBlock) */
export function signatureBlock(html: string): string {
  return `<div data-html-block="signature" data-html-block-display="inline">${html}</div>`
}

/**
 * The editor HTML without its signature: the block this composer writes
 * (`data-html-block="signature"`) and tmail-flutter's `tmail-signature`
 * wrapper. A signature quoted in an older email (inside a quote block) is
 * content, not the signature of the message, and stays.
 */
export function removeSignatures(html: string): string {
  if (!/data-html-block="signature"|tmail-signature/i.test(html)) return html
  const root = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    'text/html'
  ).body
  root
    .querySelectorAll('[data-html-block="signature"], .tmail-signature')
    .forEach(signature => {
      if (signature.closest('[data-html-block="quote"]') === null) {
        signature.remove()
      }
    })
  return root.innerHTML
}

/** The editable quote (QuoteBlock): a signature in it is quoted content */
const QUOTE_NODE = 'quoteBlock'

function findNode(
  editor: Editor,
  matches: (node: ProseMirrorNode) => boolean
): { pos: number; size: number } | null {
  let found: { pos: number; size: number } | null = null
  editor.state.doc.descendants((node, pos) => {
    if (found) return false
    if (matches(node)) {
      found = { pos, size: node.nodeSize }
      return false
    }
    return node.type.name !== QUOTE_NODE
  })
  return found
}

function findSignature(editor: Editor): { pos: number; size: number } | null {
  return findNode(
    editor,
    node => node.type.name === 'htmlBlock' && node.attrs.kind === 'signature'
  )
}

/**
 * Puts the signature of the new identity in place of the current one. A
 * message without one gets it above the quote, like tmail-flutter (which
 * has no setting for it), or at the end. Whatever the user has typed, the
 * selection included, stays as it is.
 */
export function replaceSignature(editor: Editor, html: string | null): void {
  const current = findSignature(editor)
  if (current) {
    const { tr } = editor.state
    if (html === null) {
      tr.delete(current.pos, current.pos + current.size)
    } else {
      tr.setNodeAttribute(current.pos, 'html', html)
    }
    editor.view.dispatch(tr)
    return
  }
  if (html === null) return
  const quote = findNode(editor, node => node.type.name === QUOTE_NODE)
  const node = editor.schema.nodes.htmlBlock?.create({
    html,
    kind: 'signature',
    display: 'inline'
  })
  if (!node) return
  // A plain insertion: the caret and what is typed stay where they are
  // (`insertContentAt` would move the caret after the signature)
  const position = quote ? quote.pos : editor.state.doc.content.size
  editor.view.dispatch(editor.state.tr.insert(position, node))
}
