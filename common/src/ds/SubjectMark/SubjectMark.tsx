// Upstream to twake-ui: no, the marks before the subject of a mail row (a
// calendar event, an email its sender set important): an outline icon in
// text.secondary (20 px, 18 on a phone), read or unread, centred on the
// subject it precedes (8 px before it, 4 on a phone).
import { Icon, type IconProps } from '@linagora/twake-icons'
import { Box } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

const MARK_SX = {
  display: 'inline-flex',
  alignItems: 'center',
  flexShrink: 0,
  // One line high, the icon centred on it and overflowing it: in the text of
  // the subject it never makes the line, and so the row, taller
  height: '1lh',
  verticalAlign: 'top',
  color: 'text.secondary'
} as const

export interface SubjectMarkProps {
  icon: IconProps['icon']
  /** The space after it, in px */
  gap: 4 | 8
  size?: 18 | 20
  'data-testid'?: string
}

/** Decorative: the row says it in its name */
export function SubjectMark({
  icon,
  gap,
  size = 20,
  'data-testid': testId
}: SubjectMarkProps): ReactElement {
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{ ...MARK_SX, mr: `${String(gap)}px` }}
      data-testid={testId}
    >
      <Icon icon={icon} size={size} />
    </Box>
  )
}
