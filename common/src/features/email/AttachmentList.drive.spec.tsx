import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi
} from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { EmailBodyPart } from '@linagora/jmap-client-ts'

import { resolveConfig, type AppConfig } from '@common/config/config'
import { PlatformProvider } from '@common/features/platform/PlatformProvider'
import {
  FAKE_ACCOUNT_ID,
  makeBodyPart,
  makeEmail,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { makeFakeOidcAuthService } from '@common/testing/makeFakeAuthService'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { AttachmentList } from './AttachmentList'

vi.mock('cozy-external-bridge', () => ({
  CozyBridge: vi.fn(function () {
    return { isInIframe: () => false }
  })
}))

vi.setConfig({ testTimeout: 15_000 })

const WORKPLACE = 'https://alice.twake.example.com'
const DRIVE = 'https://alice-drive.twake.example.com'
const BLOB_ACCESS = 'com:linagora:params:jmap:unauthenticated:blob:access'
const ENDPOINT =
  'https://jmap.example.com/unauthenticatedDownload/{accountId}/{blobId}?token={token}'

function makeConfig(
  isSaveToDriveEnabled: boolean,
  isDriveViewerEnabled: boolean
): AppConfig {
  const result = resolveConfig(
    {
      SERVER_URL: 'https://jmap.example.com',
      AUTH_MODE: 'basic',
      WORKPLACE_FQDN_FALLBACK: '{localpart}.twake.example.com',
      TDRIVE_ENABLED: true,
      SAVE_TO_DRIVE_ENABLED: isSaveToDriveEnabled,
      DRIVE_VIEWER_ENABLED: isDriveViewerEnabled
    },
    'https://mail.example.com'
  )
  if (!result.ok) throw new Error('Invalid configuration')
  return result.value
}

function urlOf(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' }
  })
}

const fetchMock =
  vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>()
const originalFetch = globalThis.fetch
let intentCount = 0
const intentActions: string[] = []
/** Drive never answers the creation of an intent */
let hangsIntents = false
/** The LOOKUP intents of the list, apart from the others: `l1`, `l2`… */
const lookups: string[] = []

/** The Workplace of Alice, with Drive, answering the intents of the list */
beforeEach(() => {
  intentCount = 0
  intentActions.length = 0
  hangsIntents = false
  lookups.length = 0
  fetchMock.mockReset()
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input)
    if (url === `${WORKPLACE}/auth/token_exchange`) {
      return Promise.resolve(
        json({
          access_token: 'drive-token',
          refresh_token: 'drive-refresh',
          client_id: 'client',
          client_secret: 'secret'
        })
      )
    }
    if (url === `${WORKPLACE}/settings/flags`) {
      return Promise.resolve(json({ data: { attributes: {} } }))
    }
    if (url === `${WORKPLACE}/apps/`) {
      return Promise.resolve(
        json({
          data: ['home', 'drive'].map(slug => ({
            id: `io.cozy.apps/${slug}`,
            type: 'io.cozy.apps',
            attributes: { slug, name: slug, state: 'ready' },
            links: { related: `https://alice-${slug}.twake.example.com/` }
          }))
        })
      )
    }
    if (url === `${WORKPLACE}/intents`) {
      const body: unknown = JSON.parse(
        typeof init?.body === 'string' ? init.body : 'null'
      )
      const action = (body as { data: { attributes: { action: string } } }).data
        .attributes.action
      let id: string
      if (action === 'LOOKUP') {
        id = `l${lookups.length + 1}`
        lookups.push(id)
      } else {
        intentActions.push(action)
        if (hangsIntents) return new Promise<Response>(() => undefined)
        intentCount += 1
        id = `i${intentCount}`
      }
      return Promise.resolve(
        json({
          data: {
            id,
            type: 'io.cozy.intents',
            attributes: {
              action,
              type: 'io.cozy.files',
              services: [
                { slug: 'drive', href: `${DRIVE}/#/intents?intent=${id}` }
              ]
            }
          }
        })
      )
    }
    return Promise.reject(new Error(`Unexpected ${url}`))
  })
  globalThis.fetch = fetchMock
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

afterAll(() => {
  globalThis.fetch = originalFetch
})

