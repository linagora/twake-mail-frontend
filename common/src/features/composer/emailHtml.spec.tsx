import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'

import { HtmlBlock } from '@/ds/RichTextEditor/htmlBlock'
import { InlineImage } from '@/ds/RichTextEditor/inlineImage'
import {
  QuoteBlock,
  QuoteCite,
  QuoteKeys
} from '@/ds/RichTextEditor/quoteBlock'
import {
  elapsedMs,
  randomTexts,
  STRESS_TIME_LIMIT_MS
} from '@common/testing/redos'

import {
  BLOCKQUOTE_STYLE,
  blockRemoteImages,
  fromEmailHtml,
  hasBlockedImages,
  htmlToText,
  toEmailHtml,
  toStorageHtml
} from './emailHtml'

// Cases in the spirit of the email exporter tests of Messages (La Suite
// numérique, src/frontend/src/features/blocknote/email-exporter/
// index.test.tsx, MIT, © DINUM): lists, quotes, links, images.
describe('toEmailHtml', () => {
  it('writes lines as divs, empty ones with a line break', () => {
    expect(toEmailHtml('<p>Hello</p><p></p><p>World</p>')).toBe(
      '<div>Hello</div><div><br></div><div>World</div>'
    )
  })

  it('unwraps list item paragraphs and styles lists and quotes inline', () => {
    expect(
      toEmailHtml(
        '<ul><li><p>One</p><p>more</p></li></ul><blockquote><p>Quoted</p></blockquote>'
      )
    ).toBe(
      '<ul style="margin:0 0 0 0;padding-left:24px;"><li>One<br>more</li></ul>' +
        '<blockquote style="margin-left:8px;margin-right:8px;padding-left:12px;padding-right:12px;border-left:5px solid #eee;"><div>Quoted</div></blockquote>'
    )
  })

  it('points images at their Content-ID', () => {
    expect(
      toEmailHtml(
        '<p><img src="blob:x" alt="logo" data-reference="a@twake.mail"></p>'
      )
    ).toBe(
      '<div><img src="cid:a@twake.mail" alt="logo" style="max-width:100%;"></div>'
    )
  })

  it('leaves kept HTML blocks alone and marks the signature for tmail-flutter', () => {
    const html =
      '<div data-html-block="signature" data-html-block-display="inline"><p>Sig</p><ul><li><p>x</p></li></ul></div>'

    expect(toEmailHtml(html)).toBe(
      '<div data-html-block="signature" data-html-block-display="inline" class="tmail-signature" style="clear: both; display: block;"><p>Sig</p><ul><li><p>x</p></li></ul></div>'
    )
  })

  it('writes the quote as the rest of the text, in its wrapper', () => {
    const html =
      '<div data-html-block="quote"><cite style="text-align: left;display: block;">On Monday, Bob wrote:</cite>' +
      '<blockquote><p>Q</p><p></p><ul><li><p>x</p></li></ul></blockquote></div>'

    expect(toEmailHtml(html)).toBe(
      '<div data-html-block="quote"><cite style="text-align: left;display: block;">On Monday, Bob wrote:</cite>' +
        `<blockquote style="${BLOCKQUOTE_STYLE}"><div>Q</div><div><br></div><ul style="margin:0 0 0 0;padding-left:24px;"><li>x</li></ul></blockquote></div>`
    )
  })
})

describe('fromEmailHtml', () => {
  it('shows cid images of the message and of its quote, not those of a kept block', () => {
    expect(
      fromEmailHtml(
        '<div><img src="cid:a"></div><div data-html-block="signature"><img src="cid:b"></div><div data-html-block="quote"><img src="cid:c"></div>',
        cid => `blob:${cid}`
      )
    ).toBe(
      '<div><img src="blob:a" data-reference="a"></div><div data-html-block="signature"><img src="cid:b"></div><div data-html-block="quote"><img src="blob:c" data-reference="c"></div>'
    )
  })

  it('splits a <pre> around the blocks it holds, outside kept blocks', () => {
    expect(
      fromEmailHtml(
        '<pre>x<blockquote>  a\n  b</blockquote>\n</pre>' +
          '<div data-html-block="signature"><pre>y<p>z</p></pre></div>',
        () => null
      )
    ).toBe(
      '<pre>x</pre><blockquote>  a\n  b</blockquote>' +
        '<div data-html-block="signature"><pre>y<p>z</p></pre></div>'
    )
  })

  it('splits a <pre> around the images it holds', () => {
    expect(
      fromEmailHtml(
        '<pre><img src="https://x/a.png">  a\n  b</pre>',
        () => null
      )
    ).toBe('<img src="https://x/a.png"><pre>  a\n  b</pre>')
  })

  it('leaves a <pre> holding only text alone', () => {
    const html = '<pre class="c">  a\n  <b>b</b></pre>'

    expect(fromEmailHtml(html, () => null)).toBe(html)
  })
})

