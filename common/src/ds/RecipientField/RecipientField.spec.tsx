import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState, type KeyboardEvent, type ReactElement } from 'react'

import { renderDs } from '@/ds/testing/renderDs'
import { declaredStyle } from '@common/testing/declaredStyle'

import {
  RecipientField,
  type RecipientFieldCard,
  type RecipientFieldChip,
  type RecipientFieldSuggestion
} from './RecipientField'
import { RecipientSummary } from './RecipientSummary'

const LABELS = {
  field: 'To',
  suggestions: 'Suggestions',
  invalid: 'invalid address',
  chipHelp: 'Delete removes, Enter edits',
  removed: (label: string) => `${label} removed`,
  added: (labels: readonly string[]) =>
    labels.length === 1
      ? `${labels[0] ?? ''} added`
      : `${labels.length} recipients added`,
  count: (count: number) => `${count} recipients`,
  more: (count: number) => `+${count}`,
  showAll: (count: number) => `+${count}, show the ${count} others`
}

const CONTACTS: RecipientFieldSuggestion[] = [
  { id: 'alice@example.com', label: 'Alice', secondary: 'alice@example.com' },
  { id: 'albert@example.com', label: 'Albert', secondary: 'albert@example.com' }
]

function toChip(text: string): RecipientFieldChip {
  return { id: text, label: text, isInvalid: !text.includes('@') }
}

/** The field with the state a caller keeps: chips split on commas */
function Harness({
  initial = [],
  onEscape = jest.fn(),
  card,
  canAdd
}: {
  initial?: string[]
  onEscape?: () => void
  card?: RecipientFieldCard
  canAdd?: boolean
}): ReactElement {
  const [chips, setChips] = useState(initial.map(toChip))
  const [input, setInput] = useState('')
  const edited = useRef<{ chip: RecipientFieldChip; index: number } | null>(
    null
  )
  const suggestions =
    input.length >= 2
      ? CONTACTS.filter(contact =>
          contact.label.toLowerCase().startsWith(input)
        )
      : []
  const add = (texts: string[]): void => {
    setChips(current => [
      ...current,
      ...texts.filter(text => text !== '').map(toChip)
    ])
    setInput('')
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') onEscape()
  }
  return (
    <div role="presentation" onKeyDown={handleKeyDown}>
      <RecipientField
        labels={LABELS}
        chips={chips}
        inputValue={input}
        onInputChange={setInput}
        onCommit={text => {
          add(text.split(/[,;\s]+/).map(part => part.trim()))
        }}
        onRemove={id => {
          setChips(current => current.filter(chip => chip.id !== id))
        }}
        onEdit={id => {
          const index = chips.findIndex(chip => chip.id === id)
          const chip = chips[index]
          if (chip) edited.current = { chip, index }
          setChips(current => current.filter(other => other.id !== id))
          setInput(id)
        }}
        onCancelEdit={() => {
          const previous = edited.current
          edited.current = null
          setInput('')
          if (previous === null) return
          setChips(current => [
            ...current.slice(0, previous.index),
            previous.chip,
            ...current.slice(previous.index)
          ])
        }}
        suggestions={suggestions}
        onSelectSuggestion={id => {
          add([id])
        }}
        isList={text => /[,;\s]/.test(text.trim())}
        card={card}
        canAdd={canAdd}
        testIds={{ input: 'to-input', chip: 'chip' }}
      />
      <button type="button">Next field</button>
    </div>
  )
}

function chipNames(): string[] {
  return screen
    .queryAllByTestId('chip')
    .map(chip => chip.getAttribute('aria-label') ?? '')
}

