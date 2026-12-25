import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { selectInDocument } from '@/ds/testing/selectInDocument'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { EMAIL_CONTENT_ID } from './emailBody'
import {
  EmailBodyFrame,
  forwardEscapeKey,
  interceptAnchorLinks,
  interceptMailtoLinks
} from './EmailBodyFrame'

function frameDocument(html: string): Document {
  const document = new DOMParser().parseFromString(html, 'text/html')
  return document
}

describe('interceptMailtoLinks', () => {
  it('hands mailto links to the app instead of following them', () => {
    const document = frameDocument(
      '<a href=" MAILTO:bob@example.com?subject=Hi">bob</a>'
    )
    const onMailtoLink = jest.fn()
    interceptMailtoLinks(document, onMailtoLink)
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })

    document.querySelector('a')?.dispatchEvent(event)

    expect(onMailtoLink).toHaveBeenCalledWith(
      'MAILTO:bob@example.com?subject=Hi'
    )
    expect(event.defaultPrevented).toBe(true)
  })

  it('lets the other links open in their tab', () => {
    const document = frameDocument('<a href="https://example.com">site</a>')
    const onMailtoLink = jest.fn()
    interceptMailtoLinks(document, onMailtoLink)
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })

    document.querySelector('a')?.dispatchEvent(event)

    expect(onMailtoLink).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })
})

describe('interceptAnchorLinks (tf#4796)', () => {
  function click(document: Document, selector: string): MouseEvent {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    document.querySelector(selector)?.dispatchEvent(event)
    return event
  }

  it('scrolls to the element of id x or the <a name="x"> instead of opening a new tab', () => {
    const document = frameDocument(
      '<a id="toc" href="#part-2" target="_blank">Part 2</a><a id="by-name" href="#legacy" target="_blank">Legacy</a><a id="not-a-link" href="#other" target="_blank">Other</a><h2 id="part-2">Part 2</h2><p name="legacy"></p><a name="legacy"></a><span name="other"></span>'
    )
    const scrolled: Element[] = []
    jest
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(function (this: Element) {
        scrolled.push(this)
      })
    interceptAnchorLinks(document)

    expect(click(document, '#toc').defaultPrevented).toBe(true)
    expect(click(document, '#by-name').defaultPrevented).toBe(true)
    // Only a link names an anchor
    expect(click(document, '#not-a-link').defaultPrevented).toBe(true)
    expect(scrolled).toEqual([
      document.getElementById('part-2'),
      document.querySelector('a[name="legacy"]')
    ])
  })

  it('keeps the middle button from opening the anchor in a new tab', () => {
    const document = frameDocument(
      '<a href="#part-2" target="_blank">Part 2</a><a href="https://example.com/">site</a><h2 id="part-2">Part 2</h2>'
    )
    interceptAnchorLinks(document)
    const middleClick = (link: Element | undefined): MouseEvent => {
      const event = new MouseEvent('auxclick', {
        button: 1,
        bubbles: true,
        cancelable: true
      })
      link?.dispatchEvent(event)
      return event
    }
    const [anchor, site] = Array.from(document.querySelectorAll('a'))

    expect(middleClick(anchor).defaultPrevented).toBe(true)
    expect(middleClick(site).defaultPrevented).toBe(false)
  })

  it('lets the other links open in their tab', () => {
    const document = frameDocument(
      '<a href="https://example.com/#part" target="_blank">site</a>'
    )
    interceptAnchorLinks(document)

    expect(click(document, 'a').defaultPrevented).toBe(false)
  })
})

describe('forwardEscapeKey', () => {
  function pressIn(document: Document, key: string): jest.Mock {
    const frame = window.document.createElement('iframe')
    window.document.body.append(frame)
    const heard = jest.fn()
    window.document.addEventListener('keydown', heard)
    forwardEscapeKey(document, frame)

    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true })
    )

    window.document.removeEventListener('keydown', heard)
    frame.remove()
    return heard
  }

  it('presses Escape again on the frame, for the shortcuts of the app', () => {
    const heard = pressIn(frameDocument('<p>Hello</p>'), 'Escape')

    expect(heard).toHaveBeenCalledTimes(1)
    expect(heard).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'Escape' })
    )
  })

  it('keeps the other keys in the frame', () => {
    const heard = pressIn(frameDocument('<p>Hello</p>'), 'j')

    expect(heard).not.toHaveBeenCalled()
  })
})

describe('EmailBodyFrame selection action', () => {
  /** Loads `html` in the body frame, as the blob document would be */
  function loadBody(html: string): Document {
    const frame = screen.getByTestId<HTMLIFrameElement>('email-view-body')
    const loaded = frame.contentDocument
    if (loaded === null) throw new Error('No document in the frame')
    // jsdom loads nothing from the blob: URL, not even a body
    const root = loaded.createElement('html')
    root.append(loaded.createElement('body'))
    loaded.replaceChildren(root)
    root.lastElementChild?.insertAdjacentHTML(
      'beforeend',
      `<div id="${EMAIL_CONTENT_ID}">${html}</div>`
    )
    fireEvent.load(frame)
    return loaded
  }

  it('shows the action under the text selected in the email, and hands it the text', async () => {
    const onSelect = jest.fn()
    renderWithProviders(
      <EmailBodyFrame
        document="<p>Hello</p>"
        selectionAction={{
          label: 'Create a task',
          icon: null,
          onSelect,
          testId: 'email-create-task-selection-button'
        }}
      />
    )
    const bodyDocument = loadBody('<p>Hi,</p><p id="ask">Send the slides.</p>')
    expect(screen.queryByRole('button', { name: 'Create a task' })).toBe(null)

    const ask = bodyDocument.getElementById('ask')
    if (ask === null) throw new Error('No passage')
    act(() => {
      selectInDocument(bodyDocument, ask)
    })
    await userEvent.click(
      screen.getByTestId('email-create-task-selection-button')
    )

    expect(onSelect).toHaveBeenCalledWith('Send the slides.')
  })

  it('offers nothing on a selection without an action', () => {
    renderWithProviders(<EmailBodyFrame document="<p>Hello</p>" />)
    const bodyDocument = loadBody('<p id="ask">Send the slides.</p>')
    const ask = bodyDocument.getElementById('ask')
    if (ask === null) throw new Error('No passage')

    act(() => {
      selectInDocument(bodyDocument, ask)
    })

    expect(screen.queryByRole('button')).toBe(null)
  })
})
