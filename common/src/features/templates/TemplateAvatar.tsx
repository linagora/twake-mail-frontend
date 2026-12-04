import { Icon, Template } from '@linagora/twake-icons'
import { Avatar } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

export interface TemplateAvatarProps {
  /** Diameter in px */
  size?: number
  'data-testid'?: string
}

/**
 * What stands for a template in the list of the Templates folder, in place
 * of a correspondent: a template icon on a teal disc. Decorative: the row
 * says it is a template in its name.
 */
export function TemplateAvatar({
  size = 24,
  'data-testid': testId
}: TemplateAvatarProps): ReactElement {
  return (
    <Avatar aria-hidden size={size} color="downy" data-testid={testId}>
      <Icon icon={Template} size={Math.round(size * 0.55)} aria-hidden="true" />
    </Avatar>
  )
}
