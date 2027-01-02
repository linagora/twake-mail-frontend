// Upstream to twake-ui: yes, as a menu variant of `Select`. tmail-flutter's
// dropdowns: a 40 px field showing the value picked, its menu under it with
// 44 px entries and a primary check after the picked one.
import { Box, MenuItem, TextField } from '@linagora/twake-mui'
import { useState, type ReactElement, type ReactNode, type Ref } from 'react'

/** The menu under its field */
const MENU_GAP = 4

/** What the menu leaves below it, the margin of twake-mui's popovers */
const MENU_MARGIN = 16

/** Three entries at least: with less room, the menu goes over its field */
const MENU_MIN_HEIGHT = 3 * 44 + 16

/**
 * tmail-flutter's 44 px entries, where twake-mui's are 40: doubled class,
 * to win over the theme's rule in a media query
 */
const ITEM_SX = { '&&': { minHeight: 44 } } as const

/** A primary check after the one picked */
const CHECK_SX = {
  ml: 'auto',
  flexShrink: 0,
  display: 'flex',
  color: 'primary.main'
} as const

function CheckedIcon(): ReactElement {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="12" fill="currentColor" />
      <path
        d="M6.5 12.5L10 16L17.5 8.5"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export interface MenuSelectOption {
  value: string
  /** In the menu */
  label: string
  /** Shown in the field once picked, the label when absent */
  shortLabel?: string
  /** Language of the label, for screen readers */
  lang?: string
}

export interface MenuSelectProps {
  /** Id of the element naming the field */
  labelId: string
  value: string
  options: readonly MenuSelectOption[]
  /** Each pick, the option already picked included */
  onChange: (value: string) => void
  /** Shown in the field instead of the option picked, e.g. a range of dates */
  valueLabel?: string
  /** A number gives the menu the same width; the field's at least otherwise */
  width?: number | string
  /** Gets the select's handle, to give it the focus back */
  inputRef?: Ref<{ focus: () => void }>
  /** On the button opening the menu */
  inputTestId?: string
}

/**
 * A list of choices as tmail-flutter's dropdowns: the field shows the value
 * picked, its menu lists every value with a check after the picked one (a
 * combobox and its listbox)
 */
export function MenuSelect({
  labelId,
  value,
  options,
  onChange,
  valueLabel,
  width = '100%',
  inputRef,
  inputTestId
}: MenuSelectProps): ReactElement {
  // A menu taller than the room below its field would be pushed over it
  const [roomBelow, setRoomBelow] = useState<number | null>(null)
  return (
    <TextField
      select
      value={value}
      onChange={event => {
        onChange(event.target.value)
      }}
      inputRef={inputRef}
      sx={{
        width,
        maxWidth: '100%',
        '& .MuiOutlinedInput-root': { height: 40 },
        // The theme's medium field is 56 px: its padding would overflow
        '& .MuiOutlinedInput-input': { py: 0 }
      }}
      slotProps={{
        select: {
          labelId,
          onOpen: event => {
            // The menu hangs from the outline, the parent of the display
            const display = event.currentTarget as Element
            const field = display.parentElement ?? display
            setRoomBelow(
              window.innerHeight - field.getBoundingClientRect().bottom
            )
          },
          renderValue: (selected): ReactNode => {
            if (valueLabel !== undefined) return valueLabel
            const option = options.find(item => item.value === selected)
            return option?.shortLabel ?? option?.label ?? ''
          },
          SelectDisplayProps: { 'data-testid': inputTestId } as Record<
            string,
            string | undefined
          >,
          MenuProps: {
            slotProps: {
              paper: {
                sx: {
                  mt: `${MENU_GAP}px`,
                  ...(roomBelow === null
                    ? {}
                    : {
                        boxSizing: 'border-box',
                        maxHeight: Math.max(
                          roomBelow - MENU_GAP - MENU_MARGIN,
                          MENU_MIN_HEIGHT
                        )
                      }),
                  ...(typeof width === 'number' ? { width } : {})
                }
              }
            }
          }
        }
      }}
    >
      {options.map(option => (
        <MenuItem
          key={option.value}
          value={option.value}
          lang={option.lang}
          sx={ITEM_SX}
          // The select reports a change only: a pick of the same option again
          onClick={
            option.value === value
              ? () => {
                  onChange(option.value)
                }
              : undefined
          }
        >
          {option.label}
          {option.value === value ? (
            <Box component="span" sx={CHECK_SX}>
              <CheckedIcon />
            </Box>
          ) : null}
        </MenuItem>
      ))}
    </TextField>
  )
}
