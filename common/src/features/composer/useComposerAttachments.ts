import { useEffect, useRef, useState } from 'react'

import { useAuthService } from '@common/features/auth/AuthProvider'
import { useAlert } from '@common/features/confirm/ConfirmProvider'
import { cleanFileName } from '@common/features/email/cleanFileName'
import { formatSize } from '@common/features/email/formatSize'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import type { AttachedFile, SaveResult } from './composeEmail'
import type { ComposerAttachment } from './composerContent'
import { fileCharset } from './textCharset'
import { uploadBlob, uploadUrlFor } from './uploadBlob'

/** The size limits of the server, null when it gives none */
export interface UploadLimits {
  /** Largest file (`maxSizeUpload` of the core capability) */
  maxFileSize: number | null
  /** Largest total of the files of a message (`maxSizeAttachmentsPerEmail`) */
  maxTotalSize: number | null
}

function readNumber(object: unknown, key: string): number | null {
  if (typeof object !== 'object' || object === null || !(key in object)) {
    return null
  }
  const value: unknown = Object.entries(object).find(
    ([name]) => name === key
  )?.[1]
  return typeof value === 'number' && value > 0 ? value : null
}

export function useUploadLimits(): UploadLimits {
  const { session, accountId } = useJmapSession()
  return {
    maxFileSize: readNumber(
      session.capabilities['urn:ietf:params:jmap:core'],
      'maxSizeUpload'
    ),
    maxTotalSize: readNumber(
      session.accounts[accountId]?.accountCapabilities[
        'urn:ietf:params:jmap:mail'
      ],
      'maxSizeAttachmentsPerEmail'
    )
  }
}

export interface ComposerAttachments {
  /** The files as rendered */
  attachments: ComposerAttachment[]
  /**
   * The files as they are now. For what runs after a wait (a save queued
   * behind another one, a sending): `attachments` is the list of the render
   * it was asked in, whose blobs may be gone with the version replaced since
   */
  currentAttachments: () => ComposerAttachment[]
  /**
   * Whether files of these sizes fit in the limits, with the files and the
   * inline images already there; says why when they do not
   */
  fits: (sizes: number[], without?: readonly string[]) => boolean
  /**
   * The limit files of these sizes would go over, with the files and the
   * inline images already there (except the files of ids `without`, about
   * to be removed); null when they fit. Says nothing
   */
  exceededLimit: (sizes: number[], without?: readonly string[]) => number | null
  /** Checks the limits, then uploads the files */
  addFiles: (files: File[]) => void
  /**
   * Checks the limits, then attaches a file already on the server (one of
   * another message, dragged here): nothing to upload
   */
  addUploaded: (file: AttachedFile) => void
  /** Removes a file, cancelling its upload */
  remove: (id: string) => void
  /** Uploads again a file whose upload failed */
  retry: (id: string) => void
  /** Local `blob:` URL of the picture files added in this session */
  previews: Readonly<Record<string, string>>
  /** Said by the live region of the list */
  status: string
  isUploading: boolean
  /**
   * After a save: the files now live in the parts of the saved version
   * (the old ones go with the previous version). `sent` is the list the
   * save was built from: the current one may have changed since
   */
  rebase: (
    sent: readonly ComposerAttachment[],
    parts: readonly SavedPart[]
  ) => void
}

type SavedPart = Pick<
  SaveResult['attachments'][number],
  'blobId' | 'disposition'
>

/**
 * The blob each file sent now lives in, by local id of the file: the server
 * keeps the parts in the order they were sent. By id and not by blob id, as
 * a save that waited for another one is built from blobs already replaced.
 */
function savedBlobIds(
  sent: readonly ComposerAttachment[],
  parts: readonly SavedPart[]
): ReadonlyMap<string, string> {
  const fileParts = parts.filter(part => part.disposition !== 'inline')
  return new Map(
    sent
      .filter(item => item.status === 'done')
      .flatMap((item, index): [string, string][] => {
        const blobId = fileParts[index]?.blobId ?? null
        return blobId === null ? [] : [[item.id, blobId]]
      })
  )
}

/**
 * The files attached to a message: uploaded as soon as they are added
 * (with their progress, cancelled when removed), within the size limits of
 * the server, counting the inline images (`otherSize`).
 */
