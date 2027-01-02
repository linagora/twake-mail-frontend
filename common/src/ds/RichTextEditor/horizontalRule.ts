// Upstream to twake-ui: with RichTextEditor.
import { Node } from '@tiptap/core'

/**
 * Keeps the `<hr>` of a message read as HTML (a draft, a paste, the HTML
 * typed by its author). Unlike TipTap's HorizontalRule, typing `---` stays
 * text: no input rule, no command.
 */
export const HorizontalRule = Node.create({
  name: 'horizontalRule',
  group: 'block',
  parseHTML: () => [{ tag: 'hr' }],
  renderHTML: () => ['hr']
})
