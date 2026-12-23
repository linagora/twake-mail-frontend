import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  makeBodyPart,
  makeFakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { AttachmentPreviewDialog } from './AttachmentPreviewDialog'
import { loadPdf } from './pdfjs'

// pdf.js is ESM with `import.meta`: Jest does not load it
vi.mock('./pdfjs', () => ({ loadPdf: vi.fn(), renderTextLayer: vi.fn() }))

const mockedLoadPdf = vi.mocked(loadPdf)

/** No page scrolls into view in these tests */
class IdleIntersectionObserver implements IntersectionObserver {
  readonly root = null
  readonly rootMargin = ''
  readonly scrollMargin = ''
  readonly thresholds = []
  readonly observe = vi.fn()
  readonly disconnect = vi.fn()
  readonly unobserve = vi.fn()
  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
}

beforeEach(() => {
  window.IntersectionObserver = IdleIntersectionObserver
})

function renderPdf(numPages: number, isPrintable = true): Mock {
  const getPage = vi.fn().mockResolvedValue({
    getViewport: ({ scale }: { scale: number }) => ({
      width: 100 * scale,
      height: 100 * scale
    }),
    render: () => ({ promise: Promise.resolve() })
  })
  mockedLoadPdf.mockReturnValue({
    promise: Promise.resolve({ pdf: { numPages, getPage } as never }),
    destroy: vi.fn().mockResolvedValue(undefined)
  })
  const server = makeFakeJmapServer()
  server.blobs.set('b1', '%PDF-1.4')
  renderWithProviders(
    <AttachmentPreviewDialog
      part={makeBodyPart({
        blobId: 'b1',
        name: 'report.pdf',
        type: 'application/pdf',
        size: 8
      })}
      kind="pdf"
      onClose={vi.fn()}
      isPrintable={isPrintable}
    />,
    { withJmapSession: true, jmapServer: server }
  )
  return getPage
}

describe('AttachmentPreviewDialog', () => {
  it('keeps the focus in the viewer once the password of a PDF is accepted', async () => {
    const getPage = vi.fn().mockResolvedValue({
      getViewport: ({ scale }: { scale: number }) => ({
        width: 100 * scale,
        height: 100 * scale
      }),
      render: () => ({ promise: Promise.resolve() })
    })
    mockedLoadPdf.mockImplementation((_data, requestPassword) => ({
      promise: (async () => {
        await requestPassword(false)
        await requestPassword(true)
        return { pdf: { numPages: 1, getPage } as never }
      })(),
      destroy: vi.fn().mockResolvedValue(undefined)
    }))
    const server = makeFakeJmapServer()
    server.blobs.set('b1', '%PDF-1.4')
    const user = userEvent.setup()
    renderWithProviders(
      <AttachmentPreviewDialog
        part={makeBodyPart({
          blobId: 'b1',
          name: 'locked.pdf',
          type: 'application/pdf',
          size: 8
        })}
        kind="pdf"
        onClose={vi.fn()}
      />,
      { withJmapSession: true, jmapServer: server }
    )

    const field = await screen.findByLabelText('Password')
    expect(field).toHaveFocus()
    await user.type(field, 'wrong{Enter}')
    // A wrong password: the new form takes the focus back
    await screen.findByText('Incorrect password, try again.')
    const retryField = screen.getByLabelText('Password')
    expect(retryField).toHaveFocus()
    await user.type(retryField, 'secret{Enter}')

    expect(
      await screen.findByRole('img', { name: 'Page 1 of 1' })
    ).toBeInTheDocument()
    // Not the body, where Escape would close the email behind the viewer
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
  })

  it('prints a PDF once it is open, from the bar', async () => {
    const getPage = renderPdf(2)
    const print = await screen.findByRole('button', { name: 'Print' })
    expect(print).toHaveAttribute('data-testid', 'attachment-preview-print')
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
      // SAFETY: pdf.js is faked, it never draws on it
      .mockReturnValue({} as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      callback => {
        callback(new Blob(['png'], { type: 'image/png' }))
      }
    )
    // jsdom cannot print
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    // A browser without a print dialog removes the frame once it printed
    const printFrames: Element[] = []
    const observer = new MutationObserver(records => {
      for (const node of records.flatMap(record => [...record.addedNodes])) {
        if (
          node instanceof Element &&
          node.matches('[data-testid="print-frame"]')
        ) {
          printFrames.push(node)
        }
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })

    await userEvent.click(print)

    // The toast, and its live region
    expect(await screen.findAllByText('Printing in progress')).not.toEqual([])
    // Each page is drawn again, for the print frame
    await waitFor(() => {
      expect(printFrames).toHaveLength(1)
    })
    observer.disconnect()
    expect(getPage).toHaveBeenCalledWith(2)
  })

  it('offers no Print for a file of a restricted email', async () => {
    renderPdf(1, false)

    expect(
      await screen.findByRole('img', { name: 'Page 1 of 1' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Print' })).toBe(null)
  })

  it('asks to download a PDF too long to be printed here', async () => {
    const getPage = renderPdf(201)

    await userEvent.click(await screen.findByRole('button', { name: 'Print' }))

    expect(
      await screen.findAllByText(
        'This PDF has more than 200 pages: download it to print it.'
      )
    ).not.toEqual([])
    expect(getPage).toHaveBeenCalledTimes(1)
  })
})