export function useComposerAttachments(
  initial: ComposerAttachment[],
  otherSize: () => number,
  onChange: () => void
): ComposerAttachments {
  const { t, lang } = useI18n()
  const alert = useAlert()
  const authService = useAuthService()
  const { session, accountId } = useJmapSession()
  const limits = useUploadLimits()
  const [attachments, setAttachments] = useState(initial)
  const [status, setStatus] = useState('')
  const controllers = useRef(new Map<string, AbortController>())
  /** The files of this session, kept to upload them again */
  const sources = useRef(new Map<string, File>())
  const [previews, setPreviews] = useState<Record<string, string>>({})
  const previewUrls = useRef(new Map<string, string>())
  const attachmentsRef = useRef(attachments)
  /** Changes the files, known at once to `currentAttachments` */
  const changeAttachments = (
    change: (current: ComposerAttachment[]) => ComposerAttachment[]
  ): void => {
    attachmentsRef.current = change(attachmentsRef.current)
    setAttachments(attachmentsRef.current)
  }

  useEffect(() => {
    const running = controllers.current
    const urls = previewUrls.current
    return () => {
      running.forEach(controller => {
        controller.abort()
      })
      urls.forEach(url => {
        URL.revokeObjectURL(url)
      })
    }
  }, [])

  const update = (id: string, patch: Partial<ComposerAttachment>): void => {
    changeAttachments(current =>
      current.map(item => (item.id === id ? { ...item, ...patch } : item))
    )
  }

  const run = (id: string, file: File): void => {
    const type = file.type || 'application/octet-stream'
    const shownName = cleanFileName(file.name) ?? t('email.attachment')
    const controller = new AbortController()
    controllers.current.set(id, controller)
    Promise.all([
      uploadBlob({
        url: uploadUrlFor(session.uploadUrl, accountId),
        blob: file,
        type,
        auth: authService,
        signal: controller.signal,
        onProgress: (loaded, total) => {
          update(id, {
            progress: total > 0 ? Math.round((loaded / total) * 100) : 0
          })
        }
      }),
      fileCharset(file, type)
    ])
      .then(([uploaded, charset]) => {
        update(id, {
          blobId: uploaded.blobId,
          size: uploaded.size,
          charset,
          status: 'done',
          progress: 100
        })
        setStatus(t('composer.attachments.uploaded', { name: shownName }))
        onChange()
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        console.error(error)
        update(id, { status: 'failed', progress: 0 })
        setStatus(t('composer.attachments.uploadFailed', { name: shownName }))
      })
      .finally(() => {
        controllers.current.delete(id)
      })
  }

  const upload = (file: File): void => {
    const id = crypto.randomUUID()
    const type = file.type || 'application/octet-stream'
    sources.current.set(id, file)
    if (
      type.startsWith('image/') &&
      typeof URL.createObjectURL === 'function'
    ) {
      const url = URL.createObjectURL(file)
      previewUrls.current.set(id, url)
      setPreviews(current => ({ ...current, [id]: url }))
    }
    changeAttachments(current => [
      ...current,
      {
        id,
        blobId: '',
        type,
        name: file.name,
        size: file.size,
        status: 'uploading',
        progress: 0
      }
    ])
    run(id, file)
  }

  const retry = (id: string): void => {
    const file = sources.current.get(id)
    if (!file || controllers.current.has(id)) return
    update(id, { status: 'uploading', progress: 0 })
    run(id, file)
  }

  const refuse = (maxSize: number): void => {
    void alert({
      title: t('composer.attachments.tooLargeTitle'),
      message: t('composer.attachments.tooLarge', {
        maxSize: formatSize(maxSize, lang)
      }),
      confirmLabel: t('composer.gotIt')
    })
  }

  const exceededLimit = (
    sizes: number[],
    without: readonly string[] = []
  ): number | null => {
    const { maxFileSize, maxTotalSize } = limits
    if (maxFileSize !== null && sizes.some(size => size > maxFileSize)) {
      return maxFileSize
    }
    const current = attachmentsRef.current
      .filter(item => item.status !== 'failed' && !without.includes(item.id))
      .reduce((total, item) => total + item.size, 0)
    const added = sizes.reduce((total, size) => total + size, 0)
    if (maxTotalSize !== null && current + otherSize() + added > maxTotalSize) {
      return maxTotalSize
    }
    return null
  }

  const fits = (sizes: number[], without?: readonly string[]): boolean => {
    const limit = exceededLimit(sizes, without)
    if (limit !== null) refuse(limit)
    return limit === null
  }

  const addFiles = (files: File[]): void => {
    if (fits(files.map(file => file.size))) files.forEach(upload)
  }

  const addUploaded = (file: AttachedFile): void => {
    if (!fits([file.size])) return
    changeAttachments(current => [
      ...current,
      { ...file, id: crypto.randomUUID(), status: 'done', progress: 100 }
    ])
    setStatus(
      t('composer.attachments.uploaded', {
        name: cleanFileName(file.name) ?? t('email.attachment')
      })
    )
    onChange()
  }

  const remove = (id: string): void => {
    controllers.current.get(id)?.abort()
    controllers.current.delete(id)
    sources.current.delete(id)
    const url = previewUrls.current.get(id)
    if (url !== undefined) {
      URL.revokeObjectURL(url)
      previewUrls.current.delete(id)
      setPreviews(current =>
        Object.fromEntries(
          Object.entries(current).filter(([key]) => key !== id)
        )
      )
    }
    const removed = attachmentsRef.current.find(item => item.id === id)
    changeAttachments(current => current.filter(item => item.id !== id))
    if (removed) {
      setStatus(t('composer.attachments.removed', { name: removed.name }))
      if (removed.status === 'done') onChange()
    }
  }

  const rebase = (
    sent: readonly ComposerAttachment[],
    parts: readonly SavedPart[]
  ): void => {
    const blobIds = savedBlobIds(sent, parts)
    changeAttachments(current =>
      current.map(item => ({
        ...item,
        blobId: blobIds.get(item.id) ?? item.blobId
      }))
    )
  }

  return {
    attachments,
    currentAttachments: () => attachmentsRef.current,
    fits,
    exceededLimit,
    addFiles,
    addUploaded,
    remove,
    retry,
    previews,
    rebase,
    status,
    isUploading: attachments.some(item => item.status === 'uploading')
  }
}
