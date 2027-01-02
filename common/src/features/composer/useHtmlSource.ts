import type { Editor } from '@tiptap/core'
import { useEffect, useRef, useState, type RefObject } from 'react'

import { fromHtmlSource, toHtmlSource } from './htmlSource'

/** The pause in typing after which the editor reads the HTML again */
export const HTML_SOURCE_APPLY_MS = 300

export interface HtmlSource {
  /** The HTML shown in place of the editor, null while the editor shows */
  value: string | null
  toggle: () => void
  /** The user typed HTML: the editor takes it once typing pauses */
  change: (value: string) => void
  /**
   * The editor takes the HTML typed now: before anything reads it (send,
   * save, print, close) and when the field loses the focus
   */
  flush: () => void
  /** Focuses what shows: the field, or the editor */
  focus: () => void
  /** From the editor's `onUpdate`: a change made elsewhere (signature, template) shows */
  handleEditorUpdate: (editor: Editor) => void
  fieldRef: RefObject<HTMLTextAreaElement | null>
}

/**
 * "Edit as HTML" of the composer, as tmail-flutter's code view. The editor
 * stays the message: what is typed in the field goes into it, sanitized,
 * once typing pauses or when something reads the message, so an untouched
 * round trip changes nothing
 */
export function useHtmlSource(
  editorRef: RefObject<Editor | null>,
  options: () => Parameters<typeof fromHtmlSource>[1]
): HtmlSource {
  const [value, setValue] = useState<string | null>(null)
  const isShownRef = useRef(false)
  const isApplyingRef = useRef(false)
  const pendingRef = useRef<string | null>(null)
  const timerRef = useRef<number | null>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const hasToggledRef = useRef(false)
  const isShown = value !== null

  const focus = (): void => {
    if (isShownRef.current) {
      fieldRef.current?.focus()
      return
    }
    const editor = editorRef.current
    if (editor && !editor.isDestroyed) editor.commands.focus()
  }

  useEffect(() => {
    isShownRef.current = isShown
    // After the menu that switched it gave the focus back to its button
    if (hasToggledRef.current) focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isShown])

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    []
  )

  const flush = (): void => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = null
    const pending = pendingRef.current
    pendingRef.current = null
    const editor = editorRef.current
    if (pending === null || !editor || editor.isDestroyed) return
    isApplyingRef.current = true
    try {
      editor.commands.setContent(fromHtmlSource(pending, options()))
    } finally {
      isApplyingRef.current = false
    }
  }

  return {
    value,
    toggle: () => {
      const editor = editorRef.current
      if (!editor) return
      flush()
      hasToggledRef.current = true
      setValue(isShown ? null : toHtmlSource(editor))
    },
    change: next => {
      setValue(next)
      pendingRef.current = next
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(flush, HTML_SOURCE_APPLY_MS)
    },
    flush,
    focus,
    handleEditorUpdate: editor => {
      if (isShownRef.current && !isApplyingRef.current) {
        pendingRef.current = null
        setValue(toHtmlSource(editor))
      }
    },
    fieldRef
  }
}
