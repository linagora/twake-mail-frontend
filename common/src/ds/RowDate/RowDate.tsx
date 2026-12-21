// Upstream to twake-ui: no, a typographic detail of the Twake Mail list.
import { Box } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import { rowDateSx } from '@/ds/RowLine/rowText'

export interface RowDateProps {
  children: ReactNode
  /** The row stands out (unread): Semi Bold and black, not Regular and grey */
  isStrong?: boolean
  /**
   * 8 px before it (the default); false in a row that spaces its marks
   * itself, as a compact row does with its gap
   */
  isSpaced?: boolean
  'data-testid'?: string
}

/**
 * The date of a list row, as its subject: 12 px, Semi Bold when unread
 */
export function RowDate({
  children,
  isStrong = false,
  isSpaced = true,
  'data-testid': testId
}: RowDateProps): ReactElement {
  return (
    <Box
      component="span"
      sx={{
        ...rowDateSx(isStrong),
        // As tmail-flutter: 8 px after the attachment
        ...(isSpaced ? { ml: '8px' } : {}),
        whiteSpace: 'nowrap',
        // Cut with an ellipsis when its cell is too narrow
        minWidth: 0,
        overflow: 'hidden',
        textOverflow: 'ellipsis'
      }}
      data-testid={testId}
    >
      {children}
    </Box>
  )
}
