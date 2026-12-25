import {
  VirtuosoMockContext,
  type VirtualizedTableColumn,
  type VirtualizedTableRow
} from '@linagora/twake-mui'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import type { VirtualizedListTableProps } from './VirtualizedListTable'

import { renderDs } from '@/ds/testing/renderDs'
import { declaredStyle } from '@common/testing/declaredStyle'

import {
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

  it('paints the read rows, not the unread nor the selected ones, with readRowBackground', () => {
    renderTable(jest.fn(), {
      rowLayout: { paddingX: 16, paddingTop: 8, paddingBottom: 8, gap: 8 },
      readRowBackground: 'rgb(1, 2, 3)',
      getRowProps: row => ({
        'data-testid': 'file-row',
        ...(row.id === 'b' ? { 'data-unread': 'true' } : {})
      }),
      isSelectedItem: row => row.id === 'c'
    })

    const [read, unread, selected] = screen.getAllByTestId('file-row')
    if (!read || !unread || !selected) throw new Error('Three rows expected')
    expect(declaredStyle(read, 'background-color')).toBe('rgb(1, 2, 3)')
    expect(declaredStyle(unread, 'background-color')).not.toBe('rgb(1, 2, 3)')
    expect(declaredStyle(selected, 'background-color')).not.toBe('rgb(1, 2, 3)')
  })

  it('keeps the read background of a row under the pointer, not of a selected one', () => {
    renderTable(jest.fn(), {
      rowLayout: { paddingX: 16, paddingTop: 8, paddingBottom: 8, gap: 8 },
      readRowBackground: 'rgb(1, 2, 3)'
    })

    const hoverRules = Array.from(document.styleSheets)
      .flatMap(sheet => Array.from(sheet.cssRules))
      .filter(
        (rule): rule is CSSStyleRule =>
          rule instanceof CSSStyleRule &&
          rule.style.getPropertyValue('background-color') === 'rgb(1, 2, 3)'
      )
      .flatMap(rule => rule.selectorText.split(','))
      .filter(selector => selector.includes(':hover'))
    expect(hoverRules).toEqual([
      expect.stringMatching(
        /:not\(\[data-unread\]\):not\(\.Mui-selected\):hover$/
      )
    ])
  })

  it('paints no row without readRowBackground', () => {
    renderTable(jest.fn(), {
      rowLayout: { paddingX: 16, paddingTop: 8, paddingBottom: 8, gap: 8 }
    })

    for (const row of screen.getAllByTestId('file-row')) {
      expect(declaredStyle(row, 'background-color')).toBe('')
    }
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
    // Reports widths for the scroller only: virtuoso observes its rows too
    let reportWidth: (width: number) => void = () => undefined
    class ResizeObserverMock implements ResizeObserver {
      readonly #callback: ResizeObserverCallback
      constructor(callback: ResizeObserverCallback) {
        this.#callback = callback
      }
      observe(target: Element): void {
        if (!target.classList.contains('MuiTableContainer-root')) return
        reportWidth = width => {
          this.#callback(
            [{ target, contentRect: { width } } as ResizeObserverEntry],
            this
          )
        }
        reportWidth(1024)
      }
      unobserve(): void {
        // nothing to stop
      }
      disconnect(): void {
        // nothing to stop
      }
    }
    const stub = globalThis.ResizeObserver
    globalThis.ResizeObserver = ResizeObserverMock
    renderTable(jest.fn(), { compactColumns: COMPACT_COLUMNS })
    globalThis.ResizeObserver = stub
    const headers = (): (string | null)[] =>
      screen.getAllByRole('columnheader').map(header => header.textContent)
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
