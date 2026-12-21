// Upstream to twake-ui: no, a composition of twake-mui's `Empty` with its
// tile look and the envelope of the Mail app icon of twake-icons, for every
// empty email list.
import { Mail, type IconProps } from '@linagora/twake-icons'
import { Empty } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

export interface EmptyListViewProps {
  title: string
  /** Below the title, in grey; none when null */
  text?: string | null
  /** The glyph on the tile, the Mail app icon by default */
  icon?: IconProps['icon']
  /** Below the text: what to do about it (a button) */
  children?: ReactNode
  'data-testid'?: string
}

/**
 * An empty list of emails: the decorative Mail app icon (or another glyph)
 * on twake-mui's empty state tile, the reason as a title, an optional hint
 * and an optional action below.
 */
export function EmptyListView({
  title,
  text = null,
  icon = Mail,
  children,
  'data-testid': testId
}: EmptyListViewProps): ReactElement {
  return (
    <Empty
      icon={icon}
      iconLook="tile"
      title={title}
      text={text}
      componentsProps={{ title: { component: 'p' } }}
      data-testid={testId}
    >
      {children}
    </Empty>
  )
}
