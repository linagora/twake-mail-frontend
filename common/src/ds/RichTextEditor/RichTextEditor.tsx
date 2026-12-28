// Upstream to twake-ui: yes. twake-mui has no rich text editor; this one is
// TipTap (MIT) dressed in twake-mui, accessible (RGAA), and knows nothing
// about email: images, quoted content and signatures arrive through props
// and generic extensions (InlineImage, HtmlBlock).
import { Box, CircularProgress, useTheme } from '@linagora/twake-mui'
import { Extension, type AnyExtension } from '@tiptap/core'
import FileHandler from '@tiptap/extension-file-handler'
import { TableKit } from '@tiptap/extension-table'
import TextAlign from '@tiptap/extension-text-align'
import { TextStyleKit } from '@tiptap/extension-text-style'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import { ReplaceStep } from '@tiptap/pm/transform'
import type { EditorView } from '@tiptap/pm/view'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type RefObject,
  type Ref,
  useState,
  type ChangeEvent,
  type ReactElement
} from 'react'

import { fieldTextSx, mouseFromMd } from '@/ds/FieldLine/FieldLine'
import { FOCUS_RING_INSET } from '@/ds/FocusIndicator/focusIndicator'

import { BOXED_FONT_SIZE } from './boxedToolbar'
import { CaretBlock, offscreenBlocksSx } from './caretBlock'
import { cleanPastedHtml } from './cleanPastedHtml'
import { HorizontalRule } from './horizontalRule'
import { HtmlBlock, type HtmlBlockOptions } from './htmlBlock'
import { ImageToolbar } from './ImageToolbar'
import { Indent } from './indent'
import { InlineImage, type InlineImageAttributes } from './inlineImage'
import { KeptTextStyle } from './keptTextStyle'
import { LinkDialog, type LinkDialogValue } from './LinkDialog'
import { toLinkUrl } from './linkUrl'
import { createPastedDataImages } from './pastedDataImages'
import { QuoteBlock, QuoteCite, QuoteKeys } from './quoteBlock'
import { SafeLink } from './safeLink'
import { RichTextToolbar } from './RichTextToolbar'
import { SelectionAction } from './SelectionAction'
import { SmartTrailingBlock } from './smartTrailingBlock'
import {
  type EditorActions,
  type RichTextColor,
  type RichTextEditorActions,
  type RichTextEditorLabels,
  type RichTextEditorTestIds,
  type RichTextFontFamily,
  type RichTextFontSize,
  type RichTextSelectionAction,
  type RichTextToolbarItemId
} from './types'