async function frameOf(intentId: string): Promise<HTMLIFrameElement> {
  return waitFor(() => {
    const frame = document.querySelector<HTMLIFrameElement>(
      `iframe[src="${DRIVE}/#/intents?intent=${intentId}"]`
    )
    if (frame === null) throw new Error(`No frame for ${intentId}`)
    return frame
  })
}

function send(frame: HTMLIFrameElement, data: unknown): void {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        origin: DRIVE,
        source: frame.contentWindow
      })
    )
  })
}

/** Says ready, and returns what Mail sends the frame then */
function ready(frame: HTMLIFrameElement, intentId: string): MockInstance {
  const drive = frame.contentWindow
  if (drive === null) throw new Error('No window in the frame')
  const postMessage = vi.spyOn(drive, 'postMessage')
  send(frame, { type: `intent-${intentId}:ready` })
  return postMessage
}

const REPORT = makeBodyPart({
  disposition: 'attachment',
  blobId: 'b1',
  name: 'report.pdf',
  type: 'application/pdf',
  size: 1044
})
const PHOTO = makeBodyPart({
  disposition: 'attachment',
  blobId: 'b2',
  name: 'photo.png',
  type: 'image/png',
  size: 2048
})

function renderList(
  attachments: EmailBodyPart[],
  hasBlobAccess = true,
  refusesTokens = false,
  emailId: string | null = 'e1',
  isSaveToDriveEnabled = true,
  isSavedToDrive = false,
  isDriveViewerEnabled = false
): { tokens: string[]; server: FakeJmapServer } {
  const server = makeFakeJmapServer({
    emails: [makeEmail({ id: 'e1' })],
    capabilities: hasBlobAccess
      ? { [BLOB_ACCESS]: { endpoint: ENDPOINT, tokenTtlInSeconds: 300 } }
      : {}
  })
  const tokens: string[] = []
  server.handlers.set('UnauthenticatedBlobAccess/set', args => {
    const [blobId = ''] = Object.keys(args.create as Record<string, unknown>)
    tokens.push(blobId)
    if (refusesTokens) {
      return {
        accountId: FAKE_ACCOUNT_ID,
        notCreated: { [blobId]: { type: 'notFound' } }
      }
    }
    return {
      accountId: FAKE_ACCOUNT_ID,
      created: {
        [blobId]: {
          token: `tok-${blobId}`,
          validUntil: '2026-11-26T12:05:00Z'
        }
      }
    }
  })
  renderWithProviders(
    <PlatformProvider>
      <AttachmentList
        attachments={attachments}
        emailId={emailId ?? undefined}
        isSavedToDrive={isSavedToDrive}
      />
    </PlatformProvider>,
    {
      withJmapSession: true,
      jmapServer: server,
      config: makeConfig(isSaveToDriveEnabled, isDriveViewerEnabled),
      authService: makeFakeOidcAuthService({
        status: 'authenticated',
        user: {
          email: 'alice@example.com',
          name: 'Alice',
          workplaceFqdn: null
        }
      })
    }
  )
  return { tokens, server }
}

/** The list of an email that has the `savedtodrive` keyword */
function renderSavedList(attachments: EmailBodyPart[]): void {
  renderList(attachments, true, false, 'e1', true, true)
}

async function expectToast(text: string): Promise<void> {
  await waitFor(() => {
    expect(screen.getByTestId('toast')).toHaveTextContent(text)
  })
}

function downloadUrl(blobId: string): string {
  return `https://jmap.example.com/unauthenticatedDownload/${FAKE_ACCOUNT_ID}/${blobId}?token=tok-${blobId}`
}

// At rest a chip shows its save action only to the pointer or the focus.
// jsdom cannot hover, and does not focus an element that only :focus-within
// shows: the chips show it at all times, as on a screen without hover
const saveAlwaysShown = document.createElement('style')
saveAlwaysShown.textContent =
  '.AttachmentCard-saveIdle { display: inline-flex !important; }'
document.head.append(saveAlwaysShown)

async function findSaveButton(file: string): Promise<HTMLElement> {
  return screen.findByRole('button', { name: `Save to my Drive ${file}` })
}

