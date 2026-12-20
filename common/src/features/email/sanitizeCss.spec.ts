import { describe, expect, it } from 'vitest'
import {
  elapsedMs,
  randomTexts,
  STRESS_TIME_LIMIT_MS
} from '@common/testing/redos'

import {
  removeComments,
  sanitizeDeclarations,
  sanitizeStyleSheet,
  urlArguments
} from './sanitizeCss'

// The patterns sanitizeCss used to run, quadratic on a failing text
const ORIGINAL_COMMENT = /\/\*[\s\S]{0,20000}?\*\//g
const ORIGINAL_URL_FUNCTION = /url\(\s*(['"]?)([^'")]*)\1\s*\)/gi

const BLOCKED = { allowRemoteContent: false }
const ALLOWED = { allowRemoteContent: true }

describe('sanitizeStyleSheet', () => {
  it('drops a selector holding a CSS escape, with or without a scope', () => {
    const css =
      '[title="\\3c/style\\3e\\3cimg src=x onerror=alert(1)\\3e"] { color: red }\n' +
      '.a\\:b { color: red }\n' +
      'p { color: blue }'

    expect(sanitizeStyleSheet(css, ALLOWED).css).toBe('p { color: blue }')
    expect(
      sanitizeStyleSheet(css, { ...ALLOWED, scope: '.quote' }).css
    ).not.toContain('\\')
  })

  describe('@font-face', () => {
    it('drops a block without src and does not count it (Outlook boilerplate)', () => {
      const css =
        '@font-face {font-family:"Cambria Math"; panose-1:2 4 5 3 5 4 6 3 2 4;}\n' +
        '@font-face {font-family:Calibri; panose-1:2 15 5 2 2 2 4 3 2 4;}\n' +
        'p.MsoNormal {margin:0cm; font-family:"Calibri",sans-serif;}'

      expect(sanitizeStyleSheet(css, BLOCKED)).toEqual({
        css: 'p.MsoNormal { margin: 0cm; font-family: "Calibri",sans-serif }',
        blockedRemoteContent: 0
      })
      expect(sanitizeStyleSheet(css, ALLOWED).css).not.toContain('@font-face')
    })

    it('drops a block with local() sources only and does not count it', () => {
      const css = '@font-face { font-family: Brand; src: local("Brand Sans") }'

      expect(sanitizeStyleSheet(css, BLOCKED)).toEqual({
        css: '',
        blockedRemoteContent: 0
      })
      expect(sanitizeStyleSheet(css, ALLOWED).css).toBe('')
    })

    it('drops a block with a data: source and does not count it', () => {
      const css =
        '@font-face { font-family: Brand; src: url(data:font/woff2;base64,d09GMgABAAAAAA) }'

      expect(sanitizeStyleSheet(css, BLOCKED)).toEqual({
        css: '',
        blockedRemoteContent: 0
      })
    })

    it('counts a block loading an https font, and keeps it once allowed', () => {
      const css =
        '@font-face { font-family: Brand; src: url(https://fonts.example.com/brand.woff2) }'

      expect(sanitizeStyleSheet(css, BLOCKED)).toEqual({
        css: '',
        blockedRemoteContent: 1
      })
      expect(sanitizeStyleSheet(css, ALLOWED)).toEqual({
        css: '@font-face { font-family: Brand; src: url(https://fonts.example.com/brand.woff2) }',
        blockedRemoteContent: 0
      })
    })

    it('counts a block mixing local() and an https font', () => {
      const css =
        '@font-face { font-family: Brand; src: local(Brand), url("https://fonts.example.com/brand.woff2") format("woff2") }'

      expect(sanitizeStyleSheet(css, BLOCKED).blockedRemoteContent).toBe(1)
      expect(sanitizeStyleSheet(css, ALLOWED).css).toBe(
        '@font-face { font-family: Brand; src: local(Brand), url("https://fonts.example.com/brand.woff2") format("woff2") }'
      )
    })

    it.each([
      ['plain http', 'url(http://fonts.example.com/brand.woff2)'],
      ['protocol-relative', 'url(//fonts.example.com/brand.woff2)'],
      ['relative', 'url(/fonts/brand.woff2)']
    ])(
      'does not count a %s source, which is never loaded, even once allowed',
      (_kind, src) => {
        const css = `@font-face { font-family: Brand; src: ${src} }`

        expect(sanitizeStyleSheet(css, BLOCKED).blockedRemoteContent).toBe(0)
        expect(sanitizeStyleSheet(css, ALLOWED).css).toBe('')
      }
    )

    it.each([
      ['an http', 'url("http://fonts.example.com/a).woff2")'],
      ['a data:', 'url("da0 /-o* …r); po:…")'],
      ['a relative', 'url( "dpr):l" )'],
      ['a mangled-scheme', 'url("ht)ps://fonts.example.com/a.woff2")']
    ])(
      'drops a src holding %s url() with a quoted ")", which it cannot read',
      (_kind, unreadable) => {
        const css = `@font-face { font-family: X; src: url("https://fonts.example.com/a.woff2"), ${unreadable} }`

        expect(sanitizeStyleSheet(css, BLOCKED).blockedRemoteContent).toBe(0)
        expect(sanitizeStyleSheet(css, ALLOWED).css).toBe('')
      }
    )

    it('counts the https fonts of a @media block', () => {
      const css =
        '@media screen { @font-face { font-family: A; src: url(https://fonts.example.com/a.woff2) } @font-face { font-family: B } }'

      expect(sanitizeStyleSheet(css, BLOCKED).blockedRemoteContent).toBe(1)
    })
  })

  describe('CDO / CDC tokens', () => {
    it.each([
      '-->@font-face { font-family: x; line-height: 2 }',
      '--> @page { margin: 0 }',
      '-->-->@font-palette-values --p { font-family: x }',
      '<!-- @page { margin: 0 }'
    ])('drops the at-rule a browser reads in %s', css => {
      expect(sanitizeStyleSheet(css, ALLOWED).css).toBe('')
    })

    it('keeps a style rule after a CDC', () => {
      expect(sanitizeStyleSheet('--> p { color: red }', BLOCKED).css).toBe(
        'p { color: red }'
      )
    })

    it('drops a rule of a @media block whose selector holds a CDC', () => {
      expect(
        sanitizeStyleSheet('@media screen { --> p { color: red } }', BLOCKED)
          .css
      ).toBe('')
    })
  })
})

describe('unclosed brackets', () => {
  const options = { allowRemoteContent: true }

  it.each([
    ['font-family: [x; color: red', 'color: red'],
    ['color: red; font-family: (x; margin: 0', 'color: red'],
    ['font-family: ([x); color: red', 'color: red'],
    ['background: curl(https://[x); color: red', 'color: red']
  ])('drops the value left open in "%s"', (css, expected) => {
    expect(sanitizeDeclarations(css, options).css).toBe(expected)
  })

  it.each([
    'font-family: "[x"',
    'width: calc((100% - 10px) / 2)',
    'background: url(https://example.com/[a.png)',
    'background: url( "https://example.com/[a.png" )'
  ])('keeps "%s"', css => {
    expect(sanitizeDeclarations(css, options).css).toBe(css)
  })

  it.each(['a[x', 'a:not(.x', 'a:not([x)', '@media (min-width: 1px'])(
    'reads nothing in a sheet with the prelude "%s"',
    prelude => {
      const css = `${prelude} { color: red } p { color: blue }`
      expect(sanitizeStyleSheet(css, options).css).toBe('')
    }
  )

  it('sees a bracket left open after a string a newline ends', () => {
    const css = 'a"\n[x { color: red } p { color: blue }'
    expect(sanitizeStyleSheet(css, options).css).toBe('')
  })

  it('keeps the rules around a @media block it cannot read', () => {
    const css = '@media print { a[x { color: red } } p { color: blue }'
    expect(sanitizeStyleSheet(css, options).css).toBe('p { color: blue }')
  })

  it.each([
    'a[href="["] { color: red }',
    'a:not([x]) { color: red }',
    '@media (min-width: 1px) { q { color: red } }'
  ])('keeps the balanced rule "%s" and the next one', rule => {
    const css = `${rule}\np { color: blue }`
    expect(sanitizeStyleSheet(css, options).css).toBe(css)
  })

  it('drops only its own rule for an escaped bracket in a selector', () => {
    const css = '.a\\[ { color: red } p { color: blue }'
    expect(sanitizeStyleSheet(css, options).css).toBe('p { color: blue }')
  })

  it('drops the value of a @font-face, and the block when it is its src', () => {
    const src = 'src: url("https://fonts.example.com/a.woff2")'
    const family = `@font-face { font-family: [x; ${src} }`
    expect(sanitizeStyleSheet(family, options).css).toBe(
      `@font-face { ${src} }`
    )
    const format = `@font-face { font-family: x; ${src} format([x) }`
    expect(sanitizeStyleSheet(format, options).css).toBe('')
  })
})

describe('sanitizeDeclarations', () => {
  it('keeps a -webkit-background-size as its standard property (#1394)', () => {
    // Without it, a header drawn at twice its size on a Retina screen
    expect(
      sanitizeDeclarations(
        "background: url('https://example.com/header@2x.png') no-repeat 0 top; -webkit-background-size: 173px 45px",
        ALLOWED
      ).css
    ).toBe(
      "background: url('https://example.com/header@2x.png') no-repeat 0 top; background-size: 173px 45px"
    )
  })

  it('keeps the border of each side, which a newsletter button sets to 0 under a border-style', () => {
    // Without them, the 3 px default border widens the button out of its
    // cell, and fitting it into the cell pushes its text out of its height
    const css =
      'border-style:solid;border-top-width:0px;border-right-width:0px;border-bottom-width:0px;border-left-width:0px;' +
      'border-top-style:none;border-left-color:#e4e2dd;height:69px'

    expect(sanitizeDeclarations(css, BLOCKED).css).toBe(
      'border-style: solid; border-top-width: 0px; border-right-width: 0px; border-bottom-width: 0px; border-left-width: 0px; ' +
        'border-top-style: none; border-left-color: #e4e2dd; height: 69px'
    )
  })
})

describe('a string a browser ends at a newline', () => {
  describe.each([
    ['LF', '\n'],
    ['CR', '\r'],
    ['CRLF', '\r\n'],
    ['FF', '\f']
  ])('%s', (_name, newline) => {
    it.each(['"', "'"])(
      'drops the declarations a %s string hides after it',
      quote => {
        const css = `font-family: ${quote}x${newline}; position: fixed; top: 0; y${quote}; color: red`

        expect(sanitizeDeclarations(css, BLOCKED).css).toBe('')
      }
    )

    it('drops the broken value only, as a browser does', () => {
      const css = `font-family: "x${newline}; position: fixed; color: red`

      expect(sanitizeDeclarations(css, BLOCKED).css).toBe('color: red')
    })

    it('drops a src hidden in the font-family of a @font-face', () => {
      const hidden = `font-family: "x${newline}; src: url(/f.woff2)`
      const src = 'src: url("https://fonts.example.com/a.woff2")'

      expect(
        sanitizeStyleSheet(`@font-face { ${hidden}; y"; ${src} }`, ALLOWED).css
      ).toBe('')
      expect(
        sanitizeStyleSheet(`@font-face { ${hidden}; ${src} }`, ALLOWED).css
      ).toBe(`@font-face { ${src} }`)
    })

    it('drops a rule whose selector holds it, and keeps the next one', () => {
      const css = `[title="x${newline}] { color: red } p { color: blue }`

      expect(sanitizeStyleSheet(css, BLOCKED).css).toBe('p { color: blue }')
    })

    it('reads the blocks it would hide', () => {
      const css = `p { font-family: "x${newline} } q { position: fixed; color: red } r { font-family: "y" }`

      expect(sanitizeStyleSheet(css, BLOCKED).css).toBe(
        'q { color: red }\nr { font-family: "y" }'
      )
    })
  })

  it('drops a string left open at the end', () => {
    expect(
      sanitizeDeclarations('color: red; font-family: "x', BLOCKED).css
    ).toBe('color: red')
  })

  it('keeps closed strings, around newlines and holding the other quote', () => {
    const css = `font-family: "It's",\n 'a "b"; c', serif; color: red`

    expect(sanitizeDeclarations(css, BLOCKED).css).toBe(css)
  })
})

describe('removeComments', () => {
  it('removes the comments the original pattern removed', () => {
    for (const css of randomTexts(['/', '*', '/*', '*/', 'a', ' '])) {
      expect([css, removeComments(css)]).toEqual([
        css,
        css.replace(ORIGINAL_COMMENT, '')
      ])
    }
  })

  it('keeps a comment longer than 20 000 characters, as before', () => {
    const long = `a/*${'x'.repeat(20_001)}*/b`
    const limit = `a/*${'x'.repeat(20_000)}*/b`
    expect(removeComments(long)).toBe(long.replace(ORIGINAL_COMMENT, ''))
    expect(removeComments(long)).toBe(long)
    expect(removeComments(limit)).toBe('ab')
    const inner = `/*${'x'.repeat(20_001)}/* y */z`
    expect(removeComments(inner)).toBe(inner.replace(ORIGINAL_COMMENT, ''))
  })
})

describe('urlArguments', () => {
  it('reads the arguments the original pattern read', () => {
    const values = randomTexts(
      ['url(', 'URL(', '(', ')', '"', "'", ' ', '\t', 'a', 'https://x'],
      { count: 5000 }
    )
    for (const value of values) {
      expect([value, urlArguments(value)]).toEqual([
        value,
        Array.from(value.matchAll(ORIGINAL_URL_FUNCTION), match => match[2])
      ])
    }
  })
})

describe('sanitizeCss against ReDoS', () => {
  const options = { allowRemoteContent: false }

  it.each([
    ['unclosed comments', 'color: red; /*x'.repeat(5000)],
    ['comments longer than the limit', '/*x'.repeat(20_000) + '*/'],
    ['url( without closing', 'background: ' + 'url('.repeat(20_000)],
    ['url( followed by spaces', 'background: url(' + ' '.repeat(50_000)],
    ['brackets never closed', 'font-family: ' + '[('.repeat(50_000)],
    ['quoted url( never closed', "background: url('" + 'a'.repeat(50_000)],
    [
      'an important without value',
      'width:' + '\t'.repeat(50_000) + 'x!important'
    ],
    ['a line height', 'line-height:' + '\t'.repeat(50_000) + 'o!important'],
    ['strings never closed', 'font-family: ' + `"'\n`.repeat(20_000)],
    ['an open string before quotes', 'font-family: "' + "'".repeat(50_001)],
    ['an overflow', 'overflow:' + '\t'.repeat(50_000) + 'x!important']
  ])('filters %s in a linear time', (_, declarations) => {
    expect(
      elapsedMs(() => {
        sanitizeDeclarations(declarations, options)
        sanitizeStyleSheet(`p { ${declarations} }`, options)
      })
    ).toBeLessThan(STRESS_TIME_LIMIT_MS)
  })
})
