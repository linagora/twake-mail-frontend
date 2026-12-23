import { describe, expect, it, vi } from 'vitest'
import type { DOMPurify } from 'dompurify'

import { sanitizeEmailHtml } from './sanitizeEmailHtml'

// DOMPurify gives null when it cannot parse its input
vi.mock('dompurify', async () => {
  const { default: createDOMPurify } = await vi.importActual<{
    default: (root: Window) => DOMPurify
  }>('dompurify')
  return {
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
