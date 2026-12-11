import { Skeleton } from '@linagora/twake-mui'
import { act, screen } from '@testing-library/react'

import { mockElementWidth } from '@/ds/testing/mockElementWidth'
import { renderDs } from '@/ds/testing/renderDs'
import { CHECKABLE_COMPACT_FROM } from '@/ds/VirtualizedListTable/VirtualizedListTable'

import { ListTableSkeleton } from './ListTableSkeleton'

const ROW_LAYOUT = { paddingX: 8, paddingTop: 6, paddingBottom: 5, gap: 8 }

function renderSkeleton(compact: boolean): void {
  renderDs(
    <ListTableSkeleton
      columns={[
        { id: 'a', width: 40, cell: <Skeleton data-testid="wide-cell" /> },
        { id: 'b', cell: <Skeleton data-testid="wide-cell" /> }
      ]}
      compactColumns={[
        { id: 'c', cell: <Skeleton data-testid="compact-cell" /> }
      ]}
      compact={compact}
      rowCount={3}
      rowLayout={ROW_LAYOUT}
      cellHeight={32}
      data-testid="skeleton"
    />
  )
}

describe('ListTableSkeleton', () => {
  it('draws a cell per column and row, in a busy region', () => {
    renderSkeleton(false)

    expect(screen.getByTestId('skeleton')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getAllByTestId('wide-cell')).toHaveLength(6)
    expect(screen.queryByTestId('compact-cell')).toBe(null)
  })

  it('uses the compact columns when asked', () => {
    renderSkeleton(true)

    expect(screen.getAllByTestId('compact-cell')).toHaveLength(3)
    expect(screen.queryByTestId('wide-cell')).toBe(null)
  })

  it('takes the compact columns with a checkbox as the table does, unless forced', () => {
    const { reportWidth, restore } = mockElementWidth(
      target => target.getAttribute('data-testid') === 'skeleton'
    )
    const { rerender } = renderDs(
      <ListTableSkeleton
        columns={[{ id: 'a', cell: <Skeleton data-testid="wide-cell" /> }]}
        compactColumns={[
          { id: 'c', cell: <Skeleton data-testid="compact-cell" /> }
        ]}
        checkableCompactColumns={[
          { id: 'k', cell: <Skeleton data-testid="check-cell" /> },
          { id: 'c', cell: <Skeleton data-testid="compact-cell" /> }
        ]}
        rowCount={2}
        rowLayout={ROW_LAYOUT}
        cellHeight={32}
        data-testid="skeleton"
      />
    )
    restore()

    act(() => {
      reportWidth(CHECKABLE_COMPACT_FROM)
    })
    expect(screen.getAllByTestId('check-cell')).toHaveLength(2)

    act(() => {
      reportWidth(CHECKABLE_COMPACT_FROM - 1)
    })
    expect(screen.queryByTestId('check-cell')).toBe(null)
    expect(screen.getAllByTestId('compact-cell')).toHaveLength(2)

    act(() => {
      reportWidth(CHECKABLE_COMPACT_FROM)
    })
    rerender(
      <ListTableSkeleton
        columns={[{ id: 'a', cell: <Skeleton data-testid="wide-cell" /> }]}
        compactColumns={[
          { id: 'c', cell: <Skeleton data-testid="compact-cell" /> }
        ]}
        checkableCompactColumns={[
          { id: 'k', cell: <Skeleton data-testid="check-cell" /> },
          { id: 'c', cell: <Skeleton data-testid="compact-cell" /> }
        ]}
        compact
        rowCount={2}
        rowLayout={ROW_LAYOUT}
        cellHeight={32}
        data-testid="skeleton"
      />
    )
    expect(screen.queryByTestId('check-cell')).toBe(null)
  })

  it('is hidden to screen readers', () => {
    renderSkeleton(false)

    expect(screen.queryByRole('table')).toBe(null)
  })
})
