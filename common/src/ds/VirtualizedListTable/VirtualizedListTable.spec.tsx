import {
  VirtuosoMockContext,
  type VirtualizedTableColumn,
  type VirtualizedTableRow
} from '@linagora/twake-mui'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import type { VirtualizedListTableProps } from './VirtualizedListTable'

import { mockElementWidth } from '@/ds/testing/mockElementWidth'
import { renderDs } from '@/ds/testing/renderDs'

import {
  CHECKABLE_COMPACT_FROM,
  COMPACT_BELOW,
  moveRowFocus,
  ROW_FOCUS_ATTRIBUTE,
  VirtualizedListTable
} from './VirtualizedListTable'

const COLUMNS: VirtualizedTableColumn[] = [
  { id: 'name', label: 'Name', sortable: false },
  { id: 'size', label: 'Size', width: 80, sortable: false }
]

const ROWS: VirtualizedTableRow[] = [
  { id: 'a', name: 'Alpha', size: '1 KB' },
  { id: 'b', name: 'Beta', size: '2 KB' },
  { id: 'c', name: 'Gamma', size: '3 KB' }
]

function NameCell({
  row,
  column
}: {
  row?: VirtualizedTableRow
  column?: VirtualizedTableColumn
}): ReactElement | null {
  if (!row || !column) return null
  const value = typeof row[column.id] === 'string' ? String(row[column.id]) : ''
  if (column.id !== 'name') return <>{value}</>
  return (
    <button type="button" {...{ [ROW_FOCUS_ATTRIBUTE]: true }}>
      {value}
    </button>
  )
}

const COMPACT_COLUMNS: VirtualizedTableColumn[] = [
  { id: 'name', label: 'File', sortable: false }
]

const CHECKABLE_COMPACT_COLUMNS: VirtualizedTableColumn[] = [
  { id: 'select', label: 'Select', width: 40, sortable: false },
  ...COMPACT_COLUMNS
]

function headers(): (string | null)[] {
  return screen.getAllByRole('columnheader').map(header => header.textContent)
}

/** Renders the table, its scroller measured 1024 px wide first */
function renderMeasured(
  props: Partial<VirtualizedListTableProps>
): (width: number) => void {
  const { reportWidth, restore } = mockElementWidth(target =>
    target.classList.contains('MuiTableContainer-root')
  )
  renderTable(jest.fn(), props)
  restore()
  return reportWidth
}

function renderTable(
  onEndReached = jest.fn(),
  props: Partial<VirtualizedListTableProps> = {}
): ReturnType<typeof renderDs> {
  return renderDs(
    <VirtuosoMockContext.Provider
      value={{ viewportHeight: 10_000, itemHeight: 40 }}
    >
      <VirtualizedListTable
        label="Files"
        rows={ROWS}
        rowCount={42}
        columns={COLUMNS}
        computeItemKey={(_index, row) => String(row.id)}
        getRowProps={row => ({
          'data-testid': 'file-row',
          'data-file-id': String(row.id)
        })}
        endReached={onEndReached}
        componentsProps={{ rowContent: { children: <NameCell /> } }}
        data-testid="files"
        {...props}
      />
    </VirtuosoMockContext.Provider>
  )
}

