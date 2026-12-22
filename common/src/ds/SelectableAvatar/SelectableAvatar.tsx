// Upstream to twake-ui: the empty box, as a `CheckboxBlank` glyph of
// twake-icons (docs/twake-mui-gaps.md). The compact rows of the list: the
// avatar of the sender is where a row is selected, and once selected it
// turns into the glyph of twake-mui's checked `Checkbox` (or a round check,
// the selection of Teammail 1.1 on a phone), in the middle of a 48 px touch
// target. While rows are selected, an unchecked one shows an empty box, as
// tmail-flutter. The avatar is a checkbox of its own, reached by keyboard
// and named by its label.
import {
  CheckCircle,
  CheckSquare,
  Icon,
  RadioUnchecked
} from '@linagora/twake-icons'
import { Box, ButtonBase } from '@linagora/twake-mui'
import type { MouseEvent, ReactElement, ReactNode, Ref } from 'react'

/** The avatar of a compact row, in px */
export const COMPACT_AVATAR_SIZE = 40

/** The grey of the unticked checkbox of a list row */
const UNTICKED_COLOR = 'rgb(var(--twake-palette-text-primaryChannel) / 0.38)'

/**
 * The empty box of an unchecked row while rows are selected, the outline of
 * `CheckSquare` (16 px, corners of 2 px): twake-icons has no empty twin of it
 */
const EMPTY_BOX_SX = {
  boxSizing: 'border-box',
  width: 16,
  height: 16,
  border: `2px solid ${UNTICKED_COLOR}`,
  borderRadius: '2px'
} as const

const BUTTON_SX = {
  width: 48,
  height: 48,
  borderRadius: '50%',
  flexShrink: 0
} as const

export interface SelectableAvatarProps {
  /** The avatar: `COMPACT_AVATAR_SIZE` in a row, 32 px when `small` */
  avatar: ReactNode
  checked: boolean
  /** Rows are selected: unchecked, it shows an empty box, not the avatar */
  isSelecting?: boolean
  onClick: (event: MouseEvent<HTMLElement>) => void
  /** Accessible name, e.g. "Select <subject>" */
  label: string
  /** `small`: 32 px, the recipients of the forwarding */
  size?: 'medium' | 'small'
  /** Once checked: `square`, the checked Checkbox; `round`, a 20 px check */
  checkedLook?: 'square' | 'round'
  ref?: Ref<HTMLButtonElement>
  'data-testid'?: string
}

const SMALL_SX = { ...BUTTON_SX, width: 32, height: 32 } as const

/** The avatar of a compact row, a checkbox selecting the row */
export function SelectableAvatar({
  avatar,
  checked,
  isSelecting = false,
  onClick,
  label,
  size = 'medium',
  checkedLook = 'square',
  ref,
  'data-testid': testId
}: SelectableAvatarProps): ReactElement {
  const isSmall = size === 'small'
  return (
    <ButtonBase
      ref={ref}
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      sx={isSmall ? SMALL_SX : BUTTON_SX}
      data-testid={testId}
    >
      {checked ? (
        // A glyph, not a Checkbox: a real one here would nest two controls,
        // this button already is the checkbox
        <Icon
          icon={checkedLook === 'round' ? CheckCircle : CheckSquare}
          size={checkedLook === 'round' ? 20 : undefined}
          color="var(--twake-palette-primary-main)"
          aria-hidden="true"
        />
      ) : isSelecting ? (
        <Box
          component="span"
          className="u-flex"
          data-testid={testId ? `${testId}-empty` : undefined}
          aria-hidden="true"
        >
          {checkedLook === 'round' ? (
            // The ring of twake-mui's unchecked `Radio`, as large as the check
            <Icon icon={RadioUnchecked} size={20} color={UNTICKED_COLOR} />
          ) : (
            <Box component="span" sx={EMPTY_BOX_SX} />
          )}
        </Box>
      ) : (
        avatar
      )}
    </ButtonBase>
  )
}
