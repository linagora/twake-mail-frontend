import { expect, it, type Mock, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import type { SpaceOverlay } from '@linagora/twake-mui'
import { AppConfigProvider } from '@common/config/AppConfigProvider'
import { resolveConfig } from '@common/config/config'
import { DRIVE_ATTACHMENT_PREFERENCE_STORAGE_KEY } from '@common/features/settings/driveAttachmentPreference'
import type { AuthService } from '@common/features/auth/types'
import { PlatformProvider } from '@common/features/platform/PlatformProvider'
import {
  makeFakeBasicAuthService,
  makeFakeOidcAuthService
} from '@common/testing/makeFakeAuthService'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { DriveAttachButton } from './DriveAttachButton'

const mockIsInIframe = vi.fn<() => boolean>(() => false)

vi.mock('cozy-external-bridge', () => ({
  CozyBridge: vi.fn(function () {
    return { isInIframe: mockIsInIframe }
  })
}))

const DRIVE = 'https://alice.twake.example.com'
const PICKER = 'https://alice-drive.twake.example.com'

function withConfig(ui: ReactElement, isEnabled: boolean): ReactElement {
  const result = resolveConfig(
    {
      SERVER_URL: 'https://jmap.example.com',
      AUTH_MODE: 'basic',
      WORKPLACE_FQDN_FALLBACK: '{localpart}.twake.example.com',
      WORKPLACE_EMBEDDING: true,
      TDRIVE_ENABLED: isEnabled
    },
    'https://mail.example.com'
  )
  if (!result.ok) throw new Error('Invalid configuration')
  return (
    <AppConfigProvider config={result.value}>
      <PlatformProvider>{ui}</PlatformProvider>
    </AppConfigProvider>
  )
}

function urlOf(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

function app(slug: string): Record<string, unknown> {
  return {
    id: `io.cozy.apps/${slug}`,
    type: 'io.cozy.apps',
    attributes: { slug, name: slug, state: 'ready' },
    links: { related: `https://alice-${slug}.twake.example.com/` }
  }
}

const fetchMock =
  vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>()
let refusesExchange = false
let refusesIntent = false
let hasDrive = true
/** The ecosystem document of the mail server; none served when null */
let ecosystem: unknown = null
const originalFetch = globalThis.fetch

/** The Workplace of Alice, as the platform client asks it */
beforeEach(() => {
  fetchMock.mockReset()
  refusesExchange = false
  refusesIntent = false
  hasDrive = true
  ecosystem = null
  mockIsInIframe.mockReturnValue(false)
  fetchMock.mockImplementation(input => {
    const url = urlOf(input)
    if (
      url === 'https://jmap.example.com/.well-known/linagora-ecosystem' &&
      ecosystem !== null
    ) {
      return Promise.resolve(json(ecosystem))
    }
    if (url === `${DRIVE}/auth/token_exchange`) {
      return Promise.resolve(
        refusesExchange
          ? json(
              { error: 'the origin of this application is not allowed' },
              403
            )
          : json({
              access_token: 'drive-token',
              refresh_token: 'drive-refresh',
              client_id: 'client',
              client_secret: 'secret'
            })
      )
    }
    if (url === `${DRIVE}/apps/`) {
      return Promise.resolve(
        json({ data: hasDrive ? [app('home'), app('drive')] : [app('home')] })
      )
    }
    if (url === `${DRIVE}/intents`) {
      return Promise.resolve(
        refusesIntent
          ? json({ errors: [{ status: '403' }] }, 403)
          : json({
              data: {
                id: 'i1',
                type: 'io.cozy.intents',
                attributes: {
                  action: 'PICK',
                  type: 'io.cozy.files',
                  services: [
                    { slug: 'drive', href: `${PICKER}/#/intents?intent=i1` }
                  ]
                }
              }
            })
      )
    }
    if (url === `${DRIVE}/files/downloads/s3cr3t/notes.txt`) {
      return Promise.resolve(new Response('Hello', { status: 200 }))
    }
    return Promise.reject(new Error(`Unexpected ${url}`))
  })
  globalThis.fetch = fetchMock
})

function callsTo(path: string): Parameters<typeof fetch>[] {
  return fetchMock.mock.calls.filter(
    ([url]) => urlOf(url) === `${DRIVE}${path}`
  )
}

afterAll(() => {
  globalThis.fetch = originalFetch
})

function renderButton({
  overlay,
  authService = makeFakeOidcAuthService({
    status: 'authenticated',
    user: { email: 'alice@example.com', name: 'Alice', workplaceFqdn: null }
  }),
  isEnabled = true
}: {
  overlay?: SpaceOverlay
  authService?: AuthService
  isEnabled?: boolean
} = {}): {
  onLinks: Mock
  onAttach: Mock
  unmount: () => void
} {
  const onLinks = vi.fn()
  const onAttach = vi.fn()
  const { unmount } = renderWithProviders(
    withConfig(
      <DriveAttachButton
        maxFileSize={1000}
        onLinks={onLinks}
        onAttach={onAttach}
      />,
      isEnabled
    ),
    {
      authService,
      withJmapSession: true,
      overlay
    }
  )
  return { onLinks, onAttach, unmount }
}

async function openPicker(): Promise<HTMLIFrameElement> {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Attach from Drive' })
  )
  const dialog = await screen.findByRole('dialog', { name: 'Twake Drive' })
  expect(dialog).toBeVisible()
  const frame = await screen.findByTitle('Twake Drive file picker')
  // SAFETY: found by its title, the iframe of the picker
  return frame as HTMLIFrameElement
}

function send(frame: HTMLIFrameElement, data: unknown, origin = PICKER): void {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', { data, origin, source: frame.contentWindow })
    )
  })
}