/** The editor HTML of `content`, as the composer loads it */
function loadInEditor(content: string): string {
  const editor = new Editor({
    extensions: [
      StarterKit.configure({ trailingNode: false, link: false }),
      InlineImage,
      HtmlBlock,
      QuoteBlock,
      QuoteCite,
      QuoteKeys
    ],
    content
  })
  const html = editor.getHTML()
  editor.destroy()
  return html
}

describe('a reply quoting a <pre> that holds blocks (#780) or images (#1005)', () => {
  it.each([
    ['a quote', '<pre>x<blockquote>  a\n  b</blockquote></pre>'],
    [
      'a link in a quote',
      '<pre>x<blockquote><a href="https://twake.app">  pre\n  text</a></blockquote>y</pre>'
    ],
    [
      'a list in a nested <pre>',
      '<pre>x<pre>y<ul><li>  a\n  b</li></ul></pre></pre>'
    ],
    [
      'a block in an inline element',
      '<pre>x<span><blockquote>  a\n  b</blockquote></span></pre>'
    ],
    [
      'an image (#1005)',
      '<pre><img src="https://cdn.example.com/chart.png">  a\n  b</pre>'
    ],
    [
      'an image in an inline element',
      '<pre>x<span><img src="https://cdn.example.com/chart.png">  a\n  b</span></pre>'
    ],
    ['a line break', '<pre>x<br>  a\n  b</pre>']
  ])('gives a stable draft with %s', (_name, quoted) => {
    const quote =
      '<div data-html-block="quote"><cite>On Monday, Jane wrote:</cite>' +
      `<blockquote>${quoted}</blockquote></div>`
    const first = loadInEditor(fromEmailHtml(`<p></p>${quote}`, () => null))

    expect(loadInEditor(first)).toBe(first)
  })
})

describe('htmlToText', () => {
  it('writes lists, links and nested quotes as text', () => {
    const html =
      '<div>Hello <a href="https://twake.app">Twake</a></div>' +
      '<ol><li>first</li><li>second<ul><li>nested</li></ul></li></ol>' +
      '<blockquote><div>quoted</div><blockquote><div>deeper</div></blockquote></blockquote>'

    expect(htmlToText(html)).toBe(
      [
        'Hello Twake <https://twake.app>',
        '1. first',
        '2. second',
        '  - nested',
        '',
        '> quoted',
        '>',
        '> > deeper'
      ].join('\n')
    )
  })

  it('keeps the non-breaking spaces of a quoted plain-text email, not the collapsible ones', () => {
    const html =
      '<blockquote><div>Line  one<br>&nbsp;&nbsp;Indented &nbsp;two<br>\n  Last</div></blockquote>'

    expect(htmlToText(html)).toBe(
      ['> Line one', '>   Indented  two', '> Last'].join('\n')
    )
  })

  it('keeps the "-- " signature delimiter, quoted or not, for the "---" of the HTML', () => {
    const html =
      '<div>Hi</div><div><span class="tmail_signature_prefix">---</span><br>Alice<br></div>' +
      '<blockquote><div>Old</div><div>--&nbsp;<br>Bob</div></blockquote>' +
      '<div>Spaces   </div><div>--</div>'

    expect(htmlToText(html)).toBe(
      [
        'Hi',
        '-- ',
        'Alice',
        '',
        '> Old',
        '> -- ',
        '> Bob',
        'Spaces',
        '--'
      ].join('\n')
    )
  })
})

