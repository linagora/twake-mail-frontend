import { describe, expect, it } from 'vitest'
import { Icon, Cross } from '@linagora/twake-icons'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { ActionIconButton } from './ActionIconButton'

describe('ActionIconButton', () => {
  it('is a small icon button named by its label', () => {
    renderDs(
      <ActionIconButton label="Close">
        <Icon icon={Cross} size={16} aria-hidden="true" />
      </ActionIconButton>
    )

    const button = screen.getByRole('button', { name: 'Close' })
    expect(button).toHaveClass('MuiIconButton-sizeSmall')
    expect(button.querySelector('svg')).toBeInTheDocument()
  })

  it('keeps its tooltip off the way of the controls around it', async () => {
    renderDs(
      <ActionIconButton label="Formatting options">
        <Icon icon={Cross} size={16} aria-hidden="true" />
      </ActionIconButton>
    )

    await userEvent.hover(
      screen.getByRole('button', { name: 'Formatting options' })
    )
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Formatting options')
    expect(getComputedStyle(tooltip).pointerEvents).toBe('none')
  })
})