export interface RichTextEditorProps {
  labels: RichTextEditorLabels
  /** Initial content, HTML; later changes are made through the editor */
  content: string
  colors: readonly RichTextColor[]
  fontSizes: readonly RichTextFontSize[]
  /** The fonts of the font menu; the first one is the default */
  fontFamilies: readonly RichTextFontFamily[]
  /**
   * Stores image files (resizing, uploading…) and says how to show them.
   * Called for the toolbar button, paste and drop. Without it, the editor
   * takes no image file.
   */
  onImageFiles?: (files: File[]) => Promise<InlineImageAttributes[]>
  /**
   * With `onImageFiles`: the images pasted inside HTML as `data:` URLs go
   * through it too, and the ones it does not take are removed
   */
  shouldStorePastedDataImages?: boolean
  /**
   * With `onImageFiles`: the image types the editor takes (paste, drop,
   * toolbar); IMAGE_TYPES by default
   */
  imageTypes?: readonly string[]
  /**
   * Images are being stored: a spinner named so over the text; null for
   * none
   */
  busyLabel?: string | null
  /** How HtmlBlock nodes render (frame document, titles, edit button) */
  htmlBlock?: Partial<HtmlBlockOptions>
  /**
   * Kinds of the HtmlBlocks that end the message (signature, quote): the
   * user writes above them (see SmartTrailingBlock)
   */
  footerBlockKinds?: readonly string[]
  /** More TipTap extensions (tables…) */
  extensions?: AnyExtension[]
  /** Puts the caret at the start once created (a new message, a reply) */
  autoFocus?: boolean
  /**
   * Not editable, and shown so: the text cannot change, the editing area
   * says `aria-disabled`, the toolbar buttons stay in the tab order with
   * `aria-disabled`. The content is kept for when it is enabled again
   */
  disabled?: boolean
  /**
   * Id of the error the text was refused for, shown elsewhere: the editing
   * area says `aria-invalid` and is described by it too; null when valid
   */
  errorId?: string | null
  /**
   * Fills the height of its container (a flex column) and scrolls inside,
   * without a border: the editor of a window
   */
  fill?: boolean
  /**
   * `boxed`: tmail-flutter's editor of a signature, the toolbar of 40 px
   * boxes and a 189 px text, in one frame rounded by 10 px. `settings`:
   * tmail-flutter's editors of the settings (the message of the vacation):
   * one box rounded by 10 px holding the text and, at its bottom, one line
   * of buttons (text style to strike); white and faded while disabled
   */
  look?: 'compact' | 'boxed' | 'settings'
  /** The formatting toolbar under the text, behind a divider; above it if false */
  isToolbarBelow?: boolean
  /** Shows the toolbar; the parent can hide it (a button of its own) */
  isToolbarShown?: boolean
  /**
   * Link and image buttons in the toolbar. A parent that has them elsewhere
   * (the footer of the composer) sets it to false and uses `actions`
   */
  hasInsertButtons?: boolean
  /** Lets the parent open the link dialog and the image picker */
  actions?: Ref<RichTextEditorActions>
  /** The editor, once created: read and change the document through it */
  onReady?: (editor: Editor) => void
  onUpdate?: (editor: Editor) => void
  testIds?: RichTextEditorTestIds
  /** A button under the end of the selected text */
  selectionAction?: RichTextSelectionAction
}

/** The buttons of tmail-flutter's editors of the settings */
const SETTINGS_TOOLBAR_ITEMS: readonly RichTextToolbarItemId[] = [
  'text-style',
  'size',
  'font',
  'color',
  'highlight',
  'bold',
  'italic',
  'underline',
  'strike'
]

const SETTINGS_FRAME_SX = {
  border: 1,
  borderColor: 'border.main',
  borderRadius: '10px',
  overflow: 'hidden',
  bgcolor: 'background.paper',
  '&[aria-disabled="true"]': { opacity: 0.5 },
  '& [role="toolbar"]': { borderTop: 'none', px: 1, pb: 1 }
} as const

/** The image types the editor takes (paste, drop, toolbar) */
export const IMAGE_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp'
]

type ActionsRef = RefObject<EditorActions>

/** The text before `position`, each block and leaf counted as one character */
function textBefore(doc: ProseMirrorNode, position: number): number {
  return doc.textBetween(0, position, '\n', '\n').length
}

/** The first position with `length` characters of text before it */
function positionAfterText(doc: ProseMirrorNode, length: number): number {
  let low = 0
  let high = doc.content.size
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (textBefore(doc, middle) < length) low = middle + 1
    else high = middle
  }
  return low
}

function allText(doc: ProseMirrorNode): string {
  return doc.textBetween(0, doc.content.size, '\n', '\n')
}

/**
 * The point at `position` in the new document: after the same text when the
 * text before it is unchanged, before the same text when the text after it
 * is, null when both changed
 */
function followText(
  before: ProseMirrorNode,
  after: ProseMirrorNode,
  position: number
): number | null {
  const head = textBefore(before, position)
  const [old, next] = [allText(before), allText(after)]
  if (next.startsWith(old.slice(0, head))) {
    return positionAfterText(after, head)
  }
  if (next.endsWith(old.slice(head))) {
    return positionAfterText(after, next.length - old.length + head)
  }
  return null
}

