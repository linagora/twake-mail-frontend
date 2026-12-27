// Upstream to twake-ui: with RichTextEditor. The small button a selected
// text gets (the "assist" sparkle of a writing assistant, « Create a task »
// of a read email): twake-mui has no floating icon button of this look.
import { IconButton, Tooltip } from '@linagora/twake-mui'
import type { MouseEvent, ReactElement, ReactNode } from 'react'

/** The width and height of the button: 6 px around a 12 px icon */
export const SELECTION_ACTION_BUTTON_SIZE = 24

/** Where the button goes, in the element it is placed in (relative) */
export interface SelectionActionPosition {
  top: number
  left: number
}

export interface SelectionActionButtonProps {
  /** Accessible name and tooltip */
  label: string
  /** A 12 px icon, `aria-hidden` */
  icon: ReactNode
  position: SelectionActionPosition
  /** `primary`: blue icon (the writing assistant); `neutral`: the icon colour */
  tone?: 'primary' | 'neutral'
  /** What the button opens, for `aria-haspopup` */
  opens: 'menu' | 'dialog'
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
  'data-testid'?: string
}

/**
 * A paper disc, 6 px around a 12 px icon, with a soft shadow, placed under
 * the end of a selected text. A press does not take the focus from the
 * text, so that the selection stays what the button acts on.
 */
export function SelectionActionButton({
  label,
  icon,
  position,
  tone = 'primary',
  opens,
  onClick,
  'data-testid': testId
}: SelectionActionButtonProps): ReactElement {
  return (
    <Tooltip title={label}>
      <IconButton
        size="small"
        aria-label={label}
        aria-haspopup={opens}
        onClick={onClick}
        // The click must not move the caret: the selection is what is used
        onMouseDown={event => {
          event.preventDefault()
        }}
        data-testid={testId}
        sx={{
          position: 'absolute',
          top: position.top,
          left: position.left,
          zIndex: 2,
          p: '6px',
          color: tone === 'primary' ? 'primary.main' : 'text.icon',
          bgcolor: 'background.paper',
          boxShadow: 2,
          '&:hover': { bgcolor: 'background.paper' }
        }}
      >
        {icon}
      </IconButton>
    </Tooltip>
  )
}
