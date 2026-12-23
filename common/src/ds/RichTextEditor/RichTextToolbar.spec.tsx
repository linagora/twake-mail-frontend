import { describe, expect, it } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import type { Editor } from '@tiptap/core'
import userEvent from '@testing-library/user-event'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { renderDs } from '@/ds/testing/renderDs'
import { declaredStyle } from '@common/testing/declaredStyle'

import { RichTextEditor, type RichTextEditorProps } from './RichTextEditor'
import type { RichTextEditorLabels } from './types'

const LABELS: RichTextEditorLabels = {
  editor: 'Message body',
  keyboardHelp: 'Help',
  toolbar: 'Formatting options',
  undo: 'Undo',
  redo: 'Redo',
  bold: 'Bold',
  italic: 'Italic',
  underline: 'Underline',
  strike: 'Strikethrough',
  textColor: 'Text color',
  highlight: 'Highlight color',
  fontSize: 'Text size',
  fontFamily: 'Font',
  textStyle: 'Text style',
  textStyles: {
    paragraph: 'Normal',
    h1: 'Header 1',
    h2: 'Header 2',
    h3: 'Header 3',
    h4: 'Header 4',
    h5: 'Header 5',
    h6: 'Header 6',
    blockquote: 'Quote',
    code: 'Code'
  },
  lists: 'Lists and indentation',
  indent: 'Increase indent',
  outdent: 'Decrease indent',
  customColor: 'Other color',
  noHighlight: 'No highlight',
  align: 'Paragraph',
  alignments: {
    left: 'Align left',
    center: 'Align center',
    right: 'Align right',
    justify: 'Justify'
  },
  bulletList: 'Bulleted list',
  orderedList: 'Numbered list',
  blockquote: 'Quote',
  link: 'Insert link',
  insertImage: 'Insert image',
  clearFormatting: 'Clear formatting',
  linkDialog: {
    title: 'Insert link',
    text: 'Text',
    url: 'URL',
    apply: 'Apply',
    cancel: 'Cancel',
    remove: 'Remove link',
    invalidUrl: 'This link is not supported'
  },
  image: {
    toolbar: 'Image options',
    sizes: { small: '', medium: '', large: '', original: '' },
    smaller: '',
    larger: '',
    remove: '',
    sizeStatus: () => '',
    alt: '',
    altHelp: ''
  }
}

async function renderEditor(
  content = '<p>Hello</p>',
  props: Partial<RichTextEditorProps> = {}
): Promise<Editor> {
  const created: { editor: Editor | null } = { editor: null }
  renderDs(
    <RichTextEditor
      labels={LABELS}
      content={content}
      colors={[
        { value: null, label: 'Default color' },
        { value: '#ff4d4d', label: 'Red' },
        { value: '#0a84ff', label: 'Blue' }
      ]}
      fontSizes={[
        { value: '12px', label: '12' },
        { value: '14px', label: '14' },
        { value: '24px', label: '24' }
      ]}
      fontFamilies={[
        { value: 'sans-serif', label: 'Sans Serif' },
        { value: 'Times New Roman', label: 'Times New Roman' }
      ]}
      onReady={editor => {
        created.editor = editor
      }}
      {...props}
    />
  )
  await screen.findByRole('textbox', { name: 'Message body' })
  if (created.editor === null) throw new Error('The editor was not created')
  const { editor } = created
  act(() => {
    editor.commands.selectAll()
  })
  return editor
}

async function choose(button: string, item: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: button }))
  const menu = await screen.findByRole('menu')
  await userEvent.click(within(menu).getByText(item))
}