/** The transaction replaced the whole document (`setContent`) */
function replacesDocument(transaction: Transaction): boolean {
  return transaction.steps.some(
    (step, index) =>
      step instanceof ReplaceStep &&
      step.from === 0 &&
      step.to === transaction.docs[index]?.content.size
  )
}

async function insertImages(
  actionsRef: ActionsRef,
  editor: Editor,
  files: File[],
  position: number | null
): Promise<void> {
  const store = actionsRef.current.storeImages
  if (!store) return
  // The text may change during the upload: the drop point follows it. A
  // whole new document (the HTML typed, read back) maps every position to
  // its end: the point is found again by the text around it, else the image
  // goes to the caret
  let at = position
  const follow = ({ transaction }: { transaction: Transaction }): void => {
    if (at === null) return
    at = replacesDocument(transaction)
      ? followText(transaction.before, transaction.doc, at)
      : transaction.mapping.map(at)
  }
  editor.on('transaction', follow)
  const images = await store(files).finally(() => {
    editor.off('transaction', follow)
  })
  // The store said why it took none
  if (images.length === 0) return
  const nodes = images.map(attributes => ({
    type: 'image',
    attrs: { ...attributes }
  }))
  if (at === null) {
    editor.chain().focus().insertContent(nodes).run()
  } else {
    editor.chain().focus().insertContentAt(at, nodes).run()
  }
}

function createKeyboardExtension(actionsRef: ActionsRef): AnyExtension {
  return Extension.create({
    name: 'richTextKeyboard',
    // Before the lists' Enter: on a selected image, Enter opens its toolbar
    priority: 1000,
    addKeyboardShortcuts() {
      return {
        'Mod-k': () => {
          actionsRef.current.openLinkDialog()
          return true
        },
        // Escape is left to what holds the editor (a dialog closes)
        Enter: () => actionsRef.current.focusImageToolbar(),
        'Alt-F10': () => {
          actionsRef.current.focusToolbar()
          return true
        }
      }
    }
  })
}

/**
 * What Tab writes: four non-breaking spaces, as Summernote (tmail-flutter's
 * editor) does; a tab character would collapse to one space in the mail
 */
export const TAB_TEXT = '\u00a0'.repeat(4)

/**
 * Tab writes a tab in the text (#470). Last of the Tab bindings: in a list
 * it still indents the item, in a table it goes to the next cell. No
 * keyboard trap: Shift+Tab is left alone (it outdents in a list, else it
 * leaves the editor), and Ctrl+Shift+M, as on GitHub, switches Tab between
 * writing a tab and moving the focus on
 */
const TabKey = Extension.create<object, { isMovingFocus: boolean }>({
  name: 'richTextTab',
  priority: 10,
  addStorage() {
    return { isMovingFocus: false }
  },
  addKeyboardShortcuts() {
    return {
      Tab: () =>
        !this.storage.isMovingFocus &&
        this.editor.commands.insertContent({ type: 'text', text: TAB_TEXT }),
      'Ctrl-Shift-m': () => {
        this.storage.isMovingFocus = !this.storage.isMovingFocus
        return true
      }
    }
  }
})

/**
 * ProseMirror calls `preventDefault()` on every Escape no key binding took,
 * and what holds the editor (a window, a dialog) ignores a handled Escape.
 * The key bindings still get it first; an Escape none of them takes goes up
 * untouched.
 */
function leaveEscapeToContainer(
  view: EditorView,
  event: KeyboardEvent
): boolean {
  if (event.key !== 'Escape' || event.isComposing) return false
  const isTaken = view.someProp('handleKeyDown', handle => handle(view, event))
  if (isTaken === true) event.preventDefault()
  // Keeps ProseMirror's own keydown handling away from this Escape
  return true
}

function createImageFileHandler(
  actionsRef: ActionsRef,
  imageTypes: readonly string[]
): AnyExtension {
  const report = (error: unknown): void => console.error(error)
  return FileHandler.configure({
    allowedMimeTypes: [...imageTypes],
    onPaste: (editor, files) => {
      void insertImages(actionsRef, editor, files, null).catch(report)
    },
    onDrop: (editor, files, position) => {
      void insertImages(actionsRef, editor, files, position).catch(report)
    }
  })
}

