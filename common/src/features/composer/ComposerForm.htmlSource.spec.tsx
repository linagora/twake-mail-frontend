import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  makeBodyPart,
  makeEmailWithBody,
  makeFakeJmapServer,
  makeIdentity,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import {
  draftsOf,
  fill,
  openComposer,
  renderComposer
} from '@common/testing/composerHarness'

import { clearComposerStorage } from './composerStorage'

// The saves are tested with the real delay in draftPolicy.spec.tsx
jest.mock('./draftPolicy', () => ({
  LOCAL_SAVE_DELAY_MS: 80,
  DRAFT_IDLE_MS: 150
}))

jest.setTimeout(15_000)

const TRAPPED_HTML =
  '<div onclick="alert(1)">Trapped<script>alert(2)</script></div>' +
  '<img src="x" onerror="alert(3)">' +
  '<a href="javascript:alert(4)">link</a>' +
  '<svg onload="alert(5)"></svg>' +
  '<iframe srcdoc="<script>alert(6)</script>"></iframe>' +
  '<div data-html-block="signature" data-html-block-display="inline">' +
  '<img src="y" onerror="alert(7)">Forged</div>' +
  '<div class="twake-mail-kept-block-signature"><img src="z" onerror="alert(8)"></div>'

function bodyOf(email: FakeJmapServer['emails'][number] | undefined): string {
  return Object.values(email?.bodyValues ?? {})
    .map(value => value.value)
    .join('')
}

async function openMore(composer: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(within(composer).getByRole('button', { name: 'More' }))
  return screen.findByRole('menu')
}

async function toggleHtml(composer: HTMLElement): Promise<void> {
  const menu = await openMore(composer)
  await userEvent.click(
    within(menu).getByRole('menuitemcheckbox', { name: 'Edit as HTML' })
  )
}

function typeHtml(composer: HTMLElement, html: string): void {
  fireEvent.change(
    within(composer).getByRole('textbox', { name: 'HTML code of the message' }),
    { target: { value: html } }
  )
}

function editorOf(composer: HTMLElement): HTMLElement {
  return within(composer).getByTestId('composer-editor')
}

