import { describe, expect, it } from 'vitest'
import {
  imageBlobType,
  inlineImageBlobType,
  isInlineImageType,
  previewKind
} from './attachmentPreview'

const OCTET_STREAM = 'application/octet-stream'

describe('inlineImageBlobType', () => {
  it.each([
    ['image/png', 'image/png'],
    ['IMAGE/JPEG', 'image/jpeg'],
    ['image/gif', 'image/gif'],
    ['image/svg+xml', 'application/octet-stream'],
    ['text/html', 'application/octet-stream'],
    ['application/xml', 'application/octet-stream'],
    ['image/x-unknown', 'application/octet-stream']
  ] as const)('types an inline %s blob as %s', (declared, expected) => {
    expect(inlineImageBlobType(declared)).toBe(expected)
    expect(isInlineImageType(declared)).toBe(expected !== OCTET_STREAM)
  })
})

describe('previewKind', () => {
  it.each([
    ['application/pdf', 'a.bin', 'pdf'],
    ['application/octet-stream', 'scan.PDF', 'pdf'],
    ['message/rfc822', 'forwarded.eml', 'eml'],
    ['text/html', 'page.html', 'html'],
    ['application/octet-stream', 'page.html', 'html'],
    ['image/png', 'photo.png', 'image'],
    ['application/octet-stream', 'logo.svg', 'image'],
    ['image/x-unknown', 'noext', 'image'],
    ['text/plain', 'notes.txt', 'text'],
    ['application/json', 'data', 'text'],
    ['application/octet-stream', 'data.json', 'text'],
    ['text/csv', 'table.csv', null],
    ['application/zip', 'a.zip', null],
    ['application/octet-stream', 'program.exe', null],
    ['application/octet-stream', null, null]
  ] as const)('%s %s is %s', (type, name, expected) => {
    expect(previewKind({ type, name })).toBe(expected)
  })
})

describe('imageBlobType', () => {
  it('keeps a known image type and never an active document type', () => {
    expect(imageBlobType({ type: 'image/png', name: 'a.png' })).toBe(
      'image/png'
    )
    expect(imageBlobType({ type: 'text/html', name: 'a.svg' })).toBe(
      'image/svg+xml'
    )
    expect(imageBlobType({ type: 'text/html', name: 'a.heic' })).toBe(
      'application/octet-stream'
    )
  })

  it('never returns an inherited Object.prototype member', () => {
    const names = [
      'photo.constructor',
      'photo.__proto__',
      'photo.toString',
      'photo.hasOwnProperty'
    ]
    for (const name of names) {
      expect(imageBlobType({ type: 'image/x-foo', name })).toBe(
        'application/octet-stream'
      )
      expect(imageBlobType({ type: 'application/octet-stream', name })).toBe(
        'application/octet-stream'
      )
    }
  })
})
