import { useColorScheme } from '@linagora/twake-mui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAppConfig } from '@common/config/AppConfigProvider'
import {
  fetchBlobDownloadUrl,
  getBlobAccessEndpoint
} from '@common/features/drive/blobDownloadUrl'
import {
  driveKeys,
  makeAttachmentReference,
  savedAttachmentsQueryOptions,
  type SavedAttachments
} from '@common/features/drive/queries'
import {
  readMovedFiles,
  saveUrlToDrive,
  settleWithin,
  type SavedDriveFile
} from '@common/features/drive/saveToDrive'
import {
  DRIVE_READY_TIMEOUT_MS,
  useDriveIntentDialog,
  useDriveSdk,
  type DriveIntentDialog
} from '@common/features/drive/useDrivePicker'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { SAVED_TO_DRIVE } from './keywords'
import { emailKeys, type EmailDetail } from './queries'

/** An attachment to save: its blob, the name Drive gives it, its bytes */
export interface DriveSaveRequest {
  blobId: string
  name: string
  size: number
}

export type DriveSaveStatus = 'idle' | 'saving' | 'saved'

export interface SaveToDrive {
  /**
   * `SAVE_TO_DRIVE_ENABLED`, Drive is there and the mail server gives
   * download tokens
   */
  isAvailable: boolean
  statusOf: (blobId: string) => DriveSaveStatus
  /** Saves the files not saved yet, one after the other */
  save: (files: readonly DriveSaveRequest[]) => void
  /**
   * Opens the saved file in the Drive viewer, in `viewer`
   * (`DRIVE_VIEWER_ENABLED`), or else in Drive in a new tab
   */
  openSaved: (blobId: string) => void
  /** The Drive viewer: the OPEN intent of Drive, in a dialog */
  viewer: DriveIntentDialog
  /** Gets the hidden box the frames of the uploads go in */
  frameContainerRef: (element: HTMLElement | null) => void
  /** "Organize": the MOVE intent of Drive, in a dialog */
  move: DriveIntentDialog
  /** Opens "Organize" again, after Drive failed to open */
  retryOrganize: () => void
  /** Where the focus goes back once "Organize" is closed */
  restoreFocus: () => void
}

/**
 * "Save to my Drive" for the attachments of an email: a short-lived
 * download token from the mail server, then the UPLOAD intent of Drive
 * from that URL into the Mail folder, so the bytes go from server to
 * server. A toast tells it, with "Organize" opening the MOVE intent.
 * Drive references the file from the attachment and tells, through its
 * LOOKUP intent, which attachments are saved: in every client, until the
 * file is gone or in the trash. A saved file is not sent again. The email
 * then gets the `savedtodrive` keyword, and Drive is asked only for
 * the emails that carry it: opening any other email loads no Drive frame.
 */
