import { useEffect } from 'react'

const ROW_SELECTOR = 'tr[data-email-id]'

/** The keys moving the focus: it then shows the row the next key acts on */
const NAVIGATION_KEYS: ReadonlySet<string> = new Set([
  'Tab',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown'
])

/** Where the mouse pointer was seen last, null when it left the window */
let pointer: { x: number; y: number } | null = null
/** The keyboard moved the focus since the pointer last moved */
let isForgotten = false
/** The lists tracking it: the listeners stay while one does */
let trackers = 0

function handlePointerMove(event: PointerEvent): void {
  // A touch or a pen leaves no pointer resting over a row
  if (event.pointerType !== 'mouse') return
  // The browser also sends a move at the same place when the rows scroll
  // under a pointer at rest: only a real move takes the hovered row back
  const hasMoved = pointer?.x !== event.clientX || pointer.y !== event.clientY
  pointer = { x: event.clientX, y: event.clientY }
  if (hasMoved) isForgotten = false
}

function handlePointerOut(event: PointerEvent): void {
  // Out of the window
  if (event.relatedTarget === null) pointer = null
}

function handleKeyDown(event: KeyboardEvent): void {
  if (NAVIGATION_KEYS.has(event.key)) forgetHoveredEmailRow()
}

/**
 * Tracks the mouse pointer while `isEnabled` (the "shortcuts on the hovered
 * row" preference), for `hoveredEmailId`
 */
export function useHoveredEmailRowTracking(isEnabled: boolean): void {
  useEffect(() => {
    if (!isEnabled) return
    trackers += 1
    if (trackers === 1) {
      document.addEventListener('pointermove', handlePointerMove)
      document.addEventListener('pointerout', handlePointerOut)
      document.addEventListener('keydown', handleKeyDown, true)
    }
    return () => {
      trackers -= 1
      if (trackers === 0) {
        document.removeEventListener('pointermove', handlePointerMove)
        document.removeEventListener('pointerout', handlePointerOut)
        document.removeEventListener('keydown', handleKeyDown, true)
        pointer = null
        isForgotten = false
      }
    }
  }, [isEnabled])
}

/**
 * Forgets the hovered row until the mouse moves again: the keyboard moved
 * the focus (`j`, `k`, the arrows, Tab…), which then shows the row the
 * shortcuts act on
 */
export function forgetHoveredEmailRow(): void {
  isForgotten = true
}

/**
 * The email of the row under the mouse pointer now, while a list tracks it
 * (`useHoveredEmailRowTracking`): found where the pointer is when asked, so
 * that a row scrolled, reused by the virtualized list or removed under a
 * pointer at rest is never taken for the one under it
 */
export function hoveredEmailId(): string | null {
  if (pointer === null || isForgotten || trackers === 0) return null
  return (
    document
      .elementFromPoint(pointer.x, pointer.y)
      ?.closest(ROW_SELECTOR)
      ?.getAttribute('data-email-id') ?? null
  )
}
