import { Typography } from '@linagora/twake-mui'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactElement,
  type ReactNode
} from 'react'

import { FramedDialog } from '@/ds/FramedDialog/FramedDialog'
import { useAppConfig } from '@common/config/AppConfigProvider'
import { emailLink } from '@common/features/email/EmailLinkRedirect'
import type { EmailDetail } from '@common/features/email/queries'
import {
  useSdkWithApp,
  useWorkplaceIntentDialog
} from '@common/features/intents/useWorkplaceIntentDialog'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { useWorkplaceSdk } from '@common/features/platform/PlatformProvider'
import { useI18n } from '@common/i18n/useI18n'

import {
  PROJECT_SLUG,
  readCreatedTask,
  safeTaskUrl,
  TASKS_DOCTYPE,
  taskDraftOfEmail,
  taskDraftOfSelection,
  type TaskDraft
} from './taskDraft'

export interface TaskCreator {
  /** Twake Project is installed on the Workplace of the signed in user */
  isAvailable: boolean
  /** Opens the new task form of Twake Project, filled with the email */
  createTaskFromEmail: (
    email: Pick<
      EmailDetail,
      'id' | 'subject' | 'from' | 'htmlBody' | 'bodyValues'
    >
  ) => void
  /**
   * Opens the new task form of Twake Project, filled with a passage
   * selected in the email
   */
  createTaskFromSelection: (
    email: Pick<EmailDetail, 'id' | 'subject' | 'from'>,
    text: string
  ) => void
}

const UNAVAILABLE: TaskCreator = {
  isAvailable: false,
  createTaskFromEmail: () => undefined,
  createTaskFromSelection: () => undefined
}

const TaskCreatorContext = createContext<TaskCreator>(UNAVAILABLE)

/**
 * « Create a task » of the emails: the intent `CREATE com.twake.tasks` of
 * Twake Project (the form of « Create a task » in Twake Chat), shown in a
 * dialog, filled with the email; a toast tells when the task is created,
 * with a link to it. Offered with `TWAKE_PROJECT_ENABLED`, when the user is
 * signed in to a Workplace that has Twake Project.
 */
export function TaskCreatorProvider({
  children
}: {
  children: ReactNode
}): ReactElement {
  const { t } = useI18n()
  const { notify } = useNotify()
  const isEnabled = useAppConfig()?.twakeProjectEnabled === true
  const workplaceSdk = useWorkplaceSdk()
  const sdk = useSdkWithApp(isEnabled ? workplaceSdk : null, PROJECT_SLUG)
  const dialog = useWorkplaceIntentDialog(sdk, t('tasks.dialogTitle'), 'tasks')
  const { open, close, state } = dialog

  const openDraft = useCallback(
    (draft: TaskDraft): void => {
      open({
        action: 'CREATE',
        doctype: TASKS_DOCTYPE,
        data: { ...draft },
        onDocument: document => {
          const task = readCreatedTask(document)
          if (task === null) return
          const url = safeTaskUrl(task.url)
          notify({
            message: t('tasks.created'),
            severity: 'success',
            action:
              url === null
                ? null
                : {
                    label: t('tasks.open'),
                    onClick: () => {
                      window.open(url, '_blank', 'noopener,noreferrer')
                    },
                    'data-testid': 'task-created-open-button'
                  }
          })
        }
      })
    },
    [open, notify, t]
  )

  const createTaskFromEmail = useCallback<TaskCreator['createTaskFromEmail']>(
    email => {
      openDraft(
        taskDraftOfEmail(email, {
          link: emailLink(email.id),
          noSubject: t('tasks.noSubject')
        })
      )
    },
    [openDraft, t]
  )

  const createTaskFromSelection = useCallback<
    TaskCreator['createTaskFromSelection']
  >(
    (email, text) => {
      openDraft(
        taskDraftOfSelection(email, text, {
          link: emailLink(email.id),
          noSubject: t('tasks.noSubject')
        })
      )
    },
    [openDraft, t]
  )

  const value = useMemo<TaskCreator>(
    () =>
      sdk === null
        ? UNAVAILABLE
        : { isAvailable: true, createTaskFromEmail, createTaskFromSelection },
    [sdk, createTaskFromEmail, createTaskFromSelection]
  )

  return (
    <TaskCreatorContext.Provider value={value}>
      {children}
      {sdk === null ? null : (
        <FramedDialog
          open={state.status !== 'closed'}
          title={t('tasks.dialogTitle')}
          frameContainerRef={dialog.frameContainerRef}
          isReady={state.status === 'open' && state.isReady}
          loadingLabel={t('tasks.loading')}
          closeLabel={t('common.close')}
          onClose={close}
          showCloseButton={false}
          isClosable={state.status !== 'open' || state.isClosable}
          message={
            state.status === 'failed' ? (
              <Typography>{t('tasks.error')}</Typography>
            ) : undefined
          }
          data-testid="create-task-dialog"
          frameTestId="create-task-frame"
        />
      )}
    </TaskCreatorContext.Provider>
  )
}

/** « Create a task » from an email, when Twake Project is there */
export function useTaskCreator(): TaskCreator {
  return useContext(TaskCreatorContext)
}
