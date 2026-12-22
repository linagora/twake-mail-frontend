import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { act, renderHook } from '@testing-library/react'

import { HTML_SOURCE_APPLY_MS, useHtmlSource } from './useHtmlSource'

const OPTIONS = { urlFor: (): null => null, isBlockingImages: false }

function setup(): {
  editor: Editor
  field: HTMLTextAreaElement
  result: { current: ReturnType<typeof useHtmlSource> }
} {
  const editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: [StarterKit],
    content: '<p>Hello</p>'
  })
  const field = document.body.appendChild(document.createElement('textarea'))
  const { result } = renderHook(() => {
    const source = useHtmlSource({ current: editor }, () => OPTIONS)
    source.fieldRef.current = field
    return source
  })
  return { editor, field, result }
}

describe('useHtmlSource', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
    document.body.replaceChildren()
  })

  it('gives the editor the HTML once typing pauses, not at each key', () => {
    const { editor, result } = setup()
    act(() => {
      result.current.toggle()
    })

    for (const typed of ['<p>H</p>', '<p>Hi</p>', '<p>Hi there</p>']) {
      act(() => {
        result.current.change(typed)
        jest.advanceTimersByTime(HTML_SOURCE_APPLY_MS - 1)
      })
      expect(editor.getText()).toBe('Hello')
    }
    act(() => {
      jest.advanceTimersByTime(1)
    })

    expect(editor.getText()).toBe('Hi there')
    editor.destroy()
  })

  it('gives it at once when something reads the message', () => {
    const { editor, result } = setup()
    act(() => {
      result.current.toggle()
      result.current.change('<p>Sent <img src="x" onerror="alert(1)"></p>')
    })

    act(() => {
      result.current.flush()
    })

    expect(editor.getText()).toBe('Sent')
    expect(editor.getHTML()).not.toContain('onerror')
    editor.destroy()
  })

  it('focuses the field while it shows, the editor otherwise', () => {
    const { editor, field, result } = setup()
    act(() => {
      result.current.toggle()
    })
    expect(field).toHaveFocus()
    field.blur()

    act(() => {
      result.current.focus()
    })
    expect(field).toHaveFocus()
    act(() => {
      result.current.toggle()
    })
    act(() => {
      // TipTap focuses in the next frame
      jest.advanceTimersByTime(20)
    })
    expect(editor.view.dom).toHaveFocus()
    editor.destroy()
  })
})
