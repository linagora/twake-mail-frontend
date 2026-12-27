import type { EmailBodyPart, JmapClient } from '@linagora/jmap-client-ts'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'
import { settleWithConcurrency } from '@common/utils/settleWithConcurrency'

import { inlineImageBlobType, isInlineImageType } from './attachmentPreview'
import { normalizeCid } from './sanitizeEmailHtml'

/**
 * How many inline images are downloaded at once: an email referencing
 * thousands of parts must not send thousands of requests in parallel
 */
export const INLINE_IMAGE_CONCURRENCY = 4

/**
 * How many inline images of an email are downloaded until the user asks
 * for the others
 */
export const MAX_INLINE_IMAGES = 50

export interface InlineImages {
  /** Object URL of each downloaded image, by Content-ID */
  urls: ReadonlyMap<string, string>
  isLoading: boolean
  /** The referenced images left out by the cap, until `showAll` */
  hiddenCount: number
  /** Downloads every referenced image, past the cap */
  showAll: () => void
}

export interface InlineImagePart {
  cid: string
  blobId: string
  type: string
}

function toInlineImagePart(part: EmailBodyPart): InlineImagePart | null {
  if (!part.cid || !part.blobId || !isInlineImageType(part.type)) return null
  return { cid: normalizeCid(part.cid), blobId: part.blobId, type: part.type }
}

/**
 * Downloads inline images with the credentials of the session, at most
 * `INLINE_IMAGE_CONCURRENCY` at once; the ones that cannot be fetched are
 * left out. `onUrl` sees each object URL created, to revoke it later.
 */
export async function downloadInlineImages(
  client: JmapClient,
  accountId: string,
  images: readonly InlineImagePart[],
  signal: AbortSignal,
  onUrl: (url: string) => void
): Promise<ReadonlyMap<string, string>> {
  const results = await settleWithConcurrency(
    images,
    INLINE_IMAGE_CONCURRENCY,
    async image => {
      const type = inlineImageBlobType(image.type)
      const downloaded = await client.download(
        { accountId, blobId: image.blobId, type },
        { signal }
      )
      // Re-typed whatever the server answered: never a document type
      const url = URL.createObjectURL(
        downloaded.slice(0, downloaded.size, type)
      )
      onUrl(url)
      return [image.cid, url] as const
    }
  )
  return new Map(
    results.flatMap(result =>
      result.status === 'fulfilled' ? [result.value] : []
    )
  )
}

/**
 * The inline images of an email that its HTML references, the first `limit`
 * of them (`MAX_INLINE_IMAGES` by default)
 */
export function findInlineImageParts(
  parts: readonly EmailBodyPart[],
  referencedCids: ReadonlySet<string>,
  limit: number = MAX_INLINE_IMAGES
): InlineImagePart[] {
  return findAllInlineImageParts(parts, referencedCids).slice(0, limit)
}

function findAllInlineImageParts(
  parts: readonly EmailBodyPart[],
  referencedCids: ReadonlySet<string>
): InlineImagePart[] {
  return parts
    .map(toInlineImagePart)
    .filter(
      (part): part is InlineImagePart =>
        part !== null && referencedCids.has(part.cid)
    )
}

const NO_IMAGES: ReadonlyMap<string, string> = new Map()

/**
 * Downloads the inline images (`cid:`) an email body references, with the
 * credentials of the session, and gives them object URLs. The URLs are
 * revoked when the email changes or the view goes away. Only the first
 * `MAX_INLINE_IMAGES` are downloaded until `showAll` is called (an email
 * from anyone may reference thousands of parts).
 */
export function useInlineImageUrls(
  parts: readonly EmailBodyPart[],
  referencedCids: ReadonlySet<string>
): InlineImages {
  const client = useJmapClient()
  const { accountId } = useJmapSession()
  const allImages = useMemo(
    () => findAllInlineImageParts(parts, referencedCids),
    [parts, referencedCids]
  )
  const allImagesKey = allImages.map(image => image.blobId).join(',')
  // The email whose images were all asked for: another email starts capped
  const [shownAllKey, setShownAllKey] = useState<string | null>(null)
  const isCapped = shownAllKey !== allImagesKey
  const images = useMemo(
    () => (isCapped ? allImages.slice(0, MAX_INLINE_IMAGES) : allImages),
    [allImages, isCapped]
  )
  const hiddenCount = allImages.length - images.length
  const showAll = useCallback((): void => {
    setShownAllKey(allImagesKey)
  }, [allImagesKey])
  const imagesKey = images.map(image => image.blobId).join(',')
  const [loaded, setLoaded] = useState<{
    key: string
    urls: ReadonlyMap<string, string>
  } | null>(null)

  useEffect(() => {
    if (images.length === 0) return
    const controller = new AbortController()
    const created: string[] = []

    const downloadAll = async (): Promise<void> => {
      const urls = await downloadInlineImages(
        client,
        accountId,
        images,
        controller.signal,
        url => {
          created.push(url)
        }
      )
      if (controller.signal.aborted) return
      setLoaded({ key: imagesKey, urls })
    }
    void downloadAll()

    return () => {
      controller.abort()
      created.forEach(url => {
        URL.revokeObjectURL(url)
      })
    }
    // imagesKey identifies the images: a new array of the same images must
    // not download them again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, accountId, imagesKey])

  if (images.length === 0) {
    return { urls: NO_IMAGES, isLoading: false, hiddenCount, showAll }
  }
  if (loaded?.key !== imagesKey) {
    return { urls: NO_IMAGES, isLoading: true, hiddenCount, showAll }
  }
  return { urls: loaded.urls, isLoading: false, hiddenCount, showAll }
}
