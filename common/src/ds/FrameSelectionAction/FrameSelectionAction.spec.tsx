import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'

import { renderDs } from '@/ds/testing/renderDs'
import { selectInDocument } from '@/ds/testing/selectInDocument'

import { FrameSelectionAction } from './FrameSelectionAction'

/** A frame of the page holding `html`, and the action under its selection */
function FramedText({
  html,
  onSelect
}: {
  html: string
  onSelect: (text: string, anchor: HTMLElement) => void
}): ReactElement {
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null)
  return (
    <div className="u-pos-relative">
      <iframe
        title="Email"
        ref={element => {
          if (element === null || element === frame) return
          const frameDocument = element.contentDocument
          if (frameDocument !== null) frameDocument.body.innerHTML = html
          setFrame(element)
        }}
      />
      <FrameSelectionAction
        frame={frame}
        label="Create a task"
        icon={<span aria-hidden="true">+</span>}
        onSelect={onSelect}
        data-testid="selection-button"
      />
      <button type="button">After</button>
    </div>
  )
}

function frameDocument(): Document {
  const frame = screen.getByTitle<HTMLIFrameElement>('Email')
  const document = frame.contentDocument
  if (document === null) throw new Error('No document in the frame')
  return document
}

/** Selects the text of `selector` in the frame, as the user would */
function select(selector: string): void {
  const document = frameDocument()
  const element = document.querySelector(selector)
  if (element === null) throw new Error(`No ${selector} in the frame`)
  act(() => {
    selectInDocument(document, element)
  })
}

function unselect(): void {
  const document = frameDocument()
  act(() => {
    document.getSelection()?.removeAllRanges()
    document.dispatchEvent(new Event('selectionchange'))
  })
}

describe('FrameSelectionAction', () => {
  it('shows a button while some text of the frame is selected, and hands it the text', async () => {
    const onSelect = jest.fn()
    renderDs(
      <FramedText
        html="<p>Hello,</p><p id='ask'>  Please send the slides by Friday. </p>"
        onSelect={onSelect}
      />
    )
    expect(screen.queryByRole('button', { name: 'Create a task' })).toBe(null)

    select('#ask')
    await userEvent.click(screen.getByRole('button', { name: 'Create a task' }))

    expect(onSelect).toHaveBeenCalledWith(
      'Please send the slides by Friday.',
      screen.getByTestId('selection-button')
    )
  })

  it('goes away when the selection is gone, or only holds spaces', () => {
    renderDs(
      <FramedText
        html="<p id='text'>Hello</p><p id='blank'> </p>"
        onSelect={jest.fn()}
      />
    )
    select('#text')
    expect(screen.getByRole('button', { name: 'Create a task' })).toBeVisible()

    unselect()
    expect(screen.queryByRole('button', { name: 'Create a task' })).toBe(null)

    select('#blank')
    expect(screen.queryByRole('button', { name: 'Create a task' })).toBe(null)
  })

  it('comes right after the frame in the tab order', async () => {
    renderDs(<FramedText html="<p id='text'>Hello</p>" onSelect={jest.fn()} />)
    select('#text')
    const button = screen.getByRole('button', { name: 'Create a task' })

    expect(
      screen.getByTitle('Email').compareDocumentPosition(button) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    screen.getByRole('button', { name: 'After' }).focus()
    await userEvent.tab({ shift: true })
    expect(button).toHaveFocus()
  })
})
