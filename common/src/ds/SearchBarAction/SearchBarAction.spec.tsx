import { describe, expect, it, vi } from 'vitest'
import { Filter } from '@linagora/twake-icons'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { SearchBarAction } from './SearchBarAction'

describe('SearchBarAction', () => {
  it('is a named icon button, marked while it applies', async () => {
    const onClick = vi.fn()
    renderDs(
      <SearchBarAction
        label="Advanced search"
        icon={Filter}
        isActive
        onClick={onClick}
        aria-haspopup="dialog"
      />
    )

    const button = screen.getByRole('button', { name: 'Advanced search' })
    expect(button).toHaveAttribute('aria-haspopup', 'dialog')
    expect(button).toHaveAttribute('data-active', 'true')
    await userEvent.click(button)

    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
