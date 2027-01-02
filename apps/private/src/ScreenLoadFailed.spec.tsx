import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderWithProviders } from '@common/testing/renderWithProviders'

import { ScreenLoadFailed } from './ScreenLoadFailed'

describe('ScreenLoadFailed', () => {
  it('shows the crash screen, and reloads the page on Retry', async () => {
    const reload = jest.fn()
    renderWithProviders(
      <ScreenLoadFailed
        error={new Error('Loading chunk 7 failed')}
        reload={reload}
      />
    )

    expect(screen.getByTestId('crash-error')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(reload).toHaveBeenCalledTimes(1)
  })
})
