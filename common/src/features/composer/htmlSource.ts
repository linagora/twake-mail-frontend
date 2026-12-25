import type { Editor } from '@tiptap/core'

import { sanitizeDraftHtml } from './draftHtml'
import { getEditorHtml } from './editorHtml'
import { blockRemoteImages, fromEmailHtml, toEmailHtml } from './emailHtml'

/** What "Edit as HTML" shows: the body of the email as it would be sent */
export function toHtmlSource(editor: Editor): string {
  return toEmailHtml(getEditorHtml(editor))
}

/**
 * The editor HTML of what the user typed as HTML, read as a draft opened from
 * the server: sanitized, the user's own blocks (signature, quote, Drive cards)
 * given back, the inline images shown by their Content-ID
 */
export function fromHtmlSource(
  source: string,
  {
    urlFor,
    isBlockingImages
  }: {
    urlFor: (cid: string) => string | null
    /** The remote images of the message wait for the user */
    isBlockingImages: boolean
  }
): string {
  const html = fromEmailHtml(sanitizeDraftHtml(source), urlFor)
  return isBlockingImages ? blockRemoteImages(html) : html
}
