// Upstream to twake-ui: yes, with the rich text editor it switches with
// (twake-mui has neither): a text field of code filling its window.
import { Box, InputBase } from '@linagora/twake-mui'
import type { ReactElement, Ref } from 'react'

import { FOCUS_RING_INSET } from '@/ds/FocusIndicator/focusIndicator'

export interface HtmlSourceFieldProps {
  /** Accessible name */
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  inputRef?: Ref<HTMLTextAreaElement>
  'data-testid'?: string
}

/**
 * The HTML of a document in a monospace text field that fills the height of
 * its container (a flex column) and scrolls inside, with the padding of the
 * editor of a window
 */
export function HtmlSourceField({
  label,
  value,
  onChange,
  onBlur,
  inputRef,
  'data-testid': testId
}: HtmlSourceFieldProps): ReactElement {
  return (
    <Box
      className="u-flex u-flex-column u-flex-auto"
      sx={{ minHeight: 0, overflowY: 'auto' }}
    >
      <InputBase
        multiline
        fullWidth
        value={value}
        onChange={event => {
          onChange(event.target.value)
        }}
        onBlur={onBlur}
        inputRef={inputRef}
        inputProps={{
          'aria-label': label,
          spellCheck: false,
          'data-testid': testId
        }}
        sx={{
          flex: '1 0 auto',
          alignItems: 'flex-start',
          padding: '24px 16px',
          fontFamily: 'monospace',
          fontSize: 13,
          ...FOCUS_RING_INSET
        }}
      />
    </Box>
  )
}
