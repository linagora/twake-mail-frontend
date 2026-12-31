import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'

import { renderDs } from '@/ds/testing/renderDs'

import { RowDate } from './RowDate'

describe('RowDate', () => {
  it('is Semi Bold when the row stands out, Regular otherwise', () => {
    renderDs(
      <>
        <RowDate isStrong data-testid="strong">
          Aug 29
        </RowDate>
        <RowDate data-testid="regular">Aug 28</RowDate>
      </>
    )

    expect(screen.getByTestId('strong')).toHaveStyle({ fontWeight: '600' })
    expect(screen.getByTestId('regular')).toHaveStyle({ fontWeight: '400' })
  })

  it('keeps 8 px before it, unless its row spaces its marks itself', () => {
    renderDs(
      <>
        <RowDate data-testid="spaced">Aug 29</RowDate>
        <RowDate isSpaced={false} data-testid="flush">
          Aug 28
        </RowDate>
      </>
    )

    expect(screen.getByTestId('spaced')).toHaveStyle({ marginLeft: '8px' })
    expect(screen.getByTestId('flush')).not.toHaveStyle({ marginLeft: '8px' })
  })
})