describe('DriveAttachButton', () => {
  it.each([
    ['no section', {}],
    ['enabled', { driveAttachment: { enabled: true } }]
  ])(
    'shows when the ecosystem of the server has %s for Drive',
    async (_, document) => {
      ecosystem = document
      renderButton()
      expect(await screen.findByTestId('composer-drive-button')).toBeVisible()
    }
  )

  it('is hidden when the ecosystem of the server turns Drive off', async () => {
    ecosystem = { driveAttachment: { enabled: false } }
    renderButton()

    // The Workplace was asked, and Drive is there: only the flag hides it
    await waitFor(() => {
      expect(callsTo('/apps/')).not.toHaveLength(0)
    })
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100))
    })
    expect(screen.queryByTestId('composer-drive-button')).toBe(null)
  })

  it('is hidden once turned off in the preferences', async () => {
    window.localStorage.setItem(
      DRIVE_ATTACHMENT_PREFERENCE_STORAGE_KEY,
      'false'
    )
    try {
      renderButton()
      await waitFor(() => {
        expect(screen.queryByTestId('composer-drive-button')).toBeNull()
      })
    } finally {
      window.localStorage.removeItem(DRIVE_ATTACHMENT_PREFERENCE_STORAGE_KEY)
    }
  })

  it('opens the picker with the token of the Workplace, answers it at its origin only', async () => {
    renderButton()
    const frame = await openPicker()

    expect(frame).toHaveAttribute('src', `${PICKER}/#/intents?intent=i1`)
    expect(
      screen.getAllByRole('status').map(region => region.textContent)
    ).toContain('Opening Twake Drive…')
    // While Drive loads, the focus stays on the dialog, where Escape closes it
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Twake Drive' })).toHaveFocus()
    })
    const [[, init] = []] = callsTo('/intents')
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      'Bearer drive-token'
    )
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual(
      {
        data: {
          type: 'io.cozy.intents',
          attributes: {
            action: 'PICK',
            type: 'io.cozy.files',
            permissions: ['GET']
          }
        }
      }
    )
    const picker = frame.contentWindow
    if (picker === null) throw new Error('No window in the frame')
    const postMessage = vi.spyOn(picker, 'postMessage')

    send(frame, { type: 'intent-i1:ready' }, 'https://evil.example.com')
    expect(postMessage).not.toHaveBeenCalled()
    send(frame, { type: 'intent-i1:ready' })
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ multiple: true }),
      PICKER
    )
    expect(postMessage.mock.calls[0]?.[0]).not.toHaveProperty(
      'displayCloseButton'
    )
    send(frame, { type: 'intent-i1:readyToUse' })
    expect(
      screen.getAllByRole('status').map(region => region.textContent)
    ).not.toContain('Opening Twake Drive…')
    await waitFor(() => {
      expect(frame).toHaveFocus()
    })
  })

  it('shows the skeleton of the picker until Drive is ready to use', async () => {
    renderButton()
    const frame = await openPicker()

    expect(screen.getByTestId('drive-picker-skeleton')).toBeVisible()
    send(frame, { type: 'intent-i1:ready' })
    expect(screen.getByTestId('drive-picker-skeleton')).toBeVisible()
    send(frame, { type: 'intent-i1:readyToUse' })
    expect(screen.queryByTestId('drive-picker-skeleton')).toBe(null)
  })

  it('leaves the close button to Drive once it is ready, and closes only when Drive allows it', async () => {
    renderButton()
    const frame = await openPicker()
    expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()

    send(frame, { type: 'intent-i1:ready' })
    send(frame, { type: 'intent-i1:readyToUse' })
    expect(screen.queryByRole('button', { name: 'Close' })).toBe(null)

    // showCross and hideCross say whether closing is allowed, not to draw a cross
    send(frame, { type: 'intent-i1:showCross' })
    expect(screen.queryByRole('button', { name: 'Close' })).toBe(null)
    send(frame, { type: 'intent-i1:hideCross' })
    // The focus outside the frame, where Escape reaches Mail
    const dialog = screen.getByRole('dialog', { name: 'Twake Drive' })
    act(() => {
      dialog.focus()
    })
    await userEvent.keyboard('{Escape}')
    expect(dialog).toBeVisible()
    send(frame, { type: 'intent-i1:showCross' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Twake Drive' })).toBe(null)
    })
  })

  it('sizes the box of the frame as the picker asks', async () => {
    renderButton()
    const frame = await openPicker()
    send(frame, { type: 'intent-i1:ready' })
    send(frame, { type: 'intent-i1:readyToUse' })

    send(frame, {
      type: 'intent-i1:resize',
      dimensions: { width: 640, height: 480 }
    })
    // On the box of the frame, which sizes the dialog
    expect(frame.parentElement).toHaveStyle({
      width: '640px',
      height: '480px'
    })
  })

  it('stops listening and drops the frame on close and on unmount', async () => {
    const addListener = vi.spyOn(window, 'addEventListener')
    const removeListener = vi.spyOn(window, 'removeEventListener')
    const { onLinks, unmount } = renderButton()
    const pick = {
      type: 'intent-i1:done',
      document: [
        { id: 'f1', name: 'plan.pdf', sharingLink: `${PICKER}/public?s=x` }
      ]
    }
    const listeners = (): unknown[] =>
      addListener.mock.calls
        .filter(([type]) => type === 'message')
        .map(([, listener]) => listener)
    const removed = (listener: unknown): boolean =>
      removeListener.mock.calls.some(
        ([type, candidate]) => type === 'message' && candidate === listener
      )

    // Closed by the user: the listener goes with the frame
    let frame = await openPicker()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
    expect(frame).not.toBeInTheDocument()
    expect(listeners()).toHaveLength(1)
    expect(removed(listeners()[0])).toBe(true)
    send(frame, pick)
    expect(onLinks).not.toHaveBeenCalled()

    // Unmounted while open (the composer closes)
    frame = await openPicker()
    expect(listeners()).toHaveLength(2)
    unmount()
    expect(frame).not.toBeInTheDocument()
    expect(removed(listeners()[1])).toBe(true)
    send(frame, pick)
    expect(onLinks).not.toHaveBeenCalled()
    addListener.mockRestore()
    removeListener.mockRestore()
  })

  it('gives the files shared by link and closes', async () => {
    const { onLinks } = renderButton()
    const frame = await openPicker()
    send(frame, { type: 'intent-i1:ready' })
    send(frame, {
      type: 'intent-i1:done',
      document: [
        {
          id: 'f1',
          name: 'plan.pdf',
          sharingLink: `${PICKER}/public?sharecode=x`
        }
      ]
    })

    await waitFor(() => {
      expect(onLinks).toHaveBeenCalledWith([
        expect.objectContaining({
          name: 'plan.pdf',
          sharingLink: `${PICKER}/public?sharecode=x`
        })
      ])
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
  })

  it('downloads the files to attach', async () => {
    const { onAttach } = renderButton()
    const frame = await openPicker()
    send(frame, { type: 'intent-i1:ready' })
    send(frame, {
      type: 'intent-i1:done',
      document: [
        {
          id: 'f2',
          name: 'notes.txt',
          size: 5,
          mimeType: 'text/plain',
          downloadLink: `${DRIVE}/files/downloads/s3cr3t/notes.txt`
        }
      ]
    })

    await waitFor(() => {
      expect(onAttach).toHaveBeenCalledTimes(1)
    })
    const [files] = onAttach.mock.calls[0] as [File[]]
    expect(files.map(file => [file.name, file.type, file.size])).toEqual([
      ['notes.txt', 'text/plain', 5]
    ])
  })

  it('closes without a file when Drive cancels', async () => {
    const { onLinks, onAttach } = renderButton()
    const frame = await openPicker()
    send(frame, { type: 'intent-i1:ready' })
    send(frame, { type: 'intent-i1:cancel' })

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
    expect(onLinks).not.toHaveBeenCalled()
    expect(onAttach).not.toHaveBeenCalled()
  })

  it('says when Drive fails, and tries again', async () => {
    renderButton()
    const frame = await openPicker()
    send(frame, { type: 'intent-i1:ready' })
    send(frame, {
      type: 'intent-i1:error',
      error: { name: 'Error', message: 'Drive failed' }
    })

    expect(
      await screen.findByText('Twake Drive could not be opened.')
    ).toBeVisible()
    expect(frame).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByTitle('Twake Drive file picker')).toBeVisible()
    expect(callsTo('/intents')).toHaveLength(2)
  })

  it('says when Drive cannot be opened, and tries again', async () => {
    refusesIntent = true
    renderButton()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Attach from Drive' })
    )

    expect(
      await screen.findByText('Twake Drive could not be opened.')
    ).toBeVisible()
    refusesIntent = false
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByTitle('Twake Drive file picker')).toBeVisible()
    expect(callsTo('/intents')).toHaveLength(2)
  })

  it('is offered inside an iframe of the Workplace too', async () => {
    mockIsInIframe.mockReturnValue(true)
    renderButton()

    expect(await openPicker()).toHaveAttribute(
      'src',
      `${PICKER}/#/intents?intent=i1`
    )
  })

  it('is not offered when the Workplace refuses the token exchange', async () => {
    refusesExchange = true
    renderButton()

    await waitFor(() => {
      expect(callsTo('/auth/token_exchange')).toHaveLength(1)
    })
    expect(screen.queryByRole('button', { name: 'Attach from Drive' })).toBe(
      null
    )
    expect(callsTo('/apps/')).toHaveLength(0)
  })

  it('is not offered without Drive on the Workplace', async () => {
    hasDrive = false
    renderButton()

    await waitFor(() => {
      expect(callsTo('/apps/')).toHaveLength(1)
    })
    expect(screen.queryByRole('button', { name: 'Attach from Drive' })).toBe(
      null
    )
  })

  it('is not offered without TDRIVE_ENABLED, and asks no apps', async () => {
    renderButton({ isEnabled: false })

    await waitFor(() => {
      expect(callsTo('/auth/token_exchange')).toHaveLength(1)
    })
    expect(screen.queryByRole('button', { name: 'Attach from Drive' })).toBe(
      null
    )
    expect(callsTo('/apps/')).toHaveLength(0)
  })

  it('is not offered in basic mode, and calls no Workplace', async () => {
    renderButton({ authService: makeFakeBasicAuthService() })

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Attach from Drive' })).toBe(
        null
      )
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('hears the picker when its dialog shows on the overlay of TwakeSpace', async () => {
    // Another document, as the overlay frame TwakeSpace puts over its page
    const host = document.createElement('iframe')
    document.body.append(host)
    const overlayWindow = host.contentWindow
    const overlayBody = host.contentDocument?.body
    if (!overlayWindow || !overlayBody) throw new Error('No overlay document')
    const { unmount } = renderButton({
      overlay: {
        getStatus: () => 'connected',
        getBody: () => overlayBody,
        subscribe: () => () => undefined
      }
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'Attach from Drive' })
    )
    const frame = await within(overlayBody).findByTitle(
      'Twake Drive file picker'
    )
    // SAFETY: found by its title, the iframe of the picker
    const picker = (frame as HTMLIFrameElement).contentWindow
    if (picker === null) throw new Error('No window in the frame')
    const postMessage = vi.spyOn(picker, 'postMessage')

    // The picker posts to its parent: the overlay's window
    act(() => {
      overlayWindow.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'intent-i1:ready' },
          origin: PICKER,
          source: picker
        })
      )
    })

    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ multiple: true }),
      PICKER
    )
    unmount()
    host.remove()
  })
})