/**
 * A rich text editor with its toolbar.
 *
 * Keyboard: Tab writes a tab (in a list, it indents the item; in a table,
 * it goes to the next cell), Shift+Tab leaves the editor (in a list, it
 * outdents the item first), Ctrl+Shift+M makes Tab move the focus instead
 * (and back), Alt+F10 goes to the toolbar and Escape comes back,
 * Ctrl/Cmd+K opens the link dialog, Ctrl+Shift+V pastes as plain text.
 * Arrows select an image in the text and Enter opens its toolbar (sizes,
 * removal: the keyboard alternative to the resize handles). Escape in the
 * text is not handled: it reaches what holds the editor. The editing area
 * is a `textbox` (`aria-multiline`) named by `labels.editor`, the help is
 * read through `aria-describedby`.
 */
/**
 * The frame of the `boxed` look: a light outline rounded by 10 px holding
 * the toolbar and a 189 px text without border of its own
 */
const BOXED_FRAME_SX = {
  border: 1,
  borderColor: 'border.main',
  borderRadius: '10px',
  pt: '4px',
  px: 1,
  pb: 1,
  '&& .ProseMirror': {
    border: 'none',
    minHeight: 189,
    height: 189,
    overflowY: 'auto',
    boxSizing: 'border-box',
    px: '10px',
    py: 1,
    fontSize: 16,
    color: 'text.primary'
  }
} as const

