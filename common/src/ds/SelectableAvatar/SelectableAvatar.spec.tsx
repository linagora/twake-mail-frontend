import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'

import { renderDs } from '@/ds/testing/renderDs'

import { SelectableAvatar } from './SelectableAvatar'

function Harness(): ReactElement {
  const [checked, setChecked] = useState(false)
  return (
    <SelectableAvatar
      avatar={<i>A</i>}
      checked={checked}
      onClick={() => {
        setChecked(value => !value)
      }}
      label="Select Hi"
    />
  )
}

describe('SelectableAvatar', () => {
  it('is a checkbox named by its label, the avatar until checked', async () => {
    renderDs(<Harness />)

    const checkbox = screen.getByRole('checkbox', { name: 'Select Hi' })
    expect(checkbox).toHaveAttribute('aria-checked', 'false')
    expect(checkbox).toHaveTextContent('A')

    await userEvent.click(checkbox)

    expect(checkbox).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByText('A')).toBe(null)
  })

  it('draws the checked box by default, a larger round check when asked', () => {
    const { rerender } = renderDs(
      <SelectableAvatar avatar="A" checked onClick={vi.fn()} label="Hi" />
    )
    const glyph = (): Element | null =>
      screen.getByRole('checkbox').querySelector('svg')
    const squarePath = glyph()?.innerHTML

    rerender(
      <SelectableAvatar
        avatar="A"
        checked
        onClick={vi.fn()}
        label="Hi"
        checkedLook="round"
      />
    )

    expect(glyph()?.innerHTML).not.toBe(squarePath)
    expect(glyph()).toHaveAttribute('width', '20')
  })

  it.each(['square', 'round'] as const)(
    'shows an empty %s box in place of the avatar while rows are selected',
    look => {
      renderDs(
        <SelectableAvatar
          avatar={<i>A</i>}
          checked={false}
          isSelecting
          onClick={vi.fn()}
          label="Select Hi"
          checkedLook={look}
          data-testid="avatar"
        />
      )
      const checkbox = screen.getByRole('checkbox', { name: 'Select Hi' })

      expect(checkbox).toHaveAttribute('aria-checked', 'false')
      expect(screen.queryByText('A')).toBe(null)
      expect(screen.getByTestId('avatar-empty')).toBeInTheDocument()
    }
  )
})
