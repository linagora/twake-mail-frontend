import { cleanPastedHtml } from './cleanPastedHtml'

// The end-to-end spike specs paste whole fixtures (e2e/fixtures/clipboard);
// these are the rules one by one.
describe('cleanPastedHtml', () => {
  it('drops the markers of kept HTML blocks, but the quote one', () => {
    expect(
      cleanPastedHtml(
        '<div data-html-block="signature" data-html-block-display="inline">Sig</div>' +
          '<div data-html-block="quote"><blockquote>Old</blockquote></div>'
      )
    ).toBe(
      '<div>Sig</div><div data-html-block="quote"><blockquote>Old</blockquote></div>'
    )
  })

  it('rebuilds Word lists, nested, without the drawn bullets', () => {
    const word = [
      `<p class=MsoListParagraphCxSpFirst style='mso-list:l0 level1 lfo1'><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span>&nbsp;&nbsp;</span></span></span>One<o:p></o:p></p>`,
      `<p class=MsoListParagraphCxSpMiddle style='mso-list:l0 level2 lfo1'><span><span style='mso-list:Ignore'>o<span>&nbsp;</span></span></span>Nested</p>`,
      `<p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><span><span style='mso-list:Ignore'>·</span></span>Two</p>`,
      `<p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span><span style='mso-list:Ignore'>1.<span>&nbsp;</span></span></span>First</p>`
    ].join('')

    expect(cleanPastedHtml(word)).toBe(
      '<ul><li>One<ul><li>Nested</li></ul></li><li>Two</li></ul><ol><li>First</li></ol>'
    )
  })

  it('keeps the text between two Word list paragraphs in its place', () => {
    const item = (text: string): string =>
      `<p style="mso-list:l0 level1 lfo1">${text}</p>`

    expect(
      cleanPastedHtml(`${item('First')}<w:sdt>between</w:sdt>${item('Second')}`)
    ).toBe('<ul><li>First</li></ul>between<ul><li>Second</li></ul>')
    expect(cleanPastedHtml(`${item('First')}between${item('Second')}`)).toBe(
      '<ul><li>First</li></ul>between<ul><li>Second</li></ul>'
    )
    // Whitespace between the paragraphs does not split the list
    expect(cleanPastedHtml(`${item('First')}\n${item('Second')}`)).toContain(
      '<li>First</li><li>Second</li>'
    )
  })

  it('unwraps the Google Docs bold wrapper and turns styles into elements', () => {
    const docs =
      '<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr" style="line-height:1.38"><span style="font-weight:700;color:#000000;font-family:Arial">Bold</span> <span style="font-style:italic;text-decoration:underline">both</span></p></b>'

    expect(cleanPastedHtml(docs)).toBe(
      '<p><strong>Bold</strong> <u><em>both</em></u></p>'
    )
  })

  it('keeps chosen colours and drops the default ones', () => {
    expect(
      cleanPastedHtml(
        '<span style="color: rgb(33, 37, 41); background-color: #fff">plain</span> <span style="color:#c62828;background-color:#ffff00">marked</span>'
      )
    ).toBe(
      'plain <span style="color: rgb(198, 40, 40); background-color: rgb(255, 255, 0)">marked</span>'
    )
  })

  it('turns LibreOffice fonts and alignment into what the editor knows', () => {
    expect(
      cleanPastedHtml(
        '<p align="center"><font color="#c9211e"><font face="Liberation Serif">Red</font></font></p>'
      )
    ).toBe(
      '<p style="text-align: center"><span style="color: rgb(201, 33, 30)">Red</span></p>'
    )
  })

  it('gives links the editor style and headings the weight of bold lines', () => {
    expect(
      cleanPastedHtml(
        '<h2 class="title">Title</h2><a href="https://example.com" style="color: rgb(13, 110, 253); text-decoration: underline">link</a>'
      )
    ).toBe(
      '<p><strong>Title</strong></p><a href="https://example.com">link</a>'
    )
  })

  it('carries the style of a list into its items', () => {
    expect(
      cleanPastedHtml(
        '<ul style="font-weight:700"><li>One</li><li>Two<ol style="font-style:italic"><li><p>Three</p></li></ol></li></ul>'
      )
    ).toBe(
      '<ul><li><strong>One</strong></li><li><strong>Two</strong><ol><li><p><em><strong>Three</strong></em></p></li></ol></li></ul>'
    )
  })

  it('keeps list items directly in their list when the list is bold', () => {
    const container = document.createElement('div')
    container.innerHTML = cleanPastedHtml(
      '<ul style="font-weight:700"><li>One</li><li>Two</li></ul>'
    )
    const items = Array.from(container.querySelectorAll('li'))
    expect(items).toHaveLength(2)
    items.forEach(item => {
      expect(item.parentElement?.tagName).toBe('UL')
    })
    expect(container.querySelector('ul > strong')).toBe(null)
  })

  it('carries the style of a table or a row into its cells', () => {
    const container = document.createElement('div')
    container.innerHTML = cleanPastedHtml(
      '<table style="text-decoration:underline"><tbody><tr style="font-weight:bold"><td>A</td>\n<td>B</td></tr></tbody></table>'
    )
    const cells = Array.from(container.querySelectorAll('td'))
    expect(cells).toHaveLength(2)
    cells.forEach(cell => {
      expect(cell.parentElement?.tagName).toBe('TR')
      expect(cell.querySelector('strong u')?.textContent).toBe(cell.textContent)
    })
    expect(container.querySelector('table > u, tbody > u, tr > strong')).toBe(
      null
    )
  })
})
