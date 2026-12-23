import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { AssistantField, type AssistantFieldProps } from './AssistantField'

function renderField(props: Partial<AssistantFieldProps> = {}): {
  onSubmit: jest.Mock
} {
  const onSubmit = jest.fn()
  renderDs(
    <AssistantField
      label="Reply to the assistant"
      placeholder="Reply…"
      busyLabel="The assistant is working…"
      isBusy={false}
      onSubmit={onSubmit}
      {...props}
    />
  )
  return { onSubmit }
}

describe('AssistantField', () => {
  it('is a text field named by its label, with its placeholder', () => {
    renderField()

    expect(
      screen.getByRole('textbox', { name: 'Reply to the assistant' })
    ).toHaveAttribute('placeholder', 'Reply…')
  })

  it('does not take the focus when it shows', () => {
    renderField()

    expect(document.body).toHaveFocus()
  })

  it('has no close button, and no button at all', () => {
    renderField()

    expect(screen.queryByRole('button')).toBe(null)
  })

  it('does not handle Escape: it neither empties nor leaves the field', async () => {
    const { onSubmit } = renderField()
    const input = screen.getByRole('textbox')

    await userEvent.type(input, 'draft{Escape}')

    expect(input).toHaveValue('draft')
    expect(input).toHaveFocus()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('sends the trimmed text on Enter, and empties the field', async () => {
    const { onSubmit } = renderField()

    await userEvent.type(
      screen.getByRole('textbox'),
      '  find the invoices  {Enter}'
    )

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith('find the invoices')
    expect(screen.getByRole('textbox')).toHaveValue('')
  })

  it('sends nothing for an empty text or spaces only', async () => {
    const { onSubmit } = renderField()
    await userEvent.click(screen.getByRole('textbox'))

    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('   {Enter}')

    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('is busy while the assistant works: a named progress, no sending, the text stays', async () => {
    const { onSubmit } = renderField({ isBusy: true })
    const input = screen.getByRole('textbox', {
      name: 'Reply to the assistant'
    })

    expect(input).toHaveAttribute('aria-busy', 'true')
    expect(
      screen.getByRole('progressbar', { name: 'The assistant is working…' })
    ).toBeVisible()
    await userEvent.type(input, 'one more{Enter}')

    expect(onSubmit).not.toHaveBeenCalled()
    expect(input).toHaveValue('one more')
  })

  it('shows no progress and is not busy otherwise', () => {
    renderField()

    expect(screen.queryByRole('progressbar')).toBe(null)
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-busy', 'true')
  })

  it('shows the text the caller keeps, and tells it what is typed', async () => {
    const onValueChange = jest.fn()
    renderField({ value: 'kept', onValueChange })

    expect(screen.getByRole('textbox')).toHaveValue('kept')
    await userEvent.type(screen.getByRole('textbox'), '!')

    expect(onValueChange).toHaveBeenLastCalledWith('kept!')
  })

  it('shows the empty text the caller keeps, not what was typed', async () => {
    const onValueChange = jest.fn()
    renderField({ value: '', onValueChange })

    await userEvent.type(screen.getByRole('textbox'), 'abc')

    expect(screen.getByRole('textbox')).toHaveValue('')
    expect(onValueChange).toHaveBeenCalledWith('a')
  })

  it('reaches the input through inputRef, to give it the focus', () => {
    const inputRef = { current: null as HTMLInputElement | null }
    renderField({ inputRef })

    inputRef.current?.focus()

    expect(screen.getByRole('textbox')).toHaveFocus()
  })

  it('carries the test id it is given', () => {
    renderField({ testIds: { input: 'assistant-input' } })

    expect(screen.getByTestId('assistant-input')).toBe(
      screen.getByRole('textbox')
    )
  })
})