describe('RichTextToolbar controls', () => {
  it('has the buttons of the composer of tmail-flutter, its text styles in its order', async () => {
    await renderEditor()

    // Ctrl+Z and Ctrl+Y undo and redo: no button, nor clearing, as
    // tmail-flutter
    expect(screen.queryByRole('button', { name: 'Undo' })).toBe(null)
    expect(screen.queryByRole('button', { name: 'Redo' })).toBe(null)
    expect(screen.queryByRole('button', { name: 'Clear formatting' })).toBe(
      null
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Text style Normal' })
    )
    const styles = within(await screen.findByRole('menu'))
      .getAllByRole('menuitemradio')
      .map(item => item.textContent)
    expect(styles.slice(0, 4)).toEqual(['Normal', 'Quote', 'Code', 'Header 1'])
  })

  it('applies a text style from the "Aa" menu and says which one is current', async () => {
    const editor = await renderEditor()

    await choose('Text style Normal', 'Header 2')
    expect(editor.getHTML()).toBe('<h2>Hello</h2>')
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Text style Header 2' })
      ).toBeInTheDocument()
    })

    await choose('Text style Header 2', 'Quote')
    expect(editor.getHTML()).toContain('<blockquote>')
    await choose('Text style Quote', 'Code')
    expect(editor.getHTML()).toBe('<pre><code>Hello</code></pre>')
    await choose('Text style Code', 'Normal')
    expect(editor.getHTML()).toBe('<p>Hello</p>')
  })

  it('writes the font size and font family as inline styles and shows them', async () => {
    const editor = await renderEditor()

    await choose('Text size 14', '24')
    expect(editor.getHTML()).toContain('font-size: 24px')
    await choose('Font Sans Serif', 'Times New Roman')
    // Quoted by browsers, bare since jsdom 31
    expect(editor.getHTML()).toMatch(
      /font-family: (&quot;Times New Roman&quot;|Times New Roman)/
    )
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Font Times New Roman' })
      ).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: 'Text size 24' })).toBeVisible()
  })

  it('says the size the text is shown in, 16 on a phone, without writing it into the message', async () => {
    mockViewport({ width: 390, touch: true })
    try {
      const editor = await renderEditor()

      expect(
        screen.getByRole('button', { name: 'Text size 16' })
      ).toBeInTheDocument()
      expect(editor.getHTML()).toBe('<p>Hello</p>')
    } finally {
      resetViewport()
    }
  })

  it.each([
    // A phone held sideways, or a tablet: 16, as twake-mui's fields
    { width: 874, touch: true, size: 16 },
    { width: 1280, touch: false, size: 14 }
  ])(
    'says $size from md on a screen with touch $touch',
    async ({ width, touch, size }) => {
      mockViewport({ width, touch })
      try {
        await renderEditor()

        expect(
          screen.getByRole('button', { name: `Text size ${String(size)}` })
        ).toBeInTheDocument()
      } finally {
        resetViewport()
      }
    }
  )

  it('picks a text colour and a highlight in a popover, and resets them', async () => {
    const editor = await renderEditor()

    await userEvent.click(screen.getByRole('button', { name: 'Text color' }))
    const colors = await screen.findByRole('dialog', { name: 'Text color' })
    await userEvent.click(within(colors).getByRole('radio', { name: 'Red' }))
    expect(editor.getHTML()).toMatch(/color: (#ff4d4d|rgb\(255, 77, 77\))/)
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })

    await userEvent.click(
      screen.getByRole('button', { name: 'Highlight color' })
    )
    const highlights = await screen.findByRole('dialog', {
      name: 'Highlight color'
    })
    await userEvent.click(
      within(highlights).getByRole('radio', { name: 'Blue' })
    )
    expect(editor.getHTML()).toMatch(
      /background-color: (#0a84ff|rgb\(10, 132, 255\))/
    )

    await userEvent.click(
      screen.getByRole('button', { name: 'Highlight color' })
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'No highlight' })
    )
    expect(editor.getHTML()).not.toContain('background-color')
  })

  it('aligns, makes lists and indents', async () => {
    const editor = await renderEditor()

    await choose('Paragraph', 'Align center')
    expect(editor.getHTML()).toContain('text-align: center')
    await choose('Lists and indentation', 'Increase indent')
    expect(editor.getHTML()).toContain('margin-left: 24px')
    await choose('Lists and indentation', 'Decrease indent')
    expect(editor.getHTML()).not.toContain('margin-left')
    await choose('Lists and indentation', 'Bulleted list')
    expect(editor.getHTML()).toContain('<ul>')
    await choose('Lists and indentation', 'Numbered list')
    expect(editor.getHTML()).toContain('<ol>')
  })

  it('moves in the menu with the arrows and closes it with Escape', async () => {
    await renderEditor()
    const button = screen.getByRole('button', { name: 'Text style Normal' })

    await userEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBe(null)
    })
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('draws the bar and its menus with the colours of the scheme, not light ones', async () => {
    await renderEditor()

    const toolbar = screen.getByRole('toolbar', { name: 'Formatting options' })
    expect(getComputedStyle(toolbar).backgroundColor).not.toBe('#FFFFFF')
    expect(
      declaredStyle(screen.getByRole('button', { name: 'Bold' }), 'color')
    ).toContain('var(--twake-palette-')

    await userEvent.click(
      screen.getByRole('button', { name: 'Text style Normal' })
    )
    const normal = within(await screen.findByRole('menu')).getByText('Normal')
    expect(getComputedStyle(normal).color).not.toBe('#000000')
  })

  it('has the buttons of tmail-flutter in its boxed look, the image first', async () => {
    await renderEditor('<p>Hello</p>', {
      look: 'boxed',
      onImageFiles: () => Promise.resolve([])
    })

    const names = within(
      screen.getByRole('toolbar', { name: 'Formatting options' })
    )
      .getAllByRole('button')
      .map(button => button.getAttribute('aria-label'))
    expect(names).toEqual([
      'Insert image',
      'Insert link',
      'Text style Normal',
      // tmail-flutter's signature is written in 16 px
      'Text size 16',
      'Font Sans Serif',
      'Text color',
      'Highlight color',
      'Bold',
      'Italic',
      'Underline',
      'Strikethrough',
      'Paragraph',
      'Lists and indentation'
    ])
  })

  it('has the bar of the composer under a boxed text, still saying its 16 px', async () => {
    await renderEditor('<p>Hello</p>', {
      look: 'boxed',
      isToolbarBelow: true,
      hasInsertButtons: false,
      onImageFiles: () => Promise.resolve([])
    })

    const toolbar = screen.getByRole('toolbar', { name: 'Formatting options' })
    const names = within(toolbar)
      .getAllByRole('button')
      .map(button => button.getAttribute('aria-label'))
    expect(names).toEqual([
      'Text style Normal',
      'Text size 16',
      'Font Sans Serif',
      'Text color',
      'Highlight color',
      'Bold',
      'Italic',
      'Underline',
      'Strikethrough',
      'Paragraph',
      'Lists and indentation'
    ])
    // The composer's buttons, not the boxes of tmail-flutter's signature
    expect(
      within(toolbar).getByRole('button', { name: 'Text size 16' })
    ).not.toHaveClass('RichTextToolbar-size')
  })

  it('opens the link dialog from its button in the boxed look', async () => {
    await renderEditor('<p>Hello</p>', { look: 'boxed' })

    await userEvent.click(screen.getByRole('button', { name: 'Insert link' }))

    expect(
      await screen.findByRole('dialog', { name: 'Insert link' })
    ).toBeInTheDocument()
  })
})
