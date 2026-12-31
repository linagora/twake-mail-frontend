import { describe, expect, it, type Mock, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'

import { renderDs } from '@/ds/testing/renderDs'

import {
  FilterableListbox,
  type FilterableListboxOption
} from './FilterableListbox'

const OPTIONS: FilterableListboxOption[] = [
  { id: 'inbox', label: 'Inbox', disabled: true },
  { id: 'work', label: 'Work', secondary: 'Work' },
  { id: 'clients', label: 'Clients', secondary: 'Work/Clients', level: 2 },
  { id: 'archive', label: 'Archive', secondary: 'Archive' }
]

function renderList(onSelect = vi.fn()): Mock {
  renderDs(
    <FilterableListbox
      options={OPTIONS}
      onSelect={onSelect}
      filterLabel="Search folders"
      listLabel="Folders"
      emptyLabel="No folder"
    />
  )
  return onSelect
}

describe('FilterableListbox', () => {
  it('keeps the focus in the field and moves the active option with the arrows', async () => {
    const onSelect = renderList()
    const field = screen.getByRole('combobox', { name: 'Search folders' })

    expect(field).toHaveFocus()
    // The first enabled option is active, the disabled one is skipped
    expect(field).toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: 'Work' }).id
    )
    expect(screen.getByRole('option', { name: 'Inbox' })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('option', { name: 'Clients' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(screen.getByRole('option', { name: 'Archive' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    await userEvent.keyboard('{Enter}')

    expect(onSelect).toHaveBeenCalledWith(OPTIONS[3])
  })

  it('filters on the label and the path, accents and case aside', async () => {
    const onSelect = renderList()

    await userEvent.keyboard('work cli')

    expect(screen.getAllByRole('option')).toHaveLength(1)
    expect(
      screen.getByRole('option', { name: 'Clients Work/Clients' })
    ).toBeVisible()
    await userEvent.click(screen.getByRole('option', { name: /Clients/ }))
    expect(onSelect).toHaveBeenCalledWith(OPTIONS[2])

    await userEvent.clear(screen.getByRole('combobox'))
    await userEvent.keyboard('nothing')
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.getByRole('status')).toHaveTextContent('No folder')
  })

  it('does not select a disabled option', async () => {
    const onSelect = renderList()

    await userEvent.click(screen.getByRole('option', { name: 'Inbox' }), {
      pointerEventsCheck: 0
    })

    expect(onSelect).not.toHaveBeenCalled()
  })

  it('announces how many options match once the filter changes', async () => {
    renderDs(
      <FilterableListbox
        options={OPTIONS}
        onSelect={vi.fn()}
        filterLabel="Search folders"
        listLabel="Folders"
        emptyLabel="No folder"
        resultsLabel={count => `${count} found`}
      />
    )
    // Always in the page: a region that appears with its text is not read
    const region = screen.getByRole('status')
    expect(region).toHaveTextContent('')

    await userEvent.keyboard('work')
    expect(region).toHaveTextContent('2 found')

    await userEvent.keyboard('zzz')
    expect(region).toHaveTextContent('0 found')
    // One live region: the empty message does not repeat it
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByText('No folder')).toBeVisible()
  })

  it('filters from a search pill named by its placeholder', async () => {
    const onSelect = vi.fn()
    renderDs(
      <FilterableListbox
        options={OPTIONS}
        onSelect={onSelect}
        filterLabel="Search folders"
        listLabel="Folders"
        emptyLabel="No folder"
        fieldVariant="search"
      />
    )
    const field = screen.getByRole('combobox', { name: 'Search folders' })

    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('placeholder', 'Search folders')
    await userEvent.type(field, 'arch{Enter}')

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'archive' })
    )
  })

  it('leaves the filtering to its parent when it is remote, and waits while busy', async () => {
    const onFilterChange = vi.fn()
    function Remote(): ReactElement {
      const [isBusy, setIsBusy] = useState(true)
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setIsBusy(false)
            }}
          >
            Searched
          </button>
          <FilterableListbox
            options={isBusy ? OPTIONS : []}
            onSelect={vi.fn()}
            filterLabel="Search folders"
            listLabel="Folders"
            emptyLabel="No folder"
            resultsLabel={count => `${count} found`}
            filtering="remote"
            onFilterChange={onFilterChange}
            isBusy={isBusy}
          />
        </>
      )
    }
    renderDs(<Remote />)

    await userEvent.type(screen.getByRole('combobox'), 'zz')

    expect(onFilterChange).toHaveBeenLastCalledWith('zz')
    // Not filtered here, and nothing said while the parent searches
    expect(screen.getAllByRole('option')).toHaveLength(OPTIONS.length)
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('')

    await userEvent.click(screen.getByRole('button', { name: 'Searched' }))

    expect(screen.getByText('No folder')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('0 found')
  })
})