describe('ComposerForm, Edit as HTML', () => {
  afterEach(() => {
    void clearComposerStorage()
  })

  it('shows the HTML of the message in a field that takes the focus, the formatting buttons disabled', async () => {
    renderComposer()
    const composer = await openComposer()
    await userEvent.click(editorOf(composer))
    await userEvent.keyboard('Hello')

    const menu = await openMore(composer)
    const item = within(menu).getByRole('menuitemcheckbox', {
      name: 'Edit as HTML'
    })
    expect(item).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(item)

    const field = within(composer).getByRole('textbox', {
      name: 'HTML code of the message'
    })
    expect((field as HTMLTextAreaElement).value).toContain('<div>Hello</div>')
    await waitFor(() => {
      expect(field).toHaveFocus()
    })
    expect(editorOf(composer)).not.toBeVisible()
    for (const name of ['Formatting options', 'Insert image', 'Insert link']) {
      expect(within(composer).getByRole('button', { name })).toBeDisabled()
    }
    expect(
      within(await openMore(composer)).getByRole('menuitemcheckbox', {
        name: 'Edit as HTML'
      })
    ).toHaveAttribute('aria-checked', 'true')
  })

  it('reads the HTML back without its scripts and event handlers', async () => {
    renderComposer()
    const composer = await openComposer()
    await toggleHtml(composer)

    typeHtml(composer, TRAPPED_HTML)
    await toggleHtml(composer)

    const editor = editorOf(composer)
    await waitFor(() => {
      expect(editor).toHaveFocus()
    })
    expect(editor).toHaveTextContent('Trapped')
    expect(editor.innerHTML).not.toMatch(/onerror|onclick|onload|javascript:/)
    expect(composer.querySelector('script, iframe, svg[onload]')).toBe(null)
    expect(composer.querySelector('[data-html-block]')).toBe(null)
  })

  it('sends the HTML typed, sanitized, without going back to the text', async () => {
    const { jmapServer } = renderComposer()
    const composer = await openComposer()
    await fill(composer, { to: 'bob@example.com', subject: 'Code' })
    await toggleHtml(composer)

    const field = within(composer).getByRole('textbox', {
      name: 'HTML code of the message'
    })
    await waitFor(() => {
      expect(field).toHaveFocus()
    })
    typeHtml(composer, `<p>Typed <b>as</b> HTML</p><hr>${TRAPPED_HTML}`)
    // No blur: the send itself reads the field
    fireEvent.click(within(composer).getByRole('button', { name: 'Send' }))

    await waitFor(() => {
      expect(jmapServer.submitted).toHaveLength(1)
    })
    const html = bodyOf(
      jmapServer.emails.find(email => email.id === jmapServer.submitted[0])
    )
    expect(html).toContain('Typed <strong>as</strong> HTML</div><hr>')
    expect(html).toContain('Trapped')
    expect(html).not.toMatch(/onerror|onclick|onload|javascript:|<script/)
  })

  it('saves the HTML typed in the draft, sanitized', async () => {
    const { jmapServer } = renderComposer()
    const composer = await openComposer()
    await toggleHtml(composer)

    typeHtml(composer, `<p>Saved as HTML</p>${TRAPPED_HTML}`)

    // The pause in typing, then the autosave delay, then the save
    await waitFor(
      () => {
        expect(bodyOf(draftsOf(jmapServer)[0])).toContain('Saved as HTML')
      },
      { timeout: 5000 }
    )
    const html = bodyOf(draftsOf(jmapServer)[0])
    expect(html).toContain('Trapped')
    expect(html).not.toMatch(/onerror|onclick|onload|javascript:|<script/)
  })

  it('leaves the message as it was when nothing is typed, its signature included', async () => {
    renderComposer(
      makeFakeJmapServer({
        identities: [
          makeIdentity({
            id: 'identity-alice',
            htmlSignature: '<p>Alice <b>Martin</b></p>'
          })
        ]
      })
    )
    const composer = await openComposer()
    await userEvent.click(editorOf(composer))
    await userEvent.keyboard('Hello')
    const before = editorOf(composer).innerHTML

    await toggleHtml(composer)
    await toggleHtml(composer)

    expect(editorOf(composer).innerHTML).toBe(before)
  })

  it('keeps the focus in the field when the images are shown or the composer is brought back', async () => {
    renderComposer(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'draft-1',
              mailboxIds: { 'mailbox-drafts': true },
              keywords: { $draft: true, $seen: true },
              subject: 'Tracked',
              to: [{ name: null, email: 'bob@example.com' }]
            },
            {
              html: '<div>Hi <img src="https://tracker.example/p.png" alt="pixel"></div>'
            }
          )
        ]
      })
    )
    const composer = await openComposer('Open draft')
    await toggleHtml(composer)
    const field = within(composer).getByRole('textbox', {
      name: 'HTML code of the message'
    })

    await userEvent.click(
      within(within(composer).getByTestId('remote-content-banner')).getByRole(
        'button',
        { name: /show/i }
      )
    )
    await waitFor(() => {
      expect(field).toHaveFocus()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Open draft' }))

    await waitFor(() => {
      expect(field).toHaveFocus()
    })
  })

  it('keeps the HTML typed when an image ends its upload meanwhile', async () => {
    let drawn = (): void => undefined
    // jsdom draws no image: a GIF is never resized, its size is read only
    Object.defineProperty(globalThis, 'createImageBitmap', {
      value: () =>
        new Promise(resolve => {
          drawn = () => {
            resolve({ width: 10, height: 10, close: jest.fn() })
          }
        }),
      configurable: true,
      writable: true
    })
    renderComposer()
    const composer = await openComposer()
    const imageInput = composer.querySelector<HTMLInputElement>(
      'input[type="file"]:not([data-testid])'
    )
    if (!imageInput) throw new Error('No image input')
    await userEvent.upload(
      imageInput,
      new File(['gif'], 'photo.gif', { type: 'image/gif' })
    )
    await toggleHtml(composer)

    typeHtml(composer, '<p>Typed before the image</p>')
    drawn()

    await waitFor(() => {
      expect(composer.querySelector('.ProseMirror img')).not.toBe(null)
    })
    Reflect.deleteProperty(globalThis, 'createImageBitmap')
    expect(editorOf(composer)).toHaveTextContent('Typed before the image')
    expect(
      within(composer).getByRole<HTMLTextAreaElement>('textbox', {
        name: 'HTML code of the message'
      }).value
    ).toContain('Typed before the image')
  })

  it.each([
    ['an inline image', 'img[data-reference="logo@example.com"]'],
    ['a quote', 'blockquote'],
    ['a signature', '[data-html-block-view="signature"]'],
    ['a table', 'table td'],
    ['a nested list', 'ul li ul li'],
    ['a link', 'a[href="https://example.com/"]'],
    ['a horizontal rule', 'hr']
  ])(
    'gives back a draft with %s as it was, its HTML read back unchanged',
    async (_name, selector) => {
      const server = makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'draft-1',
              mailboxIds: { 'mailbox-drafts': true },
              keywords: { $draft: true, $seen: true },
              subject: 'Round trip',
              to: [{ name: null, email: 'bob@example.com' }],
              attachments: [
                makeBodyPart({
                  type: 'image/png',
                  blobId: 'blob-logo',
                  cid: '<logo@example.com>',
                  disposition: 'inline',
                  name: 'logo.png'
                })
              ]
            },
            {
              html:
                '<div>Hello <a href="https://example.com/">the site</a></div>' +
                '<div><img src="cid:logo@example.com" alt="Logo"></div>' +
                '<ul><li>One<ul><li>One and a half</li></ul></li><li>Two</li></ul>' +
                '<table><tbody><tr><td>Q1</td><td>12</td></tr></tbody></table>' +
                '<hr>' +
                '<blockquote><div>Earlier words</div></blockquote>' +
                '<div data-html-block="signature" class="tmail-signature">-- <br>Alice Martin</div>'
            }
          )
        ]
      })
      server.blobs.set('blob-logo', 'png')
      renderComposer(server)
      const composer = await openComposer('Open draft')
      const editor = editorOf(composer)
      await waitFor(() => {
        expect(editor.querySelector(selector)).not.toBe(null)
      })
      const htmlField = (): HTMLTextAreaElement =>
        within(composer).getByRole<HTMLTextAreaElement>('textbox', {
          name: 'HTML code of the message'
        })

      await toggleHtml(composer)
      const before = htmlField().value
      // The same HTML typed again: an untouched round trip writes nothing back
      typeHtml(composer, `${before}\n`)
      await toggleHtml(composer)
      await waitFor(() => {
        expect(editor).toHaveFocus()
      })
      expect(editor.querySelector(selector)).not.toBe(null)
      await toggleHtml(composer)

      expect(htmlField().value).toBe(before)
    }
  )

  it('keeps the signature when typing right after the HTML is read back', async () => {
    renderComposer(
      makeFakeJmapServer({
        emails: [
          makeEmailWithBody(
            {
              id: 'draft-1',
              mailboxIds: { 'mailbox-drafts': true },
              keywords: { $draft: true, $seen: true },
              subject: 'Round trip',
              to: [{ name: null, email: 'bob@example.com' }]
            },
            {
              html:
                '<div>Hello</div>' +
                '<div data-html-block="signature" class="tmail-signature">-- <br>Alice Martin</div>'
            }
          )
        ]
      })
    )
    const composer = await openComposer('Open draft')
    const editor = editorOf(composer)
    await waitFor(() => {
      expect(editor).toHaveTextContent('Alice Martin')
    })

    await toggleHtml(composer)
    const field = within(composer).getByRole<HTMLTextAreaElement>('textbox', {
      name: 'HTML code of the message'
    })
    typeHtml(composer, field.value.replace('Hello', 'Hello again'))
    await toggleHtml(composer)
    await waitFor(() => {
      expect(editor).toHaveFocus()
    })
    await userEvent.keyboard('Typed')

    expect(editor).toHaveTextContent('Alice Martin')
    expect(editor).toHaveTextContent('Typed')
  })

  it('shows a change made elsewhere meanwhile, as a new signature', async () => {
    renderComposer(
      makeFakeJmapServer({
        identities: [
          makeIdentity({
            id: 'identity-alice',
            htmlSignature: '<p>First signature</p>'
          }),
          makeIdentity({
            id: 'identity-work',
            email: 'alice@work.example',
            htmlSignature: '<p>Second signature</p>'
          })
        ]
      })
    )
    const composer = await openComposer()
    await toggleHtml(composer)
    const field = within(composer).getByRole('textbox', {
      name: 'HTML code of the message'
    })
    expect((field as HTMLTextAreaElement).value).toContain('First signature')

    await userEvent.click(
      within(composer).getByTestId('composer-show-from-button')
    )
    await userEvent.click(
      within(composer).getByTestId('composer-identity-select')
    )
    await userEvent.click(
      await screen.findByRole('option', { name: /alice@work\.example/ })
    )

    await waitFor(() => {
      expect((field as HTMLTextAreaElement).value).toContain('Second signature')
    })
  })
})