describe('AttachmentList, save to Drive', () => {
  it('saves a file from a download token, then organizes it in Drive', async () => {
    const { tokens } = renderList([REPORT])
    const save = await findSaveButton('report.pdf')

    await userEvent.click(save)

    const upload = await frameOf('i1')
    expect(intentActions).toEqual(['UPLOAD'])
    expect(tokens).toEqual(['b1'])
    expect(ready(upload, 'i1')).toHaveBeenCalledWith(
      {
        url: downloadUrl('b1'),
        folderId: 'io.cozy.apps/mail',
        name: 'report.pdf',
        reference: {
          type: 'io.cozy.mails.attachments',
          id: `${FAKE_ACCOUNT_ID}:e1:b1`
        }
      },
      DRIVE
    )
    expect(
      screen.getByRole('button', { name: 'Saving to Drive… report.pdf' })
    ).toHaveFocus()

    send(upload, {
      type: 'intent-i1:done',
      document: {
        _id: 'file-1',
        name: 'report.pdf',
        dir_id: 'dir-mail',
        size: '1044'
      }
    })

    await expectToast('“report.pdf” saved to your Drive')
    expect(
      screen.getByRole('button', { name: 'See in Drive report.pdf' })
    ).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Organize' }))
    const moveFrame = await frameOf('i2')
    expect(intentActions).toEqual(['UPLOAD', 'MOVE'])
    expect(
      await screen.findByRole('dialog', { name: 'Twake Drive' })
    ).toBeVisible()
    expect(ready(moveFrame, 'i2')).toHaveBeenCalledWith(
      {
        fileIds: ['file-1'],
        defaultDirId: 'dir-mail',
        tabs: ['drive'],
        theme: { type: 'light' },
        confirmLabel: 'Save to'
      },
      DRIVE
    )

    send(moveFrame, {
      type: 'intent-i2:done',
      document: [
        { _id: 'file-1', name: 'report.pdf', path: '/Invoices/report.pdf' }
      ]
    })

    await expectToast('Moved to /Invoices/report.pdf')
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Twake Drive' })).toBe(null)
    })
    expect(
      screen.getByRole('button', { name: 'See in Drive report.pdf' })
    ).toHaveFocus()
  })

  it('leaves the only close button to Drive while organizing, and closes only when Drive allows it', async () => {
    renderList([REPORT])
    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')
    send(upload, {
      type: 'intent-i1:done',
      document: {
        _id: 'file-1',
        name: 'report.pdf',
        dir_id: 'dir-mail',
        size: '1044'
      }
    })
    await expectToast('“report.pdf” saved to your Drive')

    await userEvent.click(screen.getByRole('button', { name: 'Organize' }))
    const moveFrame = await frameOf('i2')
    const dialog = await screen.findByTestId('drive-move-dialog')
    ready(moveFrame, 'i2')
    send(moveFrame, { type: 'intent-i2:readyToUse' })
    send(moveFrame, { type: 'intent-i2:showCross' })
    expect(within(dialog).queryByRole('button', { name: 'Close' })).toBe(null)

    // Drive is moving the file
    send(moveFrame, { type: 'intent-i2:hideCross' })
    // The focus outside the frame, where Escape reaches Mail
    act(() => {
      within(dialog).getByRole('dialog').focus()
    })
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Twake Drive' })).toBeVisible()

    send(moveFrame, { type: 'intent-i2:showCross' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByTestId('drive-move-dialog')).toBe(null)
    })
  })

  it('does not take a file of another size as saved', async () => {
    renderList([REPORT])
    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')

    // A stack without SourceURL stores an empty file
    send(upload, {
      type: 'intent-i1:done',
      document: { _id: 'file-1', name: 'report.pdf', dir_id: 'd', size: '0' }
    })

    await expectToast(
      'Could not confirm that the file was saved. Check your Drive before trying again.'
    )
    expect(
      screen.getByRole('button', { name: 'Save to my Drive report.pdf' })
    ).toBeVisible()
  })

  it('saves all the files one after the other, each with its own token', async () => {
    const { tokens } = renderList([REPORT, PHOTO])

    await userEvent.click(
      await screen.findByRole('button', { name: 'Save all to Drive' })
    )

    const first = await frameOf('i1')
    ready(first, 'i1')
    expect(intentActions).toEqual(['UPLOAD'])
    send(first, {
      type: 'intent-i1:done',
      document: { _id: 'f1', name: 'report.pdf', dir_id: 'd', size: 1044 }
    })
    const second = await frameOf('i2')
    expect(ready(second, 'i2')).toHaveBeenCalledWith(
      {
        url: downloadUrl('b2'),
        folderId: 'io.cozy.apps/mail',
        name: 'photo.png',
        reference: {
          type: 'io.cozy.mails.attachments',
          id: `${FAKE_ACCOUNT_ID}:e1:b2`
        }
      },
      DRIVE
    )
    send(second, {
      type: 'intent-i2:done',
      document: { _id: 'f2', name: 'photo.png', dir_id: 'd', size: 2048 }
    })

    await expectToast('2 files saved to your Drive')
    expect(tokens).toEqual(['b1', 'b2'])
    expect(
      screen.getByRole('button', { name: 'See in Drive photo.png' })
    ).toBeVisible()
  })

  it('offers no save without download tokens on the mail server', async () => {
    renderList([REPORT], false)

    await screen.findByRole('button', { name: 'Download report.pdf' })
    // The platform client gets ready meanwhile
    await waitFor(() => {
      expect(fetchMock.mock.calls.map(([input]) => urlOf(input))).toContain(
        `${WORKPLACE}/apps/`
      )
    })
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })
    expect(
      screen.queryByRole('button', { name: /Save to my Drive/, hidden: true })
    ).toBe(null)
    // Nothing to show: Drive is not asked either
    expect(lookups).toEqual([])
  })

  it('offers no save without SAVE_TO_DRIVE_ENABLED', async () => {
    renderList([REPORT, PHOTO], true, false, 'e1', false)

    await screen.findByRole('button', { name: 'Download report.pdf' })
    // Drive is there for the composer all the same
    await waitFor(() => {
      expect(fetchMock.mock.calls.map(([input]) => urlOf(input))).toContain(
        `${WORKPLACE}/apps/`
      )
    })
    expect(
      screen.queryByRole('button', { name: /Save to my Drive/, hidden: true })
    ).toBe(null)
    expect(screen.queryByRole('button', { name: 'Save all to Drive' })).toBe(
      null
    )
    expect(lookups).toEqual([])
  })

  it('opens a saved file in Drive', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    renderList([REPORT])
    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')
    send(upload, {
      type: 'intent-i1:done',
      document: { _id: 'file-1', name: 'report.pdf', dir_id: 'd', size: 1044 }
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'See in Drive report.pdf' })
    )

    await waitFor(() => {
      expect(open).toHaveBeenCalledWith(
        `${DRIVE}/#/file/file-1`,
        '_blank',
        'noopener,noreferrer'
      )
    })
  })

  it('tells the file was not saved when the mail server refuses a token', async () => {
    renderList([REPORT], true, true)

    await userEvent.click(await findSaveButton('report.pdf'))

    await expectToast(
      'Could not confirm that the file was saved. Check your Drive before trying again.'
    )
    expect(intentActions).toEqual([])
    expect(
      screen.getByRole('button', { name: 'Save to my Drive report.pdf' })
    ).toBeVisible()
  })

  it('tells the file was not saved when Drive answers an error', async () => {
    renderList([REPORT])
    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')

    send(upload, {
      type: 'intent-i1:error',
      error: { message: 'Quota exceeded' }
    })

    await expectToast(
      'Could not confirm that the file was saved. Check your Drive before trying again.'
    )
    expect(
      screen.getByRole('button', { name: 'Save to my Drive report.pdf' })
    ).toBeVisible()
  })

  it('gives up on a Drive that never answers, and frees the button', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    hangsIntents = true
    renderList([REPORT])
    await userEvent.click(await findSaveButton('report.pdf'))
    await waitFor(() => {
      expect(intentActions).toEqual(['UPLOAD'])
    })
    expect(
      screen.getByRole('button', { name: 'Saving to Drive… report.pdf' })
    ).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(20_000)
    })

    await expectToast(
      'Could not confirm that the file was saved. Check your Drive before trying again.'
    )
    expect(
      screen.getByRole('button', { name: 'Save to my Drive report.pdf' })
    ).toBeVisible()
  })

  it('opens a saved file in the Drive viewer, in Mail, with DRIVE_VIEWER_ENABLED', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    renderList([REPORT], true, false, 'e1', true, true, true)
    const lookup = await frameOf('l1')
    ready(lookup, 'l1')
    send(lookup, {
      type: 'intent-l1:done',
      document: {
        files: { [`${FAKE_ACCOUNT_ID}:e1:b1`]: { fileId: 'file-9' } }
      }
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'See in Drive report.pdf' })
    )

    const viewer = await frameOf('i1')
    expect(intentActions).toEqual(['OPEN'])
    expect(ready(viewer, 'i1')).toHaveBeenCalledWith({ id: 'file-9' }, DRIVE)
    const dialog = screen.getByTestId('drive-viewer-dialog')
    expect(dialog).toBeVisible()
    // Until Drive is ready, the only way out
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeVisible()
    expect(open).not.toHaveBeenCalled()

    // Then Drive's back button, and Mail's close button floating over the
    // frame: Drive's error page and its Office editor have no way out
    send(viewer, { type: 'intent-i1:readyToUse' })
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeVisible()

    // Drive ends the intent when its viewer closes
    send(viewer, { type: 'intent-i1:done' })
    await waitFor(() => {
      expect(screen.queryByTestId('drive-viewer-dialog')).toBe(null)
    })
  })

  it('closes the Drive viewer from Mail when Drive shows an error once ready', async () => {
    renderList([REPORT], true, false, 'e1', true, true, true)
    const lookup = await frameOf('l1')
    ready(lookup, 'l1')
    send(lookup, {
      type: 'intent-l1:done',
      document: {
        files: { [`${FAKE_ACCOUNT_ID}:e1:b1`]: { fileId: 'file-9' } }
      }
    })
    await userEvent.click(
      await screen.findByRole('button', { name: 'See in Drive report.pdf' })
    )
    const viewer = await frameOf('i1')
    ready(viewer, 'i1')

    // A file gone from Drive: ready, then its error page, with no button
    send(viewer, { type: 'intent-i1:readyToUse' })
    const dialog = screen.getByTestId('drive-viewer-dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))

    await waitFor(() => {
      expect(screen.queryByTestId('drive-viewer-dialog')).toBe(null)
    })
  })

  it('keeps a close button when the Drive viewer fails', async () => {
    renderList([REPORT], true, false, 'e1', true, true, true)
    const lookup = await frameOf('l1')
    ready(lookup, 'l1')
    send(lookup, {
      type: 'intent-l1:done',
      document: {
        files: { [`${FAKE_ACCOUNT_ID}:e1:b1`]: { fileId: 'file-9' } }
      }
    })
    await userEvent.click(
      await screen.findByRole('button', { name: 'See in Drive report.pdf' })
    )
    const viewer = await frameOf('i1')
    ready(viewer, 'i1')

    send(viewer, { type: 'intent-i1:error', error: { message: 'Not found' } })

    const dialog = await screen.findByTestId('drive-viewer-dialog')
    expect(
      await within(dialog).findByText('Twake Drive could not be opened.')
    ).toBeVisible()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(screen.queryByTestId('drive-viewer-dialog')).toBe(null)
    })
  })

  it('asks Drive in one intent which attachments are saved', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    renderSavedList([REPORT, PHOTO])

    const lookup = await frameOf('l1')
    expect(ready(lookup, 'l1')).toHaveBeenCalledWith(
      {
        references: ['b1', 'b2'].map(blobId => ({
          type: 'io.cozy.mails.attachments',
          id: `${FAKE_ACCOUNT_ID}:e1:${blobId}`
        }))
      },
      DRIVE
    )
    send(lookup, {
      type: 'intent-l1:done',
      document: {
        files: {
          [`${FAKE_ACCOUNT_ID}:e1:b1`]: { fileId: 'file-9' },
          [`${FAKE_ACCOUNT_ID}:e1:b2`]: null
        }
      }
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'See in Drive report.pdf' })
    )
    await waitFor(() => {
      expect(open).toHaveBeenCalledWith(
        `${DRIVE}/#/file/file-9`,
        '_blank',
        'noopener,noreferrer'
      )
    })
    expect(await findSaveButton('photo.png')).toBeVisible()
    expect(lookups).toEqual(['l1'])
    expect(intentActions).toEqual([])
  })

  it('offers to save, and saves, when Drive cannot tell', async () => {
    renderSavedList([REPORT])
    const lookup = await frameOf('l1')
    ready(lookup, 'l1')
    send(lookup, { type: 'intent-l1:error', error: { message: 'Oops' } })

    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')
    send(upload, {
      type: 'intent-i1:done',
      document: { _id: 'file-1', name: 'report.pdf', dir_id: 'd', size: 1044 }
    })

    expect(
      await screen.findByRole('button', { name: 'See in Drive report.pdf' })
    ).toBeVisible()
  })

  it('keeps a file saved while Drive is still looking', async () => {
    renderSavedList([REPORT])
    const lookup = await frameOf('l1')

    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')
    send(upload, {
      type: 'intent-i1:done',
      document: { _id: 'file-1', name: 'report.pdf', dir_id: 'd', size: 1044 }
    })
    await screen.findByRole('button', { name: 'See in Drive report.pdf' })
    // Drive looked before the file was stored: the save cut that lookup, so
    // its answer, which misses the file, never comes
    expect(lookup.isConnected).toBe(false)
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    expect(
      screen.getByRole('button', { name: 'See in Drive report.pdf' })
    ).toBeVisible()
  })

  it('asks Drive again for the other attachments once a save cut its lookup', async () => {
    renderSavedList([REPORT, PHOTO])
    await frameOf('l1')

    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')
    send(upload, {
      type: 'intent-i1:done',
      document: { _id: 'file-1', name: 'report.pdf', dir_id: 'd', size: 1044 }
    })
    await screen.findByRole('button', { name: 'See in Drive report.pdf' })

    const again = await frameOf('l2')
    ready(again, 'l2')
    send(again, {
      type: 'intent-l2:done',
      document: {
        files: {
          [`${FAKE_ACCOUNT_ID}:e1:b1`]: { fileId: 'file-1' },
          [`${FAKE_ACCOUNT_ID}:e1:b2`]: { fileId: 'file-7' }
        }
      }
    })

    expect(
      await screen.findByRole('button', { name: 'See in Drive photo.png' })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'See in Drive report.pdf' })
    ).toBeVisible()
  })

  it('asks Drive nothing for an email without the savedtodrive keyword', async () => {
    renderList([REPORT, PHOTO])

    await findSaveButton('report.pdf')
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    expect(lookups).toEqual([])
    expect(fetchMock).not.toHaveBeenCalledWith(
      `${WORKPLACE}/intents`,
      expect.anything()
    )
  })

  it('puts the savedtodrive keyword on the email once a file is saved', async () => {
    const { server } = renderList([REPORT])
    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')
    send(upload, {
      type: 'intent-i1:done',
      document: { _id: 'file-1', name: 'report.pdf', dir_id: 'd', size: 1044 }
    })

    await waitFor(() => {
      expect(server.emails.find(email => email.id === 'e1')?.keywords).toEqual({
        savedtodrive: true
      })
    })
    expect(
      screen.getByRole('button', { name: 'See in Drive report.pdf' })
    ).toBeVisible()
    expect(lookups).toEqual([])
  })

  it('does not mark the email when no file was saved', async () => {
    const { server } = renderList([REPORT])
    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')
    ready(upload, 'i1')
    send(upload, { type: 'intent-i1:error', error: { message: 'Oops' } })

    await expectToast('Could not confirm that the file was saved')
    expect(server.emails.find(email => email.id === 'e1')?.keywords).toEqual({})
  })

  it('saves the attachment of no email without a reference', async () => {
    renderList([REPORT], true, false, null)

    await userEvent.click(await findSaveButton('report.pdf'))
    const upload = await frameOf('i1')

    expect(ready(upload, 'i1')).toHaveBeenCalledWith(
      {
        url: downloadUrl('b1'),
        folderId: 'io.cozy.apps/mail',
        name: 'report.pdf'
      },
      DRIVE
    )
    send(upload, {
      type: 'intent-i1:done',
      document: { _id: 'file-1', name: 'report.pdf', dir_id: 'd', size: 1044 }
    })
    expect(
      await screen.findByRole('button', { name: 'See in Drive report.pdf' })
    ).toBeVisible()
    expect(lookups).toEqual([])
  })
})
