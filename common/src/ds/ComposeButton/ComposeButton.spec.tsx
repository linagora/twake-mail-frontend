import { describe, expect, it, vi } from 'vitest'
import { Pen } from '@linagora/twake-icons'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { ComposeButton } from './ComposeButton'

describe('ComposeButton', () => {
  it('is a button named by its label, that calls onClick', async () => {
    const onClick = vi.fn()
    renderDs(<ComposeButton label="New message" icon={Pen} onClick={onClick} />)

    await userEvent.click(screen.getByRole('button', { name: 'New message' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('calls onClick once on a double click, and from the keyboard', async () => {
    const onClick = vi.fn()
    renderDs(<ComposeButton label="New message" icon={Pen} onClick={onClick} />)

    await userEvent.dblClick(
      screen.getByRole('button', { name: 'New message' })
    )
    expect(onClick).toHaveBeenCalledTimes(1)

    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledTimes(2)
  })
})
