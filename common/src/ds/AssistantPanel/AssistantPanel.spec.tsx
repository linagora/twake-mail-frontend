import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { AssistantPanel, type AssistantPanelProps } from './AssistantPanel'

function renderPanel(props: Partial<AssistantPanelProps> = {}): {
  onToggle: jest.Mock
} {
  const onToggle = jest.fn()
  renderDs(
    <AssistantPanel
      label="Assistant"
      toggleLabel="Assistant"
      isExpanded
      onToggle={onToggle}
      announcement=""
      {...props}
    >
      {props.children}
    </AssistantPanel>
  )
  return { onToggle }
}

/** The value, or a failure of the spec when there is none */
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('Missing')
  return value
}

/** What jest-dom takes as not visible: an element that is not in the page */
const NOT_IN_PAGE = document.createElement('span')

// The player of the icon is loaded on demand; the panel does not need it
jest.mock(
  'lottie-web/build/player/lottie_light',
  () => ({
    __esModule: true,
    default: { loadAnimation: jest.fn(() => undefined) }
  }),
  { virtual: true }
)

describe('AssistantPanel', () => {
  it('is a region named by its label, in the flow of the page, not a popup', () => {
    renderPanel({ children: <p>An answer</p> })

    const region = screen.getByRole('region', { name: 'Assistant' })
    expect(region).toContainElement(screen.getByText('An answer'))
    expect(getComputedStyle(region).position).not.toBe('absolute')
    expect(screen.queryByRole('dialog')).toBe(null)
  })

  it('draws one assistant icon in its header, the one of the Twake apps, and the toggle keeps its name', () => {
    renderPanel()

    const toggle = screen.getByRole('button', { name: 'Assistant' })
    const icons = screen.getAllByTestId('assistant-icon')
    expect(icons).toHaveLength(1)
    expect(toggle).toContainElement(icons[0] ?? null)
    expect(icons[0]).toHaveAttribute('aria-hidden', 'true')
  })

  it('has a toggle named by its toggle label that says whether the card is open', () => {
    renderPanel({ toggleLabel: 'Fold the assistant' })

    expect(
      screen.getByRole('button', { name: 'Fold the assistant' })
    ).toHaveAttribute('aria-expanded', 'true')
  })

  it('says it is folded, and shows neither its content nor its actions', () => {
    renderPanel({
      isExpanded: false,
      children: <p>An answer</p>,
      actions: <button type="button">Allow</button>
    })

    expect(screen.getByRole('button', { name: 'Assistant' })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
    expect(screen.getByRole('region', { name: 'Assistant' })).toBeVisible()
    expect(screen.queryByText('An answer') ?? NOT_IN_PAGE).not.toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Allow' }) ?? NOT_IN_PAGE
    ).not.toBeVisible()
  })

  it('asks to toggle with a click', async () => {
    const { onToggle } = renderPanel()

    await userEvent.click(screen.getByRole('button', { name: 'Assistant' }))

    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('asks to toggle with Enter and with Space, the toggle being the first tab stop', async () => {
    const { onToggle } = renderPanel()

    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Assistant' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard(' ')

    expect(onToggle).toHaveBeenCalledTimes(2)
  })

  it('does not take the focus when it shows', () => {
    renderPanel({ children: <p>An answer</p> })

    expect(document.body).toHaveFocus()
  })

  it('announces what it is given in a polite live region, and only that', () => {
    renderPanel({
      announcement: 'Found 2 emails',
      children: <p>Older line</p>
    })

    const status = within(
      screen.getByRole('region', { name: 'Assistant' })
    ).getByRole('status')
    expect(status).toHaveTextContent(/^Found 2 emails$/)
    expect(status).not.toHaveTextContent('Older line')
  })

  it('keeps an empty live region while there is nothing to announce', () => {
    renderPanel()

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows the content and the actions outside of any live region', () => {
    renderPanel({
      announcement: 'Archive them?',
      children: <p>Archive them?</p>,
      actions: <button type="button">Allow</button>
    })

    const line = screen.getByText('Archive them?', { selector: 'p' })
    const allow = screen.getByRole('button', { name: 'Allow' })
    const region = screen.getByRole('region', { name: 'Assistant' })
    expect(region).toContainElement(line)
    expect(region).toContainElement(allow)
    expect(line.closest('[role="status"], [aria-live]')).toBe(null)
    expect(allow.closest('[role="status"], [aria-live]')).toBe(null)
  })

  it('keeps its toggle out of the live region', () => {
    renderPanel({ announcement: 'Hi' })

    expect(
      screen
        .getByRole('button', { name: 'Assistant' })
        .closest('[role="status"], [aria-live]')
    ).toBe(null)
  })

  it('shows the actions and the footer outside of the scrolling conversation, in this order', () => {
    renderPanel({
      children: <p>An answer</p>,
      actions: <button type="button">Allow</button>,
      footer: <input aria-label="Reply" />
    })

    const scroller = present(screen.getByText('An answer').parentElement)
    const allow = screen.getByRole('button', { name: 'Allow' })
    const reply = screen.getByRole('textbox', { name: 'Reply' })
    expect(scroller).not.toContainElement(allow)
    expect(scroller).not.toContainElement(reply)
    expect(screen.getByRole('region', { name: 'Assistant' })).toContainElement(
      allow
    )
    expect(
      scroller.compareDocumentPosition(allow) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      allow.compareDocumentPosition(reply) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('hides the footer with the rest when folded', () => {
    renderPanel({
      isExpanded: false,
      footer: <input aria-label="Reply" />
    })

    expect(
      screen.queryByRole('textbox', { name: 'Reply' }) ?? NOT_IN_PAGE
    ).not.toBeVisible()
  })

  describe('the newest line', () => {
    const scrollTops = new WeakMap<Element, number>()

    beforeEach(() => {
      Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
        configurable: true,
        get() {
          return scrollTops.get(this as Element) ?? 0
        },
        set(value: number) {
          scrollTops.set(this as Element, value)
        }
      })
      jest
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: Element) {
          const top = this.getAttribute('data-top')
          return { top: top === null ? 40 : Number(top) } as DOMRect
        })
    })

    afterEach(() => {
      jest.restoreAllMocks()
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop')
    })

    it('scrolls the lines to the top of the newest one, by the gap that hides it', () => {
      renderPanel({
        scrollKey: 1,
        children: (
          <>
            <p>Older</p>
            <p data-top="100">Newest</p>
          </>
        )
      })

      const scroller = screen.getByText('Newest').parentElement
      expect(scroller).not.toBe(null)
      expect(scrollTops.get(scroller as Element)).toBe(60)
    })
  })
})
