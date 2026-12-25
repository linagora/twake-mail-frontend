import { useQueryClient } from '@tanstack/react-query'
import type { Label } from '@linagora/jmap-client-ts/linagora'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import { useMatch, useNavigate } from 'react-router'

import { useConfirm } from '@common/features/confirm/ConfirmProvider'
import {
  countShownMails,
  type TargetEmail
} from '@common/features/emailActions/planEmailChanges'
import { useEmailActions } from '@common/features/emailActions/useEmailActions'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { ChooseLabelsDialog, type LabelChoice } from './ChooseLabelsDialog'
import { labelDisplayName } from './labelDisplayName'
import { LabelDialog } from './LabelDialog'
import { LABEL_PATH } from './labelPaths'
import { labelKeys } from './queries'
import { isRestrictedDistributionLabel } from './restrictedDistribution'

export interface LabelActions {
  /** Creates a label; with emails, puts it on them once created */
  create: (target?: {
    emails: readonly TargetEmail[]
    mailboxId: string | null
  }) => void
  edit: (label: Label) => void
  /** Deletes a label once confirmed; resolves to whether it went */
  remove: (label: Label) => Promise<boolean>
  /**
   * "Label as" on emails shown in `mailboxId` (null elsewhere); resolves
   * to whether their labels changed
   */
  choose: (
    emails: readonly TargetEmail[],
    mailboxId: string | null
  ) => Promise<boolean>
  /** Puts a label on emails, or takes it off ("Label as" submenu) */
  toggle: (
    label: Label,
    isOn: boolean,
    emails: readonly TargetEmail[],
    mailboxId: string | null
  ) => Promise<boolean>
  /** Takes a label off emails (the × of its chip) */
  takeOff: (
    label: Label,
    emails: readonly TargetEmail[],
    mailboxId: string | null
  ) => Promise<boolean>
}

const LabelActionsContext = createContext<LabelActions | null>(null)

type DialogState =
  | {
      kind: 'edit'
      label: Label | null
      /** The emails the label created goes on */
      target?: { emails: readonly TargetEmail[]; mailboxId: string | null }
    }
  | {
      kind: 'choose'
      emails: readonly TargetEmail[]
      mailboxId: string | null
    }
  | null

export interface LabelActionsProviderProps {
  children: ReactNode
}

/**
 * The label dialogs of the mail screens: create, edit and delete a label
 * (`Label/set`), and "Label as" on emails (their keywords, through the
 * email actions: shown at once, rolled back when refused)
 */
