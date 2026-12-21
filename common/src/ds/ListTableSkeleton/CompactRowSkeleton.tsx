// Upstream to twake-ui: no, the shapes of the compact email row while the list
// loads: the three lines (sender and date, subject, preview) of the text of
// the real row, 21 px for the 16 px sender then 18.4 px, 2 px apart, beside
// the 40 px avatar in the middle of its 48 px touch target.
import { Box, Skeleton } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { COMPACT_AVATAR_SIZE } from '@/ds/SelectableAvatar/SelectableAvatar'

/** The line of the 16 px sender (`h5`, `body1`), then of the other lines */
const SENDER_LINE = 21
const LINE = 18.4

const LINES_SX = {
  display: 'flex',
  flexDirection: 'column',
  gap: '2px'
} as const

const TARGET_SX = { width: 48, height: 48, flexShrink: 0 } as const

function lineSx(height: number): Record<string, unknown> {
  return { display: 'flex', alignItems: 'center', height }
}

/** The avatar of a compact row */
export function CompactAvatarSkeleton(): ReactElement {
  return (
    <Box
      className="u-flex u-flex-items-center u-flex-justify-center"
      sx={TARGET_SX}
    >
      <Skeleton
        variant="circular"
        width={COMPACT_AVATAR_SIZE}
        height={COMPACT_AVATAR_SIZE}
      />
    </Box>
  )
}

/**
 * The three lines of a compact row; `isTagged`: a search result, whose
 * folder pill (24 px) makes the subject line taller
 */
export function CompactLinesSkeleton({
  isTagged = false
}: {
  isTagged?: boolean
}): ReactElement {
  return (
    <Box sx={LINES_SX}>
      <Box sx={lineSx(SENDER_LINE)}>
        <Skeleton width="40%" height={16} className="u-flex-auto" />
        <Skeleton width={48} height={12} className="u-ml-1" />
      </Box>
      <Box sx={lineSx(isTagged ? 24 : LINE)}>
        <Skeleton width="60%" height={12} />
      </Box>
      <Box sx={lineSx(LINE)}>
        <Skeleton width="90%" height={12} />
      </Box>
    </Box>
  )
}