describe('VirtualizedListTable', () => {
  it('is a named table whose column headers name the cells', () => {
    renderTable()

    const table = screen.getByRole('table', { name: 'Files' })
    expect(table).toHaveAttribute('aria-rowcount', '43')
    expect(
      screen.getAllByRole('columnheader').map(header => header.textContent)
    ).toEqual(['Name', 'Size'])
    expect(screen.getByTestId('files')).toContainElement(table)
  })

  it('says that its rows are being replaced while it is busy', () => {
    renderTable(jest.fn(), { isBusy: true })

    expect(screen.getByRole('table', { name: 'Files' })).toHaveAttribute(
      'aria-busy',
      'true'
    )
  })

  it('is not busy by default', () => {
    renderTable()

    expect(
      screen.getByRole('table', { name: 'Files' }).hasAttribute('aria-busy')
    ).toBe(false)
  })

  it('goes from the control before it to the first row with Tab', async () => {
    renderDs(
      <>
        <button type="button">Before</button>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 10_000, itemHeight: 40 }}
        >
          <VirtualizedListTable
            label="Files"
            rows={ROWS}
            columns={COLUMNS}
            computeItemKey={(_index, row) => String(row.id)}
            componentsProps={{ rowContent: { children: <NameCell /> } }}
            data-testid="files"
          />
        </VirtuosoMockContext.Provider>
      </>
    )
    screen.getByRole('button', { name: 'Before' }).focus()

    await userEvent.tab()

    expect(screen.getByRole('button', { name: 'Alpha' })).toHaveFocus()
    expect(screen.getByTestId('files')).toHaveAttribute('tabindex', '-1')
  })

  it('puts the attributes of each row on its table row', () => {
    renderTable()

    const rows = screen.getAllByTestId('file-row')
    expect(rows.map(row => row.getAttribute('data-file-id'))).toEqual([
      'a',
      'b',
      'c'
    ])
    expect(rows[0]).toHaveAttribute('aria-rowindex', '2')
    const [, beta] = rows
    if (!beta) throw new Error('Three rows expected')
    expect(within(beta).getByRole('cell', { name: '2 KB' })).toBeVisible()
  })

  it('moves the focus between rows with the arrow keys', async () => {
    renderTable()
    screen.getByRole('button', { name: 'Alpha' }).focus()

    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(screen.getByRole('button', { name: 'Gamma' })).toHaveFocus()

    await userEvent.keyboard('{ArrowUp}')
    expect(screen.getByRole('button', { name: 'Beta' })).toHaveFocus()

    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(screen.getByRole('button', { name: 'Gamma' })).toHaveFocus()
  })

  it('focuses the first row in view, not one rendered above it', () => {
    renderTable()
    const table = screen.getByRole('table')
    const tops: Record<string, number> = { a: -80, b: -40, c: 0 }
    jest
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement): DOMRect {
        const id = this.getAttribute('data-file-id')
        return new DOMRect(0, id === null ? 0 : (tops[id] ?? 0), 100, 40)
      })

    expect(moveRowFocus(table, null, 1)).toBe(true)
    expect(screen.getByRole('button', { name: 'Gamma' })).toHaveFocus()
  })

  it('focuses the first row rendered when none is in view', () => {
    renderTable()
    const table = screen.getByRole('table')
    jest
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement): DOMRect {
        const isRow = this.hasAttribute('data-file-id')
        return new DOMRect(0, isRow ? -40 : 0, 100, 40)
      })

    expect(moveRowFocus(table, null, 1)).toBe(true)
    expect(screen.getByRole('button', { name: 'Alpha' })).toHaveFocus()
  })

  it('reports the end of the list', async () => {
    const onEndReached = jest.fn()
    renderTable(onEndReached)

    await waitFor(() => {
      expect(onEndReached).toHaveBeenCalledWith(2)
    })
  })

  it('switches to the compact columns when it is narrow', async () => {
    const reportWidth = renderMeasured({ compactColumns: COMPACT_COLUMNS })
    expect(headers()).toEqual(['Name', 'Size'])

    act(() => {
      reportWidth(390)
    })

    await waitFor(() => {
      expect(headers()).toEqual(['File'])
    })
    act(() => {
      reportWidth(800)
    })
    await waitFor(() => {
      expect(headers()).toEqual(['Name', 'Size'])
    })
  })

  it('adds the checkbox column to the compact ones from 480 px, unless they are forced', async () => {
    const reportWidth = renderMeasured({
      compactColumns: COMPACT_COLUMNS,
      checkableCompactColumns: CHECKABLE_COMPACT_COLUMNS
    })

    act(() => {
      reportWidth(CHECKABLE_COMPACT_FROM)
    })
    await waitFor(() => {
      expect(headers()).toEqual(['Select', 'File'])
    })
    act(() => {
      reportWidth(CHECKABLE_COMPACT_FROM - 1)
    })
    await waitFor(() => {
      expect(headers()).toEqual(['File'])
    })
    act(() => {
      reportWidth(COMPACT_BELOW)
    })
    await waitFor(() => {
      expect(headers()).toEqual(['Name', 'Size'])
    })
  })

  it('keeps the forced compact columns without the checkbox, whatever the width', () => {
    renderMeasured({
      compactColumns: COMPACT_COLUMNS,
      checkableCompactColumns: CHECKABLE_COMPACT_COLUMNS,
      compact: true
    })

    expect(headers()).toEqual(['File'])
  })

  it('uses the compact columns when asked to, whatever the width', () => {
    renderTable(jest.fn(), { compactColumns: COMPACT_COLUMNS, compact: true })

    expect(
      screen.getAllByRole('columnheader').map(header => header.textContent)
    ).toEqual(['File'])
  })

  it('leaves room after the last row, hidden to screen readers', () => {
    const { container } = renderTable(jest.fn(), { bottomInset: 88 })

    const spacer = container.querySelector('tfoot tr')
    expect(spacer).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getAllByRole('row')).toHaveLength(ROWS.length + 1)
  })

  it('shows its footer inside the table, after the last row, before the room left', () => {
    const { container } = renderTable(jest.fn(), {
      bottomInset: 88,
      footer: <span role="progressbar" aria-label="Loading" />
    })

    const footRows = container.querySelectorAll('tfoot tr')
    expect(footRows).toHaveLength(2)
    expect(footRows[0]).toContainElement(
      screen.getByRole('progressbar', { name: 'Loading' })
    )
    expect(footRows[1]).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByTestId('files')).toContainElement(
      container.querySelector('tfoot')
    )
  })

  it('renders no footer without content nor room', () => {
    const { container } = renderTable()

    expect(container.querySelector('tfoot')).toBe(null)
  })
})