export function LabelActionsProvider({
  children
}: LabelActionsProviderProps): ReactElement {
  const { t } = useI18n()
  const client = useJmapClient()
  const queryClient = useQueryClient()
  const { accountId } = useJmapSession()
  const { notify } = useNotify()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const { run } = useEmailActions()
  const openLabelId =
    useMatch(`${LABEL_PATH}/:labelId/*`)?.params.labelId ?? null
  const [dialog, setDialog] = useState<DialogState>(null)
  const pendingChoice = useRef<((done: boolean) => void) | null>(null)

  const apply = useCallback(
    async (
      choice: LabelChoice,
      emails: readonly TargetEmail[],
      mailboxId: string | null
    ): Promise<boolean> => {
      // Restricted distribution is the server's to put, never the user's
      const isFree = (label: Label): boolean =>
        !isRestrictedDistributionLabel(label)
      const added = choice.added.filter(isFree)
      const removed = choice.removed.filter(isFree)
      if (added.length + removed.length === 0) return false
      // One `Email/set` for the whole choice: concurrent ones on the same
      // email would overwrite each other's keywords on the server
      const isDone = await run({
        action: 'setLabels',
        labels: { added, removed },
        emails,
        mailboxId,
        silent: true
      })
      const [only] = [...added, ...removed]
      notify(
        !isDone
          ? { message: t('labels.errors.addToEmails'), severity: 'error' }
          : added.length + removed.length > 1
            ? { message: t('labels.toasts.updated'), severity: 'success' }
            : {
                message: t(
                  added.length === 1
                    ? countShownMails(emails) === 1
                      ? 'labels.toasts.addedToEmail'
                      : 'labels.toasts.addedToEmails'
                    : 'labels.toasts.removedFromEmail',
                  { labelName: only ? labelDisplayName(only, t) : '' }
                ),
                severity: 'success'
              }
      )
      return isDone
    },
    [run, notify, t]
  )

  const remove = useCallback(
    (label: Label): Promise<boolean> => {
      const go = async (): Promise<boolean> => {
        const isConfirmed = await confirm({
          title: t('labels.delete.title'),
          message: t('labels.delete.message', {
            labelName: labelDisplayName(label, t)
          }),
          confirmLabel: t('common.delete'),
          isDestructive: true
        })
        if (!isConfirmed) return false
        const response = await client.call('Label/set', {
          accountId,
          destroy: [label.id]
        })
        await queryClient.invalidateQueries({
          queryKey: labelKeys.all(accountId)
        })
        if (!response.destroyed?.includes(label.id)) {
          notify({ message: t('labels.errors.delete'), severity: 'error' })
          return false
        }
        notify({
          message: t('labels.toasts.deleted', {
            labelName: labelDisplayName(label, t)
          }),
          severity: 'success'
        })
        if (openLabelId === label.id) void navigate('/')
        return true
      }
      return go().catch((error: unknown) => {
        console.error('[labels] Cannot delete the label', error)
        notify({ message: t('labels.errors.delete'), severity: 'error' })
        return false
      })
    },
    [confirm, client, accountId, queryClient, notify, t, openLabelId, navigate]
  )

  const api = useMemo(
    (): LabelActions => ({
      create: target => {
        setDialog({
          kind: 'edit',
          label: null,
          ...(target === undefined ? {} : { target })
        })
      },
      edit: label => {
        setDialog({ kind: 'edit', label })
      },
      remove,
      choose: (emails, mailboxId) =>
        new Promise(resolve => {
          pendingChoice.current?.(false)
          pendingChoice.current = resolve
          setDialog({ kind: 'choose', emails, mailboxId })
        }),
      toggle: (label, isOn, emails, mailboxId) =>
        apply(
          isOn
            ? { added: [label], removed: [] }
            : { added: [], removed: [label] },
          emails,
          mailboxId
        ),
      takeOff: (label, emails, mailboxId) =>
        apply({ added: [], removed: [label] }, emails, mailboxId)
    }),
    [remove, apply]
  )

  const close = (done: boolean): void => {
    pendingChoice.current?.(done)
    pendingChoice.current = null
    setDialog(null)
  }

  return (
    <LabelActionsContext.Provider value={api}>
      {children}
      {dialog?.kind === 'edit' ? (
        <LabelDialog
          label={dialog.label}
          {...(dialog.target === undefined
            ? {}
            : {
                onCreated: (created: Label) => {
                  const { emails, mailboxId } = dialog.target ?? {
                    emails: [],
                    mailboxId: null
                  }
                  void apply(
                    { added: [created], removed: [] },
                    emails,
                    mailboxId
                  )
                }
              })}
          onClose={() => {
            close(false)
          }}
        />
      ) : null}
      {dialog?.kind === 'choose' ? (
        <ChooseLabelsDialog
          emails={dialog.emails}
          onApply={choice => {
            const { emails, mailboxId } = dialog
            const resolve = pendingChoice.current
            pendingChoice.current = null
            setDialog(null)
            void apply(choice, emails, mailboxId).then(done => {
              resolve?.(done)
            })
          }}
          onClose={() => {
            close(false)
          }}
        />
      ) : null}
    </LabelActionsContext.Provider>
  )
}

const NO_ACTIONS: LabelActions = {
  create: () => undefined,
  edit: () => undefined,
  remove: () => Promise.resolve(false),
  choose: () => Promise.resolve(false),
  toggle: () => Promise.resolve(false),
  takeOff: () => Promise.resolve(false)
}

/** The label actions; none outside the mail screens (tests of a component) */
export function useLabelActions(): LabelActions {
  return useContext(LabelActionsContext) ?? NO_ACTIONS
}
