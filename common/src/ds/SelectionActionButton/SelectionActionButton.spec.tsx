import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { SelectionActionButton } from './SelectionActionButton'

describe('SelectionActionButton', () => {
  it('is named by its label, shows it as tooltip, and says what it opens', async () => {
    renderDs(
      <SelectionActionButton
        label="Create a task"
        icon={<span aria-hidden="true">+</span>}
        position={{ top: 10, left: 20 }}
        opens="dialog"
        onClick={jest.fn()}
      />
    )
    const button = screen.getByRole('button', { name: 'Create a task' })

    expect(button).toHaveAttribute('aria-haspopup', 'dialog')
    await userEvent.hover(button)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Create a task'
    )
  })

  it('acts on a click without taking the focus from the selected text', async () => {
    const onClick = jest.fn()
    renderDs(
      <>
        <input aria-label="Text" defaultValue="Selected" />
        <SelectionActionButton
          label="Assistant"
          icon={<span aria-hidden="true">+</span>}
          position={{ top: 0, left: 0 }}
          opens="menu"
          onClick={onClick}
        />
      </>
    )
    const text = screen.getByRole('textbox', { name: 'Text' })
    text.focus()

    await userEvent.click(screen.getByRole('button', { name: 'Assistant' }))

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(text).toHaveFocus()
  })
})