describe('RecipientField', () => {
  it('only lets its chips be removed when nothing can be added', async () => {
    const card: RecipientFieldCard = {
      labels: { edit: 'Edit email', createRule: 'Create a rule' },
      onCopied: jest.fn(),
      onCreateRule: null
    }
    renderDs(
      <Harness
        initial={['a@example.com', 'b@example.com']}
        card={card}
        canAdd={false}
      />
    )

    expect(screen.queryByRole('combobox')).toBe(null)
    // The first chip is reached with Tab, the arrows move between them
    await userEvent.tab()
    expect(screen.getAllByTestId('chip')[0]).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getAllByTestId('chip')[1]).toHaveFocus()
    // F2 edits nothing, the card has no "Edit"
    await userEvent.keyboard('{F2}')
    expect(chipNames()).toEqual(['a@example.com', 'b@example.com'])
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit email' })).toBe(null)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })

    // The last one removed, the focus goes to the one before
    act(() => {
      screen.getAllByTestId('chip')[1]?.focus()
    })
    await userEvent.keyboard('{Delete}')
    await waitFor(() => {
      expect(chipNames()).toEqual(['a@example.com'])
    })
    expect(screen.getByTestId('chip')).toHaveFocus()
    await userEvent.keyboard('{Delete}')
    await waitFor(() => {
      expect(chipNames()).toEqual([])
    })
    expect(screen.getByRole('group', { name: 'To' })).toHaveFocus()
  })

  it('opens the card of a tag on a click or Enter, as tmail-flutter, and edits it from there', async () => {
    const card: RecipientFieldCard = {
      labels: {
        edit: 'Edit email',
        createRule: 'Create a rule'
      },
      onCopied: jest.fn(),
      onCreateRule: jest.fn()
    }
    const user = userEvent.setup()
    renderDs(<Harness initial={['a@example.com']} card={card} />)
    const chip = screen.getByTestId('chip')

    await userEvent.click(chip)
    await userEvent.click(screen.getByRole('button', { name: 'Create a rule' }))
    expect(card.onCreateRule).toHaveBeenCalledWith('a@example.com')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })

    await userEvent.click(chip)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })

    await userEvent.click(chip)
    const dialog = screen.getByRole('dialog', { name: 'a@example.com' })
    expect(chip).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Copy email' }))
    await waitFor(() => {
      expect(card.onCopied).toHaveBeenCalledTimes(1)
    })
    expect(await navigator.clipboard.readText()).toBe('a@example.com')
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument()
    })
    expect(chip).toHaveFocus()

    await userEvent.keyboard('{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Edit email' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
    const input = screen.getByRole('combobox', { name: 'To' })
    await waitFor(() => {
      expect(input).toHaveFocus()
    })
    expect(input).toHaveValue('a@example.com')
    expect(chipNames()).toEqual([])
  })

  it('is a combobox named by its visible label, in a group of the same name', () => {
    renderDs(<Harness />)

    expect(screen.getByRole('combobox', { name: 'To' })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
    expect(screen.getByRole('group', { name: 'To' })).toBeInTheDocument()
  })

  it('turns typed text into chips on Enter, a comma and leaving the field', async () => {
    renderDs(<Harness />)
    const input = screen.getByRole('combobox', { name: 'To' })

    await userEvent.type(input, 'bob@example.com{Enter}carol@example.com,')
    expect(chipNames()).toEqual(['bob@example.com', 'carol@example.com'])
    expect(input).toHaveValue('')

    await userEvent.type(input, 'dave@example.com')
    await userEvent.tab()
    expect(chipNames()).toEqual([
      'bob@example.com',
      'carol@example.com',
      'dave@example.com'
    ])
  })

  it('commits a pasted list at once', async () => {
    renderDs(<Harness />)
    const input = screen.getByRole('combobox', { name: 'To' })
    await userEvent.click(input)

    await userEvent.paste('erin@example.com, frank@example.com')
    expect(chipNames()).toEqual(['erin@example.com', 'frank@example.com'])
  })

  it('says an invalid chip is invalid in its name', () => {
    renderDs(<Harness initial={['not-an-address']} />)

    expect(chipNames()).toEqual(['not-an-address, invalid address'])
    expect(screen.getByTestId('chip')).toHaveAccessibleDescription(
      'Delete removes, Enter edits'
    )
  })

  it('reaches the chips from the input with the keyboard, removes and edits them', async () => {
    renderDs(<Harness initial={['a@example.com', 'b@example.com']} />)
    const input = screen.getByRole('combobox', { name: 'To' })
    await userEvent.click(input)

    await userEvent.keyboard('{Backspace}')
    const [first, second] = screen.getAllByTestId('chip')
    expect(second).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(first).toHaveFocus()

    await userEvent.keyboard('{Delete}')
    expect(chipNames()).toEqual(['b@example.com'])
    expect(screen.getByRole('status')).toHaveTextContent(
      'a@example.com removed'
    )
    expect(screen.getByTestId('chip')).toHaveFocus()

    await userEvent.keyboard('{Enter}')
    expect(chipNames()).toEqual([])
    expect(input).toHaveValue('b@example.com')
    expect(input).toHaveFocus()
  })

  it('highlights the first suggestion, as tmail-flutter, and picks one with the arrows and Enter', async () => {
    renderDs(<Harness />)
    const input = screen.getByRole('combobox', { name: 'To' })

    await userEvent.type(input, 'al')
    expect(input).toHaveAttribute('aria-expanded', 'true')
    const listbox = screen.getByRole('listbox', { name: 'Suggestions' })
    expect(input).toHaveAttribute('aria-controls', listbox.id)
    expect(input).toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: /Alice/ }).id
    )
    // What is typed is in bold; the initials of the avatar are not read
    const alice = screen.getByRole('option', { name: /Alice/ })
    expect(alice.querySelector('b')).toHaveTextContent('Al')
    expect(alice).toHaveAccessibleName('Alice, alice@example.com')
    expect(alice.querySelector('.MuiAvatar-root')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    await userEvent.keyboard('{ArrowDown}')
    expect(input).toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: /Albert/ }).id
    )

    await userEvent.keyboard('{Enter}')
    expect(chipNames()).toEqual(['albert@example.com'])
    expect(screen.queryByRole('listbox')).toBe(null)
  })

  it('draws the suggestions on the surface of the scheme, which the hover veil darkens in dark mode (#659)', async () => {
    renderDs(<Harness />)

    await userEvent.type(screen.getByRole('combobox', { name: 'To' }), 'al')

    // A white popup showed through the translucent hover of the dark scheme
    const popup = screen.getByRole('listbox', {
      name: 'Suggestions'
    }).parentElement
    if (popup === null) throw new Error('The listbox has no popup')
    expect(declaredStyle(popup, 'background-color')).toBe(
      'var(--twake-palette-background-paper)'
    )
  })

  it('closes the suggestions with Escape before letting Escape go', async () => {
    const onEscape = jest.fn()
    renderDs(<Harness onEscape={onEscape} />)
    const input = screen.getByRole('combobox', { name: 'To' })

    await userEvent.type(input, 'al')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBe(null)
    expect(onEscape).not.toHaveBeenCalled()

    act(() => {
      fireEvent.keyDown(input, { key: 'Escape' })
    })
    expect(onEscape).toHaveBeenCalledTimes(1)
  })

  it('gives the chip back on Escape while it is edited, and stops there', async () => {
    const onEscape = jest.fn()
    renderDs(
      <Harness
        initial={['a@example.com', 'b@example.com', 'c@example.com']}
        onEscape={onEscape}
      />
    )
    const input = screen.getByRole('combobox', { name: 'To' })
    await userEvent.click(input)
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{Enter}')
    expect(input).toHaveValue('b@example.com')
    await userEvent.type(input, 'xyz')

    await userEvent.keyboard('{Escape}')
    expect(onEscape).not.toHaveBeenCalled()
    expect(chipNames()).toEqual([
      'a@example.com',
      'b@example.com',
      'c@example.com'
    ])
    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
    // Restoring a chip is not adding one
    expect(screen.getByRole('status')).not.toHaveTextContent('added')

    // The second Escape is the window's
    await userEvent.keyboard('{Escape}')
    expect(onEscape).toHaveBeenCalledTimes(1)
  })

  it('gives the chip back on Escape even when its text was emptied', async () => {
    const onEscape = jest.fn()
    renderDs(<Harness initial={['a@example.com']} onEscape={onEscape} />)
    const input = screen.getByRole('combobox', { name: 'To' })
    await userEvent.click(input)
    await userEvent.keyboard('{ArrowLeft}{Enter}')
    await userEvent.clear(input)

    await userEvent.keyboard('{Escape}')
    expect(chipNames()).toEqual(['a@example.com'])
    expect(onEscape).not.toHaveBeenCalled()
  })

  it('closes the suggestions and gives the chip back with the same Escape', async () => {
    const onEscape = jest.fn()
    renderDs(<Harness initial={['al']} onEscape={onEscape} />)
    const input = screen.getByRole('combobox', { name: 'To' })
    await userEvent.click(input)
    await userEvent.keyboard('{ArrowLeft}{Enter}')
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBe(null)
    expect(chipNames()).toEqual(['al, invalid address'])
    expect(onEscape).not.toHaveBeenCalled()
  })

  it('lets Escape go once the edited text was committed', async () => {
    const onEscape = jest.fn()
    renderDs(<Harness initial={['a@example.com']} onEscape={onEscape} />)
    const input = screen.getByRole('combobox', { name: 'To' })
    await userEvent.click(input)
    await userEvent.keyboard('{ArrowLeft}{Enter}{Enter}')
    expect(chipNames()).toEqual(['a@example.com'])

    await userEvent.keyboard('{Escape}')
    expect(onEscape).toHaveBeenCalledTimes(1)
  })

  it('announces the chips it gets, as it announces the ones it loses', async () => {
    renderDs(<Harness initial={['a@example.com']} />)
    const input = screen.getByRole('combobox', { name: 'To' })
    const status = screen.getByRole('status')
    // What was there at the start is not news
    expect(status).toHaveTextContent('')

    await userEvent.type(input, 'bob@example.com{Enter}')
    expect(status).toHaveTextContent('bob@example.com added')

    await userEvent.click(input)
    await userEvent.paste('erin@example.com, frank@example.com')
    expect(status).toHaveTextContent('2 recipients added')

    await userEvent.keyboard('{Backspace}{Delete}')
    expect(status).toHaveTextContent('frank@example.com removed')
  })

  it('caps the height of its chips and scrolls inside', () => {
    const many = Array.from({ length: 200 }, (_, index) => `u${index}@x.org`)
    renderDs(<Harness initial={many} />)

    const content = screen.getAllByTestId('chip')[0]?.parentElement
    if (!content) throw new Error('No chips')
    const style = getComputedStyle(content)
    expect(style.maxHeight).toBe('104px')
    expect(style.overflowY).toBe('auto')
  })

  /**
   * jsdom lays nothing out: chips 200 px wide, two per row of 36 px, in a
   * field 420 px wide
   */
  function layOutTwoChipsPerRow(): void {
    jest
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        const index =
          this.getAttribute('data-testid') === 'chip'
            ? Array.from(this.parentElement?.children ?? []).indexOf(this)
            : 0
        const top = Math.floor(index / 2) * 36
        const left = (index % 2) * 204
        return DOMRect.fromRect({ x: left, y: top, width: 200, height: 32 })
      })
    jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(420)
  }

  it('shows the chips of its first three rows and "+N", which shows them all', async () => {
    layOutTwoChipsPerRow()
    try {
      const many = Array.from({ length: 200 }, (_, index) => `u${index}@x.org`)
      renderDs(<Harness initial={many} />)

      // Three rows, the last keeping room for "+N" and the input
      expect(chipNames()).toHaveLength(5)
      // Named after what it shows first (WCAG 2.5.3)
      const more = screen.getByRole('button', {
        name: '+195, show the 195 others'
      })
      expect(more).toHaveTextContent('+195')
      expect(
        screen.getByRole('combobox', { name: 'To' })
      ).toHaveAccessibleDescription('200 recipients')

      await userEvent.click(more)
      expect(chipNames()).toHaveLength(200)
      // The keyboard goes on from the first chip it showed
      expect(screen.getAllByTestId('chip')[5]).toHaveFocus()
    } finally {
      jest.restoreAllMocks()
    }
  })

  it('never folds the chips added or pasted once shown', async () => {
    layOutTwoChipsPerRow()
    try {
      renderDs(<Harness initial={['first@x.org']} />)
      const pasted = Array.from(
        { length: 200 },
        (_, index) => `p${index}@x.org`
      ).join(', ')

      await userEvent.click(screen.getByRole('combobox', { name: 'To' }))
      await userEvent.paste(pasted)

      expect(chipNames()).toHaveLength(201)
      expect(screen.queryByRole('button', { name: /^\+\d/ })).toBe(null)
    } finally {
      jest.restoreAllMocks()
    }
  })

  it('reads the number of its chips once they scroll', () => {
    jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1000)
    jest.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(104)
    try {
      const many = Array.from({ length: 200 }, (_, index) => `u${index}@x.org`)
      renderDs(<Harness initial={many} />)

      expect(
        screen.getByRole('combobox', { name: 'To' })
      ).toHaveAccessibleDescription('200 recipients')
    } finally {
      jest.restoreAllMocks()
    }
  })

  it('says nothing of the chips while they all show', () => {
    renderDs(<Harness initial={['a@x.org', 'b@x.org']} />)

    expect(screen.queryByText('2 recipients')).toBe(null)
    expect(screen.getByRole('combobox', { name: 'To' })).not.toHaveAttribute(
      'aria-describedby'
    )
  })

  it('takes the focus once shown when asked to', () => {
    renderDs(
      <RecipientField
        labels={LABELS}
        chips={[]}
        inputValue=""
        onInputChange={jest.fn()}
        onCommit={jest.fn()}
        onRemove={jest.fn()}
        onEdit={jest.fn()}
        onCancelEdit={jest.fn()}
        suggestions={[]}
        onSelectSuggestion={jest.fn()}
        autoFocus
      />
    )

    expect(screen.getByRole('combobox', { name: 'To' })).toHaveFocus()
  })
})

