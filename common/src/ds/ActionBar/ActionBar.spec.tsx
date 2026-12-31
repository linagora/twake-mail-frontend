import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'
import { TOAST_AVOID, TOAST_AVOID_BAR } from '@/ds/ToastRegion/toastPlacement'

import { ActionBar, ActionBarButton } from './ActionBar'

describe('ActionBar', () => {
  it('is a named group of buttons, each running its action', async () => {
    const onReply = vi.fn()
    renderDs(
      <ActionBar label="Reply actions">
        <ActionBarButton icon={<span aria-hidden="true" />} onClick={onReply}>
          Reply
        </ActionBarButton>
        <ActionBarButton icon={<span aria-hidden="true" />} onClick={vi.fn()}>
          Forward
        </ActionBarButton>
      </ActionBar>
    )

    const group = screen.getByRole('group', { name: 'Reply actions' })
    expect(group).toBeVisible()
    expect(screen.getAllByRole('button')).toHaveLength(2)

    await userEvent.click(screen.getByRole('button', { name: 'Reply' }))

    expect(onReply).toHaveBeenCalledTimes(1)
  })

  it('asks the toasts to go above it', () => {
    renderDs(<ActionBar label="Reply actions">{null}</ActionBar>)

    expect(
      screen.getByRole('group', { name: 'Reply actions' })
    ).toHaveAttribute(TOAST_AVOID, TOAST_AVOID_BAR)
  })
})