describe('the quote, edited as the rest of the text', () => {
  it('shows its cid images and keeps the remote ones without loading them', () => {
    const editable = blockRemoteImages(
      fromEmailHtml(
        '<div data-html-block="quote"><blockquote><img src="cid:logo"><img src="https://tracker.example/p.png" srcset="https://tracker.example/p2.png 2x"></blockquote></div>',
        cid => (cid === 'logo' ? 'blob:logo' : null)
      )
    )
    expect(editable).toContain('src="blob:logo" data-reference="logo"')
    expect(editable).toContain(
      '<img src="" data-blocked-src="https://tracker.example/p.png">'
    )
    expect(editable).not.toContain('srcset')
    expect(toEmailHtml(editable)).toContain(
      'src="https://tracker.example/p.png"'
    )
    expect(toEmailHtml(editable)).toContain('src="cid:logo"')
  })
})

describe('blockRemoteImages', () => {
  it.each([
    ['a tab in the scheme', 'h\tttps://tracker.example/p.png'],
    ['a line break before the colon', 'https\n://tracker.example/p.png'],
    ['a line break after the colon', 'https:\n//tracker.example/p.png'],
    ['a leading carriage return', '\rhttp://tracker.example/p.png'],
    ['an upper-case scheme', 'HTTPS://tracker.example/p.png'],
    ['no scheme', '//tracker.example/p.png']
  ])('blocks and counts a remote image with %s', (_case, src) => {
    const image = document.createElement('img')
    image.setAttribute('src', src)
    const editable = blockRemoteImages(`<div>${image.outerHTML}</div>`)
    const blocked = new DOMParser()
      .parseFromString(editable, 'text/html')
      .querySelector('img')
    expect(blocked?.getAttribute('src')).toBe('')
    // Kept as written, for the email sent (HTML parsing turns `\r` into `\n`)
    expect(blocked?.getAttribute('data-blocked-src')).toContain(
      '//tracker.example/p.png'
    )
    expect(hasBlockedImages(editable)).toBe(true)
  })

  it('leaves the images that load nothing remote', () => {
    const editable = blockRemoteImages(
      '<div><img src="cid:logo"><img src="data:image/png;base64,AA=="></div>'
    )
    expect(hasBlockedImages(editable)).toBe(false)
  })
})

describe('emailHtml against ReDoS', () => {
  // The pattern toStorageHtml used to run, quadratic on a failing text
  const ORIGINAL_BLOB_IMAGE =
    /<img([^>]*?)src="blob:[^"]*"([^>]*?)data-reference="([^"]+)"/g

  it('swaps the image URLs as the original pattern did', () => {
    const texts = randomTexts(
      [
        '<img',
        ' ',
        'src="blob:',
        'src="',
        'x',
        '"',
        '>',
        '<',
        'data-reference="',
        'r'
      ],
      { count: 5000, maxLength: 16 }
    )
    for (const html of texts) {
      expect([html, toStorageHtml(html)]).toEqual([
        html,
        html.replace(
          ORIGINAL_BLOB_IMAGE,
          '<img$1src="cid:$3"$2data-reference="$3"'
        )
      ])
    }
  })

  it.each([
    ['image tags never closed', '<imgn'.repeat(20_000) + '>'],
    ['image tags without source', '<img'.repeat(20_000)],
    ['sources without reference', '<img ' + 'src="blob:x" '.repeat(5000) + '>'],
    [
      'sources with empty references',
      '<img ' + 'src="blob:x" data-reference="" '.repeat(2000) + '>'
    ],
    [
      'references never closed',
      '<img src="blob:x" ' + 'data-reference="'.repeat(5000)
    ],
    ['images', '<img src="blob:x" data-reference="r">'.repeat(2000)]
  ])('swaps the image URLs of %s in a linear time', (_, html) => {
    expect(elapsedMs(() => toStorageHtml(html))).toBeLessThan(
      STRESS_TIME_LIMIT_MS
    )
  })

  it('trims the trailing spaces of a long line in a linear time', () => {
    const alt = ' \t'.repeat(25_000) + 'x'
    let text = ''
    expect(
      elapsedMs(() => {
        text = htmlToText(`<p><img alt="${alt}"> \t </p>`)
      })
    ).toBeLessThan(STRESS_TIME_LIMIT_MS)
    expect(text).toBe(`[${alt}]`)
  })
})
