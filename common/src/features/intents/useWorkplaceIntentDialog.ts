import type { Sdk } from '@linagora/twake-sdk'
import { Intents } from 'cozy-interapp'
import { useCallback, useEffect, useRef, useState } from 'react'

import { readPickerHref } from '@common/features/drive/driveIntent'

/** Time a service has to say it is ready (a cross-origin frame tells no load error) */
export const INTENT_READY_TIMEOUT_MS = 20_000

export type IntentDialogState =
  | { status: 'closed' }
  | { status: 'opening' }
  | {
      status: 'open'
      isReady: boolean
      /**
       * The service allows closing: false between its `hideCross` (busy, e.g.
       * moving files) and its `showCross`. Services draw their own close
       * button, these messages never ask the dialog for one.
       */
      isClosable: boolean
    }
  | { status: 'failed' }

/** An intent of an app of the Workplace, shown in a dialog */
export interface IntentRequest {
  action: string
  /** The doctype the intent acts on (`io.cozy.files`, `com.twake.tasks`…) */
  doctype: string
  data: Record<string, unknown>
  /** What the service ends with; not called when it is cancelled */
  onDocument: (document: unknown) => void
}

export interface IntentDialog {
  state: IntentDialogState
  /** Gets the box the frame of the intent goes in */
  frameContainerRef: (element: HTMLElement | null) => void
  open: (request: IntentRequest) => void
  close: () => void
}

/**
 * An intent of an app of the Workplace with a UI (the Drive picker, the
 * new task form of Twake Project), a cozy-interapp intent created with the
 * client of the Workplace (its token, renewed by the client) and shown in
 * the box of `frameContainerRef` once the dialog has it. The service may ask
 * for a size (`resize`, set by cozy-interapp on the box) and for the close
 * button of the dialog (`showCross`, `hideCross`).
 *
 * Closing or unmounting stops the intent (its frame and its listener go),
 * and a late answer of the stack is ignored (Twake Calendar misses it,
 * linagora/twake-calendar-frontend#1498).
 */
export function useWorkplaceIntentDialog(
  sdk: Sdk | null,
  /** Title of the frame, for screen readers */
  frameTitle: string,
  /** Used in the console messages: `[drive]`, `[tasks]`… */
  logTag: string
): IntentDialog {
  const [state, setState] = useState<IntentDialogState>({ status: 'closed' })
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const runRef = useRef(0)
  // The run whose intent is being created or shown: started once
  const startedRunRef = useRef<number | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  // The intent of the run, set by `open`
  const requestRef = useRef<IntentRequest | null>(null)
  const frameTitleRef = useRef(frameTitle)
  useEffect(() => {
    frameTitleRef.current = frameTitle
  })

  const stop = useCallback((): void => {
    runRef.current += 1
    stopRef.current?.()
    stopRef.current = null
  }, [])

  const close = useCallback((): void => {
    stop()
    setState({ status: 'closed' })
  }, [stop])

  const fail = useCallback((): void => {
    stop()
    setState({ status: 'failed' })
  }, [stop])

  const open = useCallback(
    (request: IntentRequest): void => {
      if (sdk === null) return
      stop()
      requestRef.current = request
      setState({ status: 'opening' })
    },
    [sdk, stop]
  )

  const isOpening = state.status === 'opening'

  useEffect(() => {
    const run = runRef.current
    if (!isOpening || sdk === null || container === null) return
    if (startedRunRef.current === run) return
    startedRunRef.current = run
    const isCurrent = (): boolean => runRef.current === run
    const update =
      (patch: { isReady?: boolean; isClosable?: boolean }) => (): void => {
        if (!isCurrent()) return
        setState(current =>
          current.status === 'open' ? { ...current, ...patch } : current
        )
      }
    const request = requestRef.current
    if (request === null) return
    const start = async (): Promise<void> => {
      const intent = new Intents({ client: sdk }).create(
        request.action,
        request.doctype,
        request.data,
        ['GET']
      )
      // Framed only when the service is an https page
      if (readPickerHref(await intent) === null) {
        throw new Error('No service page in the intent')
      }
      if (!isCurrent()) return
      const started = intent.start(container, {
        title: frameTitleRef.current,
        // The dialog keeps it, Escape working, until the service is ready
        focus: false,
        onReadyToUse: update({ isReady: true }),
        onShowCross: update({ isClosable: true }),
        onHideCross: update({ isClosable: false })
      })
      stopRef.current = () => {
        started.stop()
      }
      setState({ status: 'open', isReady: false, isClosable: true })
      const document = await started
      if (!isCurrent()) return
      close()
      if (document !== null) request.onDocument(document)
    }
    start().catch((error: unknown) => {
      console.warn(
        `[${logTag}] The ${request.action} ${request.doctype} intent could not open`,
        error
      )
      if (isCurrent()) fail()
    })
  }, [isOpening, sdk, container, close, fail, logTag])

  // Unmounted: a pending intent creation is ignored, a shown one stopped
  useEffect(() => stop, [stop])

  const isLoading = state.status === 'open' && !state.isReady
  useEffect(() => {
    if (!isLoading) return undefined
    const timer = window.setTimeout(fail, INTENT_READY_TIMEOUT_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [isLoading, fail])

  return { state, frameContainerRef: setContainer, open, close }
}

/**
 * Whether the app `slug` is installed on the Workplace of `sdk`: `sdk`
 * once its apps say so, null otherwise (or while they load).
 */
export function useSdkWithApp(sdk: Sdk | null, slug: string): Sdk | null {
  // The client the apps were read from, when the app is one of them
  const [withApp, setWithApp] = useState<Sdk | null>(null)
  useEffect(() => {
    if (sdk === null) return
    let isCurrent = true
    // The client keeps the apps for the page, the platform bar asks for them too
    sdk
      .getAllApps()
      .then(apps => {
        if (isCurrent) {
          setWithApp(apps.some(app => app.slug === slug) ? sdk : null)
        }
      })
      .catch((error: unknown) => {
        console.warn('[platform] Cannot read the apps of the Workplace', error)
      })
    return () => {
      isCurrent = false
    }
  }, [sdk, slug])
  return withApp !== null && withApp === sdk ? sdk : null
}
