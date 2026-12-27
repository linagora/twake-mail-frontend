// Upstream to twake-ui: maybe, with SelectionActionButton. MUI cannot anchor
// to the selection of another document (the iframe of an email body): the
// selection is read from the parent, nothing runs in the frame.
import { useEffect, useState, type ReactElement, type ReactNode } from 'react'

import {
  SELECTION_ACTION_BUTTON_SIZE,
  SelectionActionButton,
  type SelectionActionPosition
} from '@/ds/SelectionActionButton/SelectionActionButton'
/** Room between the selected text and the button */
const GAP = 4

interface FrameSelection extends SelectionActionPosition {
  text: string
}

export interface FrameSelectionActionProps {
  /**
   * The frame whose selected text the button acts on, once loaded; it must
   * be of the same origin, and a sibling of the button in an element placed
   * `relative` (`u-pos-relative`)
   */
  frame: HTMLIFrameElement | null
  /** Accessible name and tooltip */
  label: string
  /** A 12 px icon, `aria-hidden` */
  icon: ReactNode
  /** The button was pressed: the selected text, and the button */
  onSelect: (text: string, anchor: HTMLElement) => void
  'data-testid'?: string
}

/** The selected text of the document of `frame`, and where it ends */
function findFrameSelection(frame: HTMLIFrameElement): FrameSelection | null {
  const selection = frame.contentDocument?.getSelection() ?? null
  if (selection === null || selection.isCollapsed || selection.rangeCount < 1) {
    return null
  }
  const text = selection.toString().trim()
  if (text === '') return null
  const range = selection.getRangeAt(0)
  // The last box of the selected text, as the eye sees it
  const boxes = Array.from(range.getClientRects()).filter(
    box => box.width > 0 && box.height > 0
  )
  const { bottom, right } = boxes.at(-1) ?? range.getBoundingClientRect()
  // The frame scrolls with the page, not within itself: its own place in
  // the shared parent, and the place of the text in it
  const maxLeft =
    frame.offsetLeft + frame.offsetWidth - SELECTION_ACTION_BUTTON_SIZE
  return {
    text,
    top: frame.offsetTop + bottom + GAP,
    left: Math.max(
      frame.offsetLeft,
      Math.min(frame.offsetLeft + right, maxLeft)
    )
  }
}

/**
 * A button under the end of the text selected in a frame (the body of an
 * email), shown while some text is selected there. It follows the
 * selection, the scrolling and the size of the frame. Rendered right after
 * the frame, it comes after the text in the tab order.
 */
export function FrameSelectionAction({
  frame,
  label,
  icon,
  onSelect,
  'data-testid': testId
}: FrameSelectionActionProps): ReactElement | null {
  // The selection of the frame it was read in, not of a previous frame
  const [read, setRead] = useState<{
    frame: HTMLIFrameElement
    selection: FrameSelection | null
  } | null>(null)
  const selection =
    read !== null && read.frame === frame ? read.selection : null

  useEffect(() => {
    const frameDocument = frame?.contentDocument ?? null
    const frameWindow = frameDocument?.defaultView ?? null
    if (frame === null || frameDocument === null || frameWindow === null) {
      return undefined
    }
    // The window the frame is rendered in, maybe not this one
    const view = frame.ownerDocument.defaultView ?? window
    const update = (): void => {
      setRead({ frame, selection: findFrameSelection(frame) })
    }
    frameDocument.addEventListener('selectionchange', update)
    frameWindow.addEventListener('scroll', update, true)
    frameWindow.addEventListener('resize', update)
    view.addEventListener('resize', update)
    return () => {
      frameDocument.removeEventListener('selectionchange', update)
      frameWindow.removeEventListener('scroll', update, true)
      frameWindow.removeEventListener('resize', update)
      view.removeEventListener('resize', update)
    }
  }, [frame])

  if (selection === null) return null

  return (
    <SelectionActionButton
      label={label}
      icon={icon}
      tone="neutral"
      opens="dialog"
      position={selection}
      onClick={event => {
        onSelect(selection.text, event.currentTarget)
      }}
      data-testid={testId}
    />
  )
}