export function useSaveToDrive(
  /** The email of the attachments, null when they belong to none */
  emailId: string | null,
  /** The blobs of the attachments that can be saved */
  blobIds: readonly string[],
  /** The email has the `savedtodrive` keyword */
  isSavedToDrive: boolean
): SaveToDrive {
  const { t } = useI18n()
  const { notify } = useNotify()
  const client = useJmapClient()
  const { session, accountId } = useJmapSession()
  const config = useAppConfig()
  const isEnabled = config?.saveToDriveEnabled === true
  const isViewerEnabled = config?.driveViewerEnabled === true
  const driveSdk = useDriveSdk()
  const sdk = isEnabled ? driveSdk : null
  const { colorScheme = 'light' } = useColorScheme()
  const endpoint = getBlobAccessEndpoint(session, accountId)
  const move = useDriveIntentDialog(sdk, t('email.drive.moveFrameTitle'))
  const viewer = useDriveIntentDialog(sdk, t('composer.drive.title'))
  const { open: openViewer } = viewer
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set())
  const queryClient = useQueryClient()
  const [container, setContainer] = useState<HTMLElement | null>(null)
  // Without an email the attachment has no reference: saved files stay known for the view only
  const emailKey = emailId ?? ''
  const savedQuery = useQuery({
    ...savedAttachmentsQueryOptions(
      sdk,
      container,
      t('composer.drive.title'),
      accountId,
      emailKey,
      blobIds
    ),
    enabled:
      sdk !== null &&
      endpoint !== null &&
      container !== null &&
      emailId !== null &&
      isSavedToDrive &&
      blobIds.length > 0
  })
  const saved = useMemo(
    () => new Map(Object.entries(savedQuery.data ?? {})),
    [savedQuery.data]
  )
  const queueRef = useRef<DriveSaveRequest[]>([])
  const isRunningRef = useRef(false)
  const abortRef = useRef(new AbortController())
  const openerRef = useRef<HTMLElement | null>(null)
  const organizedRef = useRef<readonly SavedDriveFile[]>([])

  useEffect(() => {
    const controller = new AbortController()
    abortRef.current = controller
    // shortcut: a file under way when the view goes may still land in
    // Drive, untold; tell it in a global toast if users miss it
    return () => {
      controller.abort()
    }
  }, [])

  const isAvailable = sdk !== null && endpoint !== null

  const organize = useCallback(
    (files: readonly SavedDriveFile[]): void => {
      const [first] = files
      if (first === undefined) return
      organizedRef.current = files
      move.open({
        action: 'MOVE',
        data: {
          fileIds: files.map(file => file.id),
          defaultDirId: first.dirId,
          // A move to a shared drive may give the file a new id
          tabs: ['drive'],
          theme: { type: colorScheme === 'dark' ? 'dark' : 'light' },
          confirmLabel: t('email.drive.saveTo')
        },
        onDocument: document => {
          const [moved] = readMovedFiles(document)
          if (moved !== undefined) {
            notify({
              message: t('email.drive.movedTo', { path: moved.path }),
              severity: 'success'
            })
          }
        }
      })
    },
    [move, colorScheme, notify, t]
  )

  // Without the keyword, the saved files of the email stay unknown once it
  // is closed: Drive is not asked
  const markDriveAttachment = useCallback(
    (id: string): void => {
      queryClient.setQueryData<EmailDetail | null>(
        emailKeys.detail(accountId, id),
        current =>
          current
            ? {
                ...current,
                keywords: { ...current.keywords, [SAVED_TO_DRIVE]: true }
              }
            : current
      )
      client
        .call('Email/set', {
          accountId,
          update: { [id]: { [`keywords/${SAVED_TO_DRIVE}`]: true } }
        })
        .then(result => {
          if (result.updated?.[id] === undefined) {
            console.warn(
              '[drive] The email was not marked as having files in Drive',
              result.notUpdated?.[id]
            )
          }
        })
        .catch((error: unknown) => {
          console.warn(
            '[drive] The email was not marked as having files in Drive',
            error
          )
        })
    },
    [client, accountId, queryClient]
  )

  const run = useCallback(async (): Promise<void> => {
    if (sdk === null || endpoint === null || container === null) return
    const signal = abortRef.current.signal
    // Read again after each wait: the view may go meanwhile
    const isAborted = (): boolean => signal.aborted
    const stored: SavedDriveFile[] = []
    let failedCount = 0
    const savedKey = driveKeys.savedAttachments(accountId, emailKey)
    let hasCutLookup = false
    for (
      let file = queueRef.current.shift();
      file !== undefined;
      file = queueRef.current.shift()
    ) {
      if (isAborted()) return
      const { blobId } = file
      // A new token for a blob ends the previous one: asked just before use
      const url = await settleWithin(
        fetchBlobDownloadUrl(client, endpoint, accountId, blobId),
        signal,
        DRIVE_READY_TIMEOUT_MS
      ).catch((error: unknown) => {
        console.warn('[drive] No download token for an attachment', error)
        return null
      })
      const document =
        url === null
          ? null
          : await saveUrlToDrive(
              sdk,
              {
                url,
                name: file.name,
                size: file.size,
                reference:
                  emailId === null
                    ? null
                    : makeAttachmentReference(accountId, emailId, blobId)
              },
              container,
              t('email.drive.frameTitle'),
              signal
            ).catch((error: unknown) => {
              console.warn('[drive] An attachment could not be saved', error)
              return null
            })
      if (isAborted()) return
      setSaving(current => {
        const next = new Set(current)
        next.delete(blobId)
        return next
      })
      if (document === null) {
        failedCount += 1
      } else {
        stored.push(document)
        // A lookup under way may have missed this file: it must not undo it
        if (queryClient.isFetching({ queryKey: savedKey }) > 0) {
          await queryClient.cancelQueries({ queryKey: savedKey })
          hasCutLookup = true
        }
        queryClient.setQueryData(
          savedKey,
          (current: SavedAttachments | undefined): SavedAttachments => ({
            ...current,
            [blobId]: document.id
          })
        )
      }
    }
    // The other attachments of the cut lookup: Drive references a file
    // before it tells it is stored, so the new one is in the answer too
    if (hasCutLookup) {
      queryClient
        .invalidateQueries({ queryKey: savedKey })
        .catch(() => undefined)
    }
    if (stored.length > 0 && emailId !== null && !isSavedToDrive) {
      markDriveAttachment(emailId)
    }
    if (stored.length > 0) {
      notify({
        message:
          stored.length === 1
            ? t('email.drive.savedOne', { name: stored[0]?.name ?? '' })
            : t('email.drive.saved', { smart_count: stored.length }),
        severity: 'success',
        action: {
          label: t('email.drive.organize'),
          onClick: () => {
            organize(stored)
          },
          'data-testid': 'save-to-drive-organize-button'
        }
      })
    }
    if (failedCount > 0) {
      notify({
        message: t('email.drive.saveFailed', { smart_count: failedCount }),
        severity: 'error'
      })
    }
  }, [
    sdk,
    endpoint,
    container,
    client,
    accountId,
    emailId,
    emailKey,
    isSavedToDrive,
    markDriveAttachment,
    queryClient,
    notify,
    organize,
    t
  ])

  const save = useCallback(
    (files: readonly DriveSaveRequest[]): void => {
      if (!isAvailable) return
      const queued = new Set(queueRef.current.map(file => file.blobId))
      // A download token only for an attachment of this email, whatever asks
      const fresh = files.filter(
        file =>
          blobIds.includes(file.blobId) &&
          !saved.has(file.blobId) &&
          !saving.has(file.blobId) &&
          !queued.has(file.blobId)
      )
      if (fresh.length === 0) return
      openerRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      queueRef.current.push(...fresh)
      setSaving(current => {
        const next = new Set(current)
        fresh.forEach(file => next.add(file.blobId))
        return next
      })
      if (isRunningRef.current) return
      isRunningRef.current = true
      run()
        .catch((error: unknown) => {
          console.warn('[drive] Saving the attachments stopped', error)
        })
        .finally(() => {
          isRunningRef.current = false
        })
    },
    [isAvailable, blobIds, saved, saving, run]
  )

  const openSaved = useCallback(
    (blobId: string): void => {
      const fileId = saved.get(blobId)
      if (sdk === null || fileId === undefined) return
      if (isViewerEnabled) {
        // The viewer ends with nothing: closing it is all
        openViewer({
          action: 'OPEN',
          data: { id: fileId },
          onDocument: () => undefined
        })
        return
      }
      sdk
        .getAppURL('drive', `#/file/${encodeURIComponent(fileId)}`)
        .then(url => {
          if (url !== null) window.open(url, '_blank', 'noopener,noreferrer')
        })
        .catch((error: unknown) => {
          console.warn('[drive] Cannot open the saved file', error)
        })
    },
    [sdk, saved, isViewerEnabled, openViewer]
  )

  const statusOf = useCallback(
    (blobId: string): DriveSaveStatus =>
      saved.has(blobId) ? 'saved' : saving.has(blobId) ? 'saving' : 'idle',
    [saved, saving]
  )

  const retryOrganize = useCallback((): void => {
    organize(organizedRef.current)
  }, [organize])

  const restoreFocus = useCallback((): void => {
    const element = openerRef.current
    if (element?.isConnected === true) element.focus()
  }, [])

  return {
    isAvailable,
    statusOf,
    save,
    openSaved,
    frameContainerRef: setContainer,
    move,
    viewer,
    retryOrganize,
    restoreFocus
  }
}
