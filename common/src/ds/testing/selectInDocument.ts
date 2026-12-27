/**
 * Selects the content of `element` in `document` (the document of a frame),
 * as the user would, and tells it: jsdom lays nothing out, so the boxes of
 * the selected text are those of its empty body
 */
export function selectInDocument(document: Document, element: Element): void {
  const selection = document.getSelection()
  if (selection === null) throw new Error('No selection in the document')
  selection.selectAllChildren(element)
  const range = selection.getRangeAt(0)
  range.getClientRects = () => document.body.getClientRects()
  range.getBoundingClientRect = () => document.body.getBoundingClientRect()
  document.dispatchEvent(new Event('selectionchange'))
}
