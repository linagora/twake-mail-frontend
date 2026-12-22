// Upstream to twake-ui: yes. A filter field driving a list that is always
// shown (a picker in a dialog: folder, address book, calendar), with the
// ARIA 1.2 combobox pattern; MUI `Autocomplete` only knows a popup list.
import { Icon, type IconProps } from '@linagora/twake-icons'
import {
  Box,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  SearchBar,
  TextField,
  Typography
} from '@linagora/twake-mui'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactElement
} from 'react'

export interface FilterableListboxOption {
  id: string
  label: string
  /** Shown under the label while filtering, e.g. the path of a folder */
  secondary?: string | null
  /** Indentation, from 1, while not filtering */
  level?: number
  icon?: IconProps['icon']
  /** Shown, not selectable (e.g. the folder the email is already in) */
  disabled?: boolean
}

export interface FilterableListboxProps {
  options: readonly FilterableListboxOption[]
  onSelect: (option: FilterableListboxOption) => void
  /** Label and placeholder of the filter field */
  filterLabel: string
  /** Accessible name of the list */
  listLabel: string
  /** Shown when no option matches */
  emptyLabel: string
  /**
   * Says how many options match ("3 results"), in a live region, each time
   * the filter changes (RGAA 7.1: a change of content is announced); left
   * out, nothing is announced
   */
  resultsLabel?: (count: number) => string
  /**
   * The look of the filter field: an outlined field with a floating label
   * (default), or twake-mui's search pill (`SearchBar`, the filter label as
   * its placeholder and accessible name)
   */
  fieldVariant?: 'outlined' | 'search'
  /**
   * Who filters: the list itself (default), or its parent (`remote`), which
   * gets the text from `onFilterChange` and gives the matching options (a
   * search on a server)
   */
  filtering?: 'local' | 'remote'
  /** The text of the filter field, each time it changes */
  onFilterChange?: (filter: string) => void
  /**
   * The options do not match the filter yet (a remote search running): the
   * list says it is busy and the number of results waits
   */
  isBusy?: boolean
  testIds?: {
    input?: string
    listbox?: string
    option?: string
    results?: string
  }
}

const LEVEL_SX = (level: number): object => ({ pl: 2 + (level - 1) * 2 })
const LIST_SX = { maxHeight: '50vh', overflowY: 'auto' } as const

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase()
}

/**
 * Whether an option matches a filter as the list filters it: every word of
 * the filter in its label or secondary text, accents and case aside
 */
export function matchesFilter(
  option: FilterableListboxOption,
  filter: string
): boolean {
  const words = normalize(filter).split(/\s+/).filter(Boolean)
  const text = normalize(`${option.label} ${option.secondary ?? ''}`)
  return words.every(word => text.includes(word))
}

/**
 * A filter field and the list of options it filters, always shown: the
 * focus stays in the field (`role="combobox"`), ArrowDown / ArrowUp move
 * the active option (`aria-activedescendant`), Enter or a click selects it.
 * Disabled options stay listed, announced as such, and are skipped.
 */
export function FilterableListbox({
  options,
  onSelect,
  filterLabel,
  listLabel,
  emptyLabel,
  resultsLabel,
  fieldVariant = 'outlined',
  filtering = 'local',
  onFilterChange,
  isBusy = false,
  testIds = {}
}: FilterableListboxProps): ReactElement {
  const id = useId()
  const listboxId = `${id}-listbox`
  const [filter, setFilter] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const isFiltering = filter.trim() !== ''
  const shown = useMemo(
    () =>
      !isFiltering || filtering === 'remote'
        ? options
        : options.filter(option => matchesFilter(option, filter)),
    [options, filter, filtering, isFiltering]
  )
  const enabled = shown.filter(option => option.disabled !== true)
  const active =
    enabled.find(option => option.id === activeId) ?? enabled[0] ?? null
  const optionId = (option: FilterableListboxOption): string =>
    `${id}-option-${option.id}`

  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (active === null) return
    // The document the list is rendered in, maybe not this window's
    ;(listRef.current?.ownerDocument ?? document)
      .getElementById(optionId(active))
      ?.scrollIntoView({ block: 'nearest' })
    // optionId only depends on the stable id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  const move = (delta: number): void => {
    if (enabled.length === 0) return
    const index = active === null ? -1 : enabled.indexOf(active)
    const next = (index + delta + enabled.length) % enabled.length
    setActiveId(enabled[next]?.id ?? null)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      move(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'Enter' && active !== null) {
      event.preventDefault()
      onSelect(active)
    }
  }

  const handleFilterChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setFilter(event.target.value)
    setActiveId(null)
    onFilterChange?.(event.target.value)
  }
  const comboboxProps = {
    role: 'combobox',
    'aria-expanded': true,
    'aria-controls': listboxId,
    'aria-autocomplete': 'list',
    'aria-activedescendant': active === null ? undefined : optionId(active),
    autoComplete: 'off',
    onKeyDown: handleKeyDown,
    'data-testid': testIds.input
  } as const

  return (
    <Box>
      {fieldVariant === 'search' ? (
        <SearchBar
          elevation={0}
          disabledClear
          placeholder={filterLabel}
          value={filter}
          onChange={handleFilterChange}
          componentsProps={{
            inputBase: {
              autoFocus: true,
              inputProps: { ...comboboxProps, 'aria-label': filterLabel }
            }
          }}
        />
      ) : (
        <TextField
          autoFocus
          fullWidth
          size="small"
          label={filterLabel}
          value={filter}
          onChange={handleFilterChange}
          slotProps={{ htmlInput: comboboxProps }}
        />
      )}
      <List
        ref={listRef}
        id={listboxId}
        role="listbox"
        aria-label={listLabel}
        aria-busy={isBusy || undefined}
        dense
        sx={LIST_SX}
        data-testid={testIds.listbox}
      >
        {shown.map(option => {
          const isActive = option === active
          const isDisabled = option.disabled === true
          return (
            <ListItemButton
              key={option.id}
              id={optionId(option)}
              component="li"
              role="option"
              aria-selected={isActive}
              aria-disabled={isDisabled || undefined}
              // The focus stays in the field: the list is not in the tab
              // order, a click selects without moving the focus
              tabIndex={-1}
              selected={isActive}
              disabled={isDisabled}
              onMouseDown={event => {
                event.preventDefault()
              }}
              onClick={() => {
                if (!isDisabled) onSelect(option)
              }}
              sx={isFiltering ? undefined : LEVEL_SX(option.level ?? 1)}
              data-testid={testIds.option}
              data-option-id={option.id}
            >
              {option.icon ? (
                <ListItemIcon>
                  <Icon icon={option.icon} />
                </ListItemIcon>
              ) : null}
              <ListItemText
                primary={option.label}
                secondary={isFiltering ? option.secondary : null}
              />
            </ListItemButton>
          )
        })}
      </List>
      {shown.length === 0 && !isBusy ? (
        // With a results label, the live region below says it already
        <Typography
          role={resultsLabel === undefined ? 'status' : undefined}
          variant="body2"
          className="u-p-1"
        >
          {emptyLabel}
        </Typography>
      ) : null}
      {/* Always in the page: a region that appears with its text is not announced */}
      {resultsLabel === undefined ? null : (
        <span
          role="status"
          className="u-visuallyhidden"
          data-testid={testIds.results}
        >
          {isFiltering && !isBusy ? resultsLabel(shown.length) : ''}
        </span>
      )}
    </Box>
  )
}