describe('RecipientField avatar', () => {
  it('draws the letter of a chip with CSS: the name and the text stay the address', () => {
    renderDs(
      <RecipientField
        labels={LABELS}
        chips={[
          {
            id: 'alice@example.com',
            label: 'alice@example.com',
            isInvalid: false,
            avatar: 'alice@example.com'
          }
        ]}
        inputValue=""
        onInputChange={jest.fn()}
        onCommit={jest.fn()}
        onRemove={jest.fn()}
        onEdit={jest.fn()}
        onCancelEdit={jest.fn()}
        suggestions={[]}
        onSelectSuggestion={jest.fn()}
      />
    )

    const chip = screen.getByText('alice@example.com').closest('.MuiChip-root')
    expect(chip).toHaveTextContent(/^alice@example\.com$/)
    expect(chip?.querySelector('[data-letter="A"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
  })

  it('keeps the colour of a chip once the field folds into its summary', () => {
    const carol: RecipientFieldChip = {
      id: 'carol@example.com',
      label: 'Carol Petit',
      isInvalid: false,
      avatar: 'Carol Petit',
      avatarKey: 'carol@example.com'
    }
    renderDs(
      <>
        <RecipientField
          labels={LABELS}
          chips={[carol]}
          inputValue=""
          onInputChange={jest.fn()}
          onCommit={jest.fn()}
          onRemove={jest.fn()}
          onEdit={jest.fn()}
          onCancelEdit={jest.fn()}
          suggestions={[]}
          onSelectSuggestion={jest.fn()}
        />
        <RecipientSummary
          chips={[carol]}
          label="Show all the recipients:"
          moreLabel={count => `+${String(count)}`}
          onExpand={jest.fn()}
        />
      </>
    )

    const [inField, inSummary] = document.querySelectorAll('[data-letter="C"]')
    expect(inField).toBeDefined()
    expect(inSummary?.className).toBe(inField?.className)
  })
})
