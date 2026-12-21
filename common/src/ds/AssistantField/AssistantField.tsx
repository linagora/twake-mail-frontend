// Upstream to twake-ui: yes. twake-mui's `SearchBar` searches; there is no
// field to talk to an assistant: one line the Enter key sends, a progress
// while the assistant works. It draws no assistant icon: the card that holds
// it already has one, and two icons back to back read as a mistake.
import { CircularProgress, InputBase } from '@linagora/twake-mui'
import {
  useState,
  type KeyboardEvent,
  type ReactElement,
  type Ref
} from 'react'

// The pill is the root of the input: the theme draws the focus ring of a
// field on that root, and a click anywhere on the pill focuses the input
const FIELD_SX = {
  gap: 1,
  height: 40,
  px: 2,
  borderRadius: '20px',
  border: 1,
  borderColor: 'divider',
  bgcolor: 'background.paper'
} as const

/** The text of the field: the caller's when it gives one, else its own */
function useFieldText(
  value: string | undefined,
  onValueChange: ((value: string) => void) | undefined
): [string, (next: string) => void] {
  const [ownText, setOwnText] = useState('')
  return [
    value ?? ownText,
    next => {
      onValueChange?.(next)
      if (value === undefined) setOwnText(next)
    }
  ]
}

export interface AssistantFieldProps {
  /** Accessible name of the field ("Reply to the assistant") */
  label: string
  placeholder: string
  /** Accessible name of the progress shown while the assistant works */
  busyLabel: string
  /** The assistant is working: a progress shows, nothing more is sent */
  isBusy: boolean
  /** What the user wrote, trimmed, once Enter is pressed on some text */
  onSubmit: (message: string) => void
  /** The text, when the caller keeps it (with `onValueChange`); else kept here */
  value?: string
  onValueChange?: (value: string) => void
  /** Reaches the input, to give it the focus back */
  inputRef?: Ref<HTMLInputElement>
  testIds?: { input?: string }
}

/**
 * The field of an assistant: Enter sends what is written and empties the
 * field (nothing goes while the assistant is busy, the text stays). It does
 * not take the focus when it shows: the user is reading the results.
 *
 * Used by: SearchAssistantCard
 */
export function AssistantField({
  label,
  placeholder,
  busyLabel,
  isBusy,
  onSubmit,
  value,
  onValueChange,
  inputRef,
  testIds
}: AssistantFieldProps): ReactElement {
  const [text, setText] = useFieldText(value, onValueChange)

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const message = text.trim()
    if (message === '' || isBusy) return
    onSubmit(message)
    setText('')
  }

  return (
    <InputBase
      inputRef={inputRef}
      value={text}
      placeholder={placeholder}
      onChange={event => {
        setText(event.target.value)
      }}
      onKeyDown={handleKeyDown}
      fullWidth
      sx={FIELD_SX}
      endAdornment={
        isBusy ? <CircularProgress size={20} aria-label={busyLabel} /> : null
      }
      inputProps={{
        'aria-label': label,
        'aria-busy': isBusy,
        'data-testid': testIds?.input
      }}
    />
  )
}
