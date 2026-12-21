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

  it('keeps the field inside its 40 px outline, with no vertical padding', () => {
    renderDs(
      <>
        <span id="date">Date</span>
        <MenuSelect
          labelId="date"
          value="week"
          options={OPTIONS}
          onChange={jest.fn()}
        />
      </>
    )

    const field = screen.getByRole('combobox', { name: 'Date' })
    expect(getComputedStyle(field).paddingTop).toBe('0px')
    expect(getComputedStyle(field).paddingBottom).toBe('0px')
  })

  it('keeps its menu under the field, scrolling when the window is short', async () => {
    renderDs(
      <>
        <span id="sort">Sort by</span>
        <MenuSelect
          labelId="sort"
          value="week"
          options={OPTIONS}
          onChange={jest.fn()}
        />
      </>
    )
    const field = screen.getByRole('combobox', { name: 'Sort by' })
    const outline = field.parentElement
    if (outline === null) throw new Error('No outline')
    jest
      .spyOn(outline, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, window.innerHeight - 240, 300, 40))

    await userEvent.click(field)

    const paper = (await screen.findByRole('listbox')).closest<HTMLElement>(
      '.MuiPaper-root'
    )
    // 200 px below the field, less the 4 px gap and 16 px from the bottom
    expect(paper && getComputedStyle(paper).maxHeight).toBe('180px')
  })

  it('reports a pick typed on the closed field, and a pick in the menu once', async () => {
    const onChange = jest.fn()
    renderDs(
      <>
        <span id="date">Date</span>
        <MenuSelect
          labelId="date"
          value="week"
          options={OPTIONS}
          onChange={onChange}
        />
      </>
    )

    const field = screen.getByRole('combobox', { name: 'Date' })
    field.focus()
    await userEvent.keyboard('c')
    expect(screen.queryByRole('listbox')).toBe(null)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith('custom')

    await userEvent.click(field)
    await userEvent.click(
      within(await screen.findByRole('listbox')).getByRole('option', {
        name: 'Custom range'
      })
    )
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith('custom')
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
