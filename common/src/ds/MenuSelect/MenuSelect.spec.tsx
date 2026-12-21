import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { MenuSelect } from './MenuSelect'

const OPTIONS = [
  { value: 'week', label: 'Last 7 days' },
  { value: 'custom', label: 'Custom range' }
]

describe('MenuSelect', () => {
  it('shows a check after the option picked only, and reports a pick of it again', async () => {
    const onChange = jest.fn()
    renderDs(
      <>
        <span id="date">Date</span>
        <MenuSelect
          labelId="date"
          value="custom"
          options={OPTIONS}
          onChange={onChange}
          valueLabel="From 01/10/2026 to 05/10/2026"
          inputTestId="date-select"
        />
      </>
    )

    const field = screen.getByRole('combobox', { name: 'Date' })
    expect(field).toHaveTextContent('From 01/10/2026 to 05/10/2026')
    expect(screen.getByTestId('date-select')).toBe(field)
    await userEvent.click(field)
    const listbox = await screen.findByRole('listbox', { name: 'Date' })
    const picked = within(listbox).getByRole('option', {
      name: 'Custom range'
    })
    expect(picked).toHaveAttribute('aria-selected', 'true')
    expect(picked.querySelector('svg')).not.toBe(null)
    expect(
      within(listbox)
        .getByRole('option', { name: 'Last 7 days' })
        .querySelector('svg')
    ).toBe(null)

    await userEvent.click(picked)
    expect(onChange).toHaveBeenCalledWith('custom')
  })

  it('shows the short label of the option picked in the field', () => {
    renderDs(
      <>
        <span id="language">Language</span>
        <MenuSelect
          labelId="language"
          value="fr"
          options={[
            { value: 'fr', label: 'French - Français', shortLabel: 'French' }
          ]}
          onChange={() => undefined}
        />
      </>
    )

    expect(
      screen.getByRole('combobox', { name: 'Language' })
    ).toHaveTextContent(/^French$/)
  })
})
