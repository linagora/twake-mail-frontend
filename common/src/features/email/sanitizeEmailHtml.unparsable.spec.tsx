import type { DOMPurify } from 'dompurify'

import { sanitizeEmailHtml } from './sanitizeEmailHtml'

// DOMPurify gives null when it cannot parse its input
jest.mock('dompurify', () => {
  const createDOMPurify =
    jest.requireActual<(root: Window) => DOMPurify>('dompurify')
  return {
    __esModule: true,
    default: (root: Window): DOMPurify => {
      return Object.assign(createDOMPurify(root), {
        sanitize: (): null => null
      })
    }
  }
})

describe('sanitizeEmailHtml with an input DOMPurify cannot parse', () => {
  it('shows nothing', () => {
    expect(sanitizeEmailHtml('<p>Hello</p>')).toEqual({
      html: '',
      blockedRemoteContent: 0
    })
  })
})
