import type { Sdk } from '@linagora/twake-sdk'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'

import { useAppConfig } from '@common/config/AppConfigProvider'
import { useAuthService } from '@common/features/auth/AuthProvider'
import { ecosystemQueryOptions } from '@common/features/ecosystem/ecosystem'
import {
  INTENT_READY_TIMEOUT_MS,
  useSdkWithApp,
  useWorkplaceIntentDialog,
  type IntentDialogState
} from '@common/features/intents/useWorkplaceIntentDialog'
import { useWorkplaceSdk } from '@common/features/platform/PlatformProvider'

import {
  pickerData,
  readPickedFiles,
  type DriveFile,
  type DrivePickerOptions
} from './driveIntent'

/** Slug of Twake Drive on the Workplace, the service of `PICK io.cozy.files` */
const DRIVE_SLUG = 'drive'

/** The doctype of the intents of Drive */
const DRIVE_DOCTYPE = 'io.cozy.files'

/** Time the picker has to say it is ready (a cross-origin frame tells no load error) */
export const DRIVE_READY_TIMEOUT_MS = INTENT_READY_TIMEOUT_MS

export type DrivePickerState = IntentDialogState

/**
 * The client of the Twake Workplace of the user when the composer may use
 * Drive (its picker, the files too large for the server): `TDRIVE_ENABLED`,
 * not turned off by `driveAttachment.enabled` of the ecosystem of the server
 * (on while it loads or when it cannot be read, as tmail-flutter), signed in
 * (OIDC, the Workplace known from the SSO or `WORKPLACE_FQDN_FALLBACK`),
 * with Twake Drive installed. Null otherwise.
 */
export function useDriveSdk(): Sdk | null {
  const config = useAppConfig()
  const authService = useAuthService()
  const isConfigured = config?.tdriveEnabled === true
  const ecosystem = useQuery({
    ...ecosystemQueryOptions(config?.ecosystemUrl ?? '', authService),
    enabled: isConfigured && config.ecosystemUrl !== ''
  })
  const isEnabled =
    isConfigured && (ecosystem.data?.driveAttachmentEnabled ?? true)
  const workplaceSdk = useWorkplaceSdk()
  return useSdkWithApp(isEnabled ? workplaceSdk : null, DRIVE_SLUG)
}

export interface DrivePicker {
  state: DrivePickerState
  /** Gets the box the frame of the picker goes in */
  frameContainerRef: (element: HTMLElement | null) => void
  open: () => void
  close: () => void
}

/** A Drive intent shown in a dialog: PICK files, MOVE files, OPEN a file */
export interface DriveIntentRequest {
  action: 'PICK' | 'MOVE' | 'OPEN'
  data: Record<string, unknown>
  /** What the service ends with; not called when it is cancelled */
  onDocument: (document: unknown) => void
}

export interface DriveIntentDialog {
  state: DrivePickerState
  /** Gets the box the frame of the intent goes in */
  frameContainerRef: (element: HTMLElement | null) => void
  open: (request: DriveIntentRequest) => void
  close: () => void
}

/**
 * The Twake Drive picker: picked files go to `onFiles`, Cancel closes it.
 * See `useDriveIntentDialog`.
 */
export function useDrivePicker(
  sdk: Sdk | null,
  options: DrivePickerOptions,
  onFiles: (files: DriveFile[]) => void,
  /** Title of the frame, for screen readers */
  frameTitle: string
): DrivePicker {
  const dialog = useDriveIntentDialog(sdk, frameTitle)
  const { open: openDialog } = dialog
  // The latest labels and callback, read when the picker opens and answers
  const optionsRef = useRef(options)
  const onFilesRef = useRef(onFiles)
  useEffect(() => {
    optionsRef.current = options
    onFilesRef.current = onFiles
  })
  const open = useCallback((): void => {
    openDialog({
      action: 'PICK',
      data: pickerData(optionsRef.current),
      onDocument: document => {
        onFilesRef.current(readPickedFiles(document))
      }
    })
  }, [openDialog])
  return { ...dialog, open }
}

/**
 * A Twake Drive intent with a UI (the picker, the move, the viewer) on
 * `io.cozy.files`, shown in a dialog: see `useWorkplaceIntentDialog`.
 */
export function useDriveIntentDialog(
  sdk: Sdk | null,
  /** Title of the frame, for screen readers */
  frameTitle: string
): DriveIntentDialog {
  const dialog = useWorkplaceIntentDialog(sdk, frameTitle, 'drive')
  const { open: openIntent } = dialog
  const open = useCallback(
    (request: DriveIntentRequest): void => {
      openIntent({ ...request, doctype: DRIVE_DOCTYPE })
    },
    [openIntent]
  )
  return { ...dialog, open }
}