export function RichTextEditor({
  labels,
  content,
  colors,
  fontSizes,
  fontFamilies,
  onImageFiles,
  shouldStorePastedDataImages = false,
  imageTypes = IMAGE_TYPES,
  busyLabel = null,
  htmlBlock,
  footerBlockKinds = [],
  extensions = [],
  autoFocus = false,
  disabled = false,
  errorId = null,
  fill = false,
  look = 'compact',
  isToolbarBelow = false,
  isToolbarShown = true,
  hasInsertButtons = true,
  actions,
  onReady,
  onUpdate,
  testIds = {},
  selectionAction
}: RichTextEditorProps): ReactElement {
  const theme = useTheme()
  const isSettingsLook = look === 'settings'
  const editorId = useId()
  const helpId = useId()
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [linkDialog, setLinkDialog] = useState<{
    value: LinkDialogValue
    canRemove: boolean
  } | null>(null)
  const actionsRef = useRef<EditorActions>({
    openLinkDialog: () => undefined,
    focusToolbar: () => undefined,
    focusImageToolbar: () => false,
    storeImages: null
  })
  useLayoutEffect(() => {
    actionsRef.current.storeImages = onImageFiles ?? null
  })

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        code: false,
        horizontalRule: false,
        // No paragraph always trailing the document: nothing is written
        // after a signature or a quote by accident. SmartTrailingBlock
        // gives one above them on demand, and the gap cursor still lets the
        // user type between them on purpose
        trailingNode: false,
        link: false
      }),
      SafeLink.configure({
        openOnClick: false,
        autolink: true,
        defaultProtocol: 'https'
      }),
      TextStyleKit.configure({ lineHeight: false, textStyle: false }),
      KeptTextStyle,
      TextAlign.configure({ types: ['paragraph', 'heading'] }),
      Indent,
      // Tables pasted from a spreadsheet or a page keep their cells
      TableKit.configure({ table: { resizable: false } }),
      HorizontalRule,
      InlineImage,
      CaretBlock,
      HtmlBlock.configure(htmlBlock ?? {}),
      // After the paragraph: the first block of the schema fills the
      // empty documents
      QuoteBlock,
      QuoteCite,
      QuoteKeys,
      SmartTrailingBlock.configure({
        isFooter: node =>
          node.type.name === HtmlBlock.name &&
          footerBlockKinds.includes(String(node.attrs.kind))
      }),
      // The extensions read the ref in event handlers only, never while
      // rendering: the compiler cannot see it through the TipTap options
      // eslint-disable-next-line react-compiler/refs
      createKeyboardExtension(actionsRef),
      TabKey,
      // eslint-disable-next-line react-compiler/refs
      ...(onImageFiles ? [createImageFileHandler(actionsRef, imageTypes)] : []),
      ...(onImageFiles && shouldStorePastedDataImages
        ? // eslint-disable-next-line react-compiler/refs
          [createPastedDataImages(actionsRef, imageTypes)]
        : []),
      ...extensions
    ],
    content,
    editable: !disabled,
    autofocus: autoFocus ? 'start' : false,
    editorProps: {
      attributes: {
        id: editorId,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': labels.editor,
        'aria-describedby': errorId === null ? helpId : `${errorId} ${helpId}`,
        ...(errorId === null ? {} : { 'aria-invalid': 'true' }),
        ...(testIds.editor ? { 'data-testid': testIds.editor } : {})
      },
      transformPastedHTML: cleanPastedHtml,
      handleDOMEvents: { keydown: leaveEscapeToContainer }
    },
    onUpdate: ({ editor: updated }) => onUpdate?.(updated)
  })

  // Hands over the live editor: in development StrictMode creates one, destroys
  // it and creates another, and `onCreate` would leave the caller the destroyed one
  const onReadyRef = useRef(onReady)
  useEffect(() => {
    onReadyRef.current = onReady
  })
  useEffect(() => {
    if (!editor.isDestroyed) onReadyRef.current?.(editor)
  }, [editor])

  // ProseMirror drops `contenteditable`; the role needs the state said
  useEffect(() => {
    if (editor.isDestroyed) return
    if (editor.isEditable === disabled) editor.setEditable(!disabled, false)
    const area = editor.view.dom
    if (disabled) {
      area.setAttribute('aria-disabled', 'true')
    } else {
      area.removeAttribute('aria-disabled')
    }
  }, [editor, disabled])

  const openLinkDialog = (): void => {
    const { from, to } = editor.state.selection
    const href = String(editor.getAttributes('link').href ?? '')
    const text = editor.state.doc.textBetween(from, to, ' ')
    // A selected address fills the URL too, as tmail-flutter's (tf#4162)
    const url = href === '' && toLinkUrl(text) !== null ? text.trim() : href
    setLinkDialog({
      value: { text, url },
      canRemove: href !== ''
    })
  }
  useLayoutEffect(() => {
    actionsRef.current.openLinkDialog = openLinkDialog
  })

  useImperativeHandle(
    actions,
    () => ({
      openLinkDialog: () => {
        openLinkDialog()
      },
      pickImages: () => {
        if (!onImageFiles) return false
        fileInputRef.current?.click()
        return true
      },
      insertImages: files => {
        void insertImages(actionsRef, editor, files, null).catch(
          (error: unknown) => console.error(error)
        )
      },
      insertText: text => {
        editor.chain().focus().insertContent(text).run()
      },
      focus: () => {
        editor.commands.focus()
      }
    }),
    // The dialog reads the editor when it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, onImageFiles]
  )

  const closeLinkDialog = (): void => {
    setLinkDialog(null)
    editor.commands.focus()
  }

  const applyLink = ({ text, url }: LinkDialogValue): void => {
    setLinkDialog(null)
    const { from, to, empty } = editor.state.selection
    const selected = editor.state.doc.textBetween(from, to, ' ')
    const chain = editor.chain().focus().extendMarkRange('link')
    if (empty || (text !== '' && text !== selected)) {
      chain
        .insertContent({
          type: 'text',
          text: text === '' ? url : text,
          marks: [{ type: 'link', attrs: { href: url } }]
        })
        .run()
    } else {
      chain.setLink({ href: url }).run()
    }
  }

  const removeLink = (): void => {
    setLinkDialog(null)
    editor.chain().focus().extendMarkRange('link').unsetLink().run()
  }

  const handleFiles = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    void insertImages(actionsRef, editor, files, null).catch((error: unknown) =>
      console.error(error)
    )
  }

  const toolbar = isToolbarShown ? (
    <RichTextToolbar
      editor={editor}
      labels={labels}
      colors={colors}
      fontSizes={fontSizes}
      fontFamilies={fontFamilies}
      editorId={editorId}
      onOpenLinkDialog={openLinkDialog}
      onPickImages={onImageFiles ? () => fileInputRef.current?.click() : null}
      hasInsertButtons={hasInsertButtons}
      placement={isToolbarBelow || isSettingsLook ? 'bottom' : 'top'}
      // Under the text, the boxed signature has the bar of the composer
      look={
        look === 'boxed' && !isToolbarBelow
          ? 'boxed'
          : isSettingsLook
            ? 'compact'
            : 'composer'
      }
      defaultFontSize={look === 'boxed' ? BOXED_FONT_SIZE : undefined}
      actionsRef={actionsRef}
      disabled={disabled}
      buttonTestId={testIds.toolbarButton}
      only={isSettingsLook ? SETTINGS_TOOLBAR_ITEMS : undefined}
      isOneLine={isSettingsLook}
    />
  ) : null

  return (
    // Relative: the image toolbar is placed in it
    <Box
      ref={setContainer}
      className="u-flex u-flex-column"
      aria-disabled={isSettingsLook && disabled ? true : undefined}
      sx={{
        position: 'relative',
        ...(fill ? { flex: '1 1 auto', minHeight: 0 } : {}),
        ...(look === 'boxed' ? BOXED_FRAME_SX : {}),
        ...(isSettingsLook ? SETTINGS_FRAME_SX : {})
      }}
    >
      {isToolbarBelow || isSettingsLook ? null : toolbar}
      <ImageToolbar
        editor={editor}
        labels={labels.image}
        actionsRef={actionsRef}
        data-testid={testIds.imageToolbar}
        altInputTestId={testIds.imageAltInput}
        buttonTestId={testIds.imageButton}
      />
      <Box
        id={helpId}
        sx={{
          position: 'absolute',
          width: 1,
          height: 1,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)'
        }}
      >
        {labels.keyboardHelp}
      </Box>
      <Box
        sx={{
          ...(fill
            ? {
                flex: '1 1 auto',
                minHeight: 0,
                overflowY: 'auto',
                // Flex, not a % min-height (unresolved under an auto height), so a click anywhere in the body lands in the editable
                '& > div': {
                  minHeight: '100%',
                  display: 'flex',
                  flexDirection: 'column'
                }
              }
            : {}),
          '& .ProseMirror': {
            // Filling a window, the outline of the focus is drawn inside
            ...(fill ? FOCUS_RING_INSET : { '--focus-ring-offset': '1px' }),
            ...(fill ? { flex: '1 0 auto' } : { minHeight: 240 }),
            // The body of a window (Figma): 24 px above, 16 px at the sides
            padding: fill ? '24px 16px' : 1.5,
            border: fill ? 'none' : '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            // 14 px where twake-mui's fields are 14 px (`mouseFromMd`), 16 px
            // elsewhere so that iOS Safari does not zoom into it: the
            // composer's body in body2 (Figma), the others in the page's
            // text. On screen only: the message keeps its own sizes
            ...(fill
              ? { ...fieldTextSx(theme), color: 'text.primary' }
              : {
                  [mouseFromMd(theme)]: {
                    fontSize: theme.typography.body3.fontSize
                  },
                  lineHeight: 1.5
                }),
            overflowWrap: 'anywhere'
          },
          // Greyed as the other disabled fields of twake-mui (the settings
          // look fades its whole box instead)
          '& .ProseMirror[contenteditable="false"]': isSettingsLook
            ? { cursor: 'default' }
            : {
                bgcolor: 'action.disabledBackground',
                color: 'text.secondary',
                cursor: 'default'
              },
          // In the box of the settings look: no border of its own
          ...(isSettingsLook
            ? {
                '& .ProseMirror.ProseMirror': {
                  border: 'none',
                  minHeight: 180,
                  padding: '12px'
                }
              }
            : {}),
          ...offscreenBlocksSx(window),
          '& .ProseMirror p': {
            margin: 0,
            minHeight: fill ? '18.4px' : '1.5em'
          },
          '& .ProseMirror h1, & .ProseMirror h2, & .ProseMirror h3, & .ProseMirror h4, & .ProseMirror h5, & .ProseMirror h6':
            { margin: 0, lineHeight: 1.3 },
          '& .ProseMirror h1': { fontSize: '2em' },
          '& .ProseMirror h2': { fontSize: '1.5em' },
          '& .ProseMirror h3': { fontSize: '1.17em' },
          '& .ProseMirror h4': { fontSize: '1em' },
          '& .ProseMirror h5': { fontSize: '0.83em' },
          '& .ProseMirror h6': { fontSize: '0.67em' },
          '& .ProseMirror pre': {
            margin: 0,
            padding: 1,
            fontFamily: 'monospace',
            fontSize: '0.9em',
            bgcolor: 'action.hover',
            borderRadius: 0.5,
            whiteSpace: 'pre-wrap'
          },
          '& .ProseMirror blockquote': {
            margin: '0 0 0 8px',
            paddingLeft: 1.5,
            borderLeft: '3px solid',
            borderColor: 'divider'
          },
          '& .ProseMirror img': { maxWidth: '100%', height: 'auto' },
          // TipTap gives the resize handles of an image no size: corner
          // squares, shown on the image hovered or selected
          '& .ProseMirror [data-resize-handle]': {
            width: 12,
            height: 12,
            margin: '-6px',
            bgcolor: 'primary.main',
            border: '2px solid',
            borderColor: 'background.paper',
            borderRadius: '2px',
            opacity: 0,
            zIndex: 1
          },
          '& .ProseMirror [data-resize-handle="bottom-right"]': {
            cursor: 'nwse-resize'
          },
          '& .ProseMirror [data-resize-handle="bottom-left"]': {
            cursor: 'nesw-resize'
          },
          '& .ProseMirror [data-resize-container]:hover [data-resize-handle], & .ProseMirror .ProseMirror-selectednode [data-resize-handle], & .ProseMirror [data-resize-container].ProseMirror-selectednode [data-resize-handle]':
            { opacity: 1 },
          '& .ProseMirror a': { color: 'primary.main' },
          '& .ProseMirror table': { borderCollapse: 'collapse' },
          '& .ProseMirror td, & .ProseMirror th': {
            border: '1px solid',
            borderColor: 'divider',
            padding: 0.5
          }
        }}
      >
        <EditorContent editor={editor} />
      </Box>
      {busyLabel === null ? null : (
        // tmail-flutter's spinner over the editor (`InsertImageLoadingIndicator`)
        <Box
          className="u-flex u-flex-items-center u-flex-justify-center"
          sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        >
          <CircularProgress aria-label={busyLabel} />
        </Box>
      )}
      {selectionAction ? (
        <SelectionAction
          editor={editor}
          action={selectionAction}
          container={container}
        />
      ) : null}
      {isToolbarBelow || isSettingsLook ? toolbar : null}
      <input
        ref={fileInputRef}
        type="file"
        accept={imageTypes.join(',')}
        multiple
        hidden
        onChange={handleFiles}
      />
      <LinkDialog
        open={linkDialog !== null}
        labels={labels.linkDialog}
        initialValue={linkDialog?.value ?? { text: '', url: '' }}
        canRemove={linkDialog?.canRemove ?? false}
        onApply={applyLink}
        onRemove={removeLink}
        onClose={closeLinkDialog}
        anchorEl={container}
        textInputTestId={testIds.linkTextInput}
        urlInputTestId={testIds.linkUrlInput}
        applyButtonTestId={testIds.linkApplyButton}
      />
    </Box>
  )
}
