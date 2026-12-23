import { afterEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import { pointMouseAt } from '@common/testing/mousePointer'

import {
  forgetHoveredEmailRow,
  hoveredEmailId,
  useHoveredEmailRowTracking
} from './hoveredEmailRow'

function Rows({ isEnabled }: { isEnabled: boolean }): ReactElement {
  useHoveredEmailRowTracking(isEnabled)
  return (
    <table>
      <tbody>
        <tr data-email-id="e1">
          <td>First</td>
        </tr>
        <tr data-email-id="e2">
          <td>Second</td>
        </tr>
      </tbody>
    </table>
  )
}

async function hover(text: string): Promise<void> {
  const element = screen.getByText(text)
  pointMouseAt(element)
  await userEvent.hover(element)
}

describe('hoveredEmailId', () => {
  afterEach(() => {
    pointMouseAt(null)
  })

  it('gives the row under the mouse pointer', async () => {
    render(<Rows isEnabled />)

    await hover('Second')

    expect(hoveredEmailId()).toBe('e2')
  })

  it('tracks nothing while the preference is off', async () => {
    render(<Rows isEnabled={false} />)

    await hover('Second')

    expect(hoveredEmailId()).toBe(null)
  })

  it('takes no touch for a hover', () => {
    render(<Rows isEnabled />)
    pointMouseAt(screen.getByText('First'))

    fireEvent.pointerMove(screen.getByText('First'), { pointerType: 'touch' })

    expect(hoveredEmailId()).toBe(null)
  })

  it('gives the row under a pointer at rest once the rows moved under it', async () => {
    render(<Rows isEnabled />)
    await hover('First')

    // Scrolled, or the row removed: another one comes under the pointer
    pointMouseAt(screen.getByText('Second'))

    expect(hoveredEmailId()).toBe('e2')
  })

  it('forgets the row once the pointer left the window', async () => {
    render(<Rows isEnabled />)
    await hover('First')

    fireEvent(
      document,
      new PointerEvent('pointerout', {
        pointerType: 'mouse',
        relatedTarget: null
      })
    )

    expect(hoveredEmailId()).toBe(null)
  })

  it('forgets the row once the keyboard moved the focus, until the mouse moves', async () => {
    render(<Rows isEnabled />)
    await hover('First')

    forgetHoveredEmailRow()
    expect(hoveredEmailId()).toBe(null)

    fireEvent.pointerMove(screen.getByText('First'), {
      pointerType: 'mouse',
      clientX: 12,
      clientY: 34
    })
    expect(hoveredEmailId()).toBe('e1')
  })

  it('forgets the row once an arrow key or Tab moved the focus', async () => {
    render(<Rows isEnabled />)
    await hover('First')

    fireEvent.keyDown(screen.getByText('Second'), { key: 'ArrowDown' })
    expect(hoveredEmailId()).toBe(null)
  })

  it('keeps the row forgotten for a move the browser sends at the same place', async () => {
    render(<Rows isEnabled />)
    await hover('First')
    fireEvent.keyDown(document.body, { key: 'Tab' })

    // The rows scrolled under the pointer at rest
    fireEvent.pointerMove(screen.getByText('Second'), { pointerType: 'mouse' })

    expect(hoveredEmailId()).toBe(null)
  })

  it('forgets the row once the list is gone', async () => {
    const { unmount } = render(<Rows isEnabled />)
    await hover('First')

    unmount()

    expect(hoveredEmailId()).toBe(null)
  })
})
