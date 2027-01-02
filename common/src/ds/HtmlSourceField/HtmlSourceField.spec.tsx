import { fireEvent, screen } from '@testing-library/react'

import { renderDs } from '@/ds/testing/renderDs'

import { HtmlSourceField } from './HtmlSourceField'

describe('HtmlSourceField', () => {
  it('is a named multiline field that reports the code typed', () => {
    const onChange = jest.fn()
    renderDs(
      <HtmlSourceField
        label="HTML code"
        value="<div>Hi</div>"
        onChange={onChange}
      />
    )

    const field = screen.getByRole('textbox', { name: 'HTML code' })
    expect(field.tagName).toBe('TEXTAREA')
    expect(field).toHaveValue('<div>Hi</div>')
    expect(field).toHaveAttribute('spellcheck', 'false')
    fireEvent.change(field, { target: { value: '<p>Bye</p>' } })

    expect(onChange).toHaveBeenCalledWith('<p>Bye</p>')
  })
})
