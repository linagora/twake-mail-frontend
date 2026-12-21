// Upstream to twake-ui: yes, as a menu variant of `Select`. tmail-flutter's
// dropdowns: a 40 px field showing the value picked, its menu under it with
// 44 px entries and a primary check after the picked one.
import { Box, MenuItem, TextField } from '@linagora/twake-mui'
import { type ReactElement, type ReactNode, type Ref } from 'react'

/** The menu under its field */
const MENU_PAPER_SX = { mt: '4px' } as const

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
  return (
    <TextField
      select
      value={value}
      inputRef={inputRef}
      sx={{
        width,
        maxWidth: '100%',
        '& .MuiOutlinedInput-root': { height: 40 }
      }}
      slotProps={{
        select: {
          labelId,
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
                  ...MENU_PAPER_SX,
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
          // Called on each pick: the select calls `onChange` on a change only
          onClick={() => {
            onChange(option.value)
          }}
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
