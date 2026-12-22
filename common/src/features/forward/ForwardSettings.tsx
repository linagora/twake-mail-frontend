import {
  Icon,
  Check,
  Cross,
  ForwardSingle,
  Plus,
  Trash,
  InfoOutlined
} from '@linagora/twake-icons'
import {
  Alert,
  Box,
  Button,
  FormHelperText,
  Tooltip
} from '@linagora/twake-mui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  useId,
  useRef,
  useState,
  type SubmitEvent,
  type ReactElement
} from 'react'

import { GradientAvatar } from '@/ds/GradientAvatar/GradientAvatar'
import { initialsOf } from '@/ds/RecipientField/initials'
import { IconAction } from '@/ds/IconAction/IconAction'
import { LiveRegion } from '@/ds/LiveRegion/LiveRegion'
import { NarrowColumn } from '@/ds/NarrowColumn/NarrowColumn'
import type { RecipientFieldActions } from '@/ds/RecipientField/RecipientField'
import { SelectableAvatar } from '@/ds/SelectableAvatar/SelectableAvatar'
import {
  SettingsHeaderButton,
  SettingsListHeader,
  SettingsRecipientCard,
  SettingsRecipientList
} from '@/ds/SettingsCards/SettingsCards'
import { SettingsEmptyState } from '@/ds/SettingsEmptyState/SettingsEmptyState'
import {
  SettingsFieldSlot,
  SettingsFormColumn,
  SettingsFormRowLabel,
  SettingsLabelPill
} from '@/ds/SettingsFields/SettingsFields'
import { SettingsSwitchRow } from '@/ds/SettingsOption/SettingsOption'
import { useFocusFallback } from '@/ds/useFocusFallback/useFocusFallback'
import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { useAppConfig } from '@common/config/AppConfigProvider'
import { isValidEmail } from '@common/features/composer/recipients'
import { useConfirm } from '@common/features/confirm/ConfirmProvider'
import { LoadingListSkeleton } from '@common/features/loading/LoadingListSkeleton'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import type { SettingsSection } from '@common/features/settings/sections'
import { SettingsSectionLayout } from '@common/features/settings/SettingsSectionLayout'
import { useI18n, type TranslationKey } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import {
  emailsOf,
  ForwardRecipientField,
  mergeEmails
} from './ForwardRecipientField'
import {
  domainOf,
  forwardKeys,
  forwardQueryOptions,
  updateForward
} from './queries'

export interface ForwardSettingsProps {
  section: SettingsSection
}

/**
 * The recipient left at the place of the first removed one: the next one
 * still in the list, else the last one before it; null when none is left
 */
function recipientAfterRemoval(
  forwards: readonly string[],
  removed: readonly string[]
): string | null {
  const first = forwards.findIndex(email => removed.includes(email))
  if (first === -1) return null
  const isKept = (email: string): boolean => !removed.includes(email)
  return (
    forwards.slice(first).find(isKept) ??
    forwards.slice(0, first).findLast(isKept) ??
    null
  )
}

/**
 * Settings > Forwarding (`Forward/get`, `Forward/set`), as tmail-flutter:
 * the addresses every email goes to, picked among the contacts suggested
 * (one or several at once, a single `Forward/set`), added after a warning when they are
 * outside the domain of the account (never the account's own address),
 * removed after a confirmation, and "Keep a copy in Inbox" once there is
 * one. The warning of the deployment (`FORWARD_WARNING_MESSAGE`) replaces
 * the default one.
 */
export function ForwardSettings({
  section
}: ForwardSettingsProps): ReactElement {
  const { t } = useI18n()
  const client = useJmapClient()
  const queryClient = useQueryClient()
  const { accountId, session } = useJmapSession()
  const { notify } = useNotify()
  const confirm = useConfirm()
  const configuredWarning = useAppConfig()?.forwardWarningMessage ?? null
  const query = useQuery(forwardQueryOptions(client, accountId))
  const fieldRef = useRef<RecipientFieldActions>(null)
  const inputId = useId()
  const problemId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const focusFallbackRef = useFocusFallback<HTMLSpanElement>()
  // The buttons of the selection go with it: the focus moves to the list
  const selectionFocusFallbackRef = useFocusFallback<HTMLSpanElement>()
  /** The recipient that takes the place of the selection once removed */
  const [nextRecipient, setNextRecipient] = useState<string | null>(null)
  const nextRecipientRef = useRef<HTMLButtonElement>(null)
  const removeSelectedFocusFallbackRef =
    useFocusFallback<HTMLSpanElement>(nextRecipientRef)
  const [selected, setSelected] = useState<readonly string[]>([])
  const recipientsTitleId = useId()
  const isPhone = useScreenSize() === 'mobile'
  const [typed, setTyped] = useState('')
  /** The addresses entered, as tags, not added yet */
  const [pending, setPending] = useState<readonly string[]>([])
  const [problem, setProblem] = useState<TranslationKey | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const ownDomain = domainOf(session.username)
  const forwards = query.data?.forwards ?? []
  const isExternal = (email: string): boolean => domainOf(email) !== ownDomain
  const hasExternal = forwards.some(isExternal)
  // The selected ones still forwarded to
  const selection = selected.filter(email => forwards.includes(email))
  const isAllSelected =
    forwards.length > 0 && selection.length === forwards.length
  const isOwnAddress = (email: string): boolean =>
    email.toLowerCase() === session.username.toLowerCase()

  const change = async (
    next: Partial<Parameters<typeof updateForward>[2]>,
    /** The toast once it is saved, already translated */
    success: string,
    failure: TranslationKey
  ): Promise<boolean> => {
    setIsSaving(true)
    try {
      const isSaved = await updateForward(client, accountId, {
        forwards,
        localCopy: query.data?.localCopy ?? true,
        ...next
      })
      await queryClient.invalidateQueries({
        queryKey: forwardKeys.all(accountId)
      })
      notify(
        isSaved
          ? { message: success, severity: 'success' }
          : { message: t(failure), severity: 'error' }
      )
      return isSaved
    } catch (error: unknown) {
      console.error('[forward] Cannot change the forwarding', error)
      notify({ message: t(failure), severity: 'error' })
      return false
    } finally {
      setIsSaving(false)
    }
  }

  // The "Add recipient" button, disabled while saving, drops the focus on
  // the page body: give it back to the field, ready for the next address,
  // unless it went elsewhere meanwhile (RGAA 12.8)
  const refocusInput = (): void => {
    const active = document.activeElement
    const isLost = active === null || active === document.body
    if (isLost || formRef.current?.contains(active) === true) {
      fieldRef.current?.focus()
    }
  }

  const handleAdd = (event: SubmitEvent): void => {
    event.preventDefault()
    // The tags, and what is still typed (Enter on an address not yet a tag)
    const emails = mergeEmails(pending, emailsOf(typed))
    const refuse = (reason: TranslationKey): void => {
      setPending(emails)
      setTyped('')
      setProblem(reason)
      fieldRef.current?.focus()
    }
    if (emails.length === 0) {
      refuse('forward.errors.empty')
      return
    }
    if (emails.some(email => !isValidEmail(email))) {
      refuse('forward.errors.invalid')
      return
    }
    if (emails.some(isOwnAddress)) {
      refuse('forward.errors.ownAddress')
      return
    }
    const added = emails.filter(
      email =>
        !forwards.some(other => other.toLowerCase() === email.toLowerCase())
    )
    if (added.length === 0) {
      refuse('forward.errors.alreadyAdded')
      return
    }
    const run = async (): Promise<void> => {
      if (added.some(isExternal)) {
        const isConfirmed = await confirm({
          title: t('forward.externalWarning.title'),
          message: configuredWarning ?? t('forward.externalWarning.message'),
          confirmLabel: t('common.yes')
        })
        if (!isConfirmed) return
      }
      const isSaved = await change(
        { forwards: [...forwards, ...added] },
        added.length === 1
          ? t('forward.toasts.added')
          : t('forward.toasts.addedMany', { smart_count: added.length }),
        'forward.errors.add'
      )
      if (isSaved) {
        setPending([])
        setTyped('')
      }
    }
    run()
      .catch((error: unknown) => {
        console.error('[forward] Cannot add the recipients', error)
      })
      .finally(refocusInput)
  }

  const handleRemove = (email: string): void => {
    const run = async (): Promise<void> => {
      const isConfirmed = await confirm({
        title: t('forward.delete.title'),
        message: t('forward.delete.message', { emailAddress: email }),
        confirmLabel: t('common.remove'),
        isDestructive: true
      })
      if (!isConfirmed) return
      await change(
        { forwards: forwards.filter(other => other !== email) },
        t('forward.toasts.deleted'),
        'forward.errors.delete'
      )
    }
    run().catch((error: unknown) => {
      console.error('[forward] Cannot remove the recipient', error)
    })
  }

  const handleRemoveSelected = (): void => {
    const run = async (): Promise<void> => {
      const isConfirmed = await confirm({
        title: t('forward.deleteAll.title'),
        message: t('forward.deleteAll.message'),
        confirmLabel: t('forward.remove'),
        isDestructive: true
      })
      if (!isConfirmed) return
      setNextRecipient(recipientAfterRemoval(forwards, selection))
      const isSaved = await change(
        { forwards: forwards.filter(email => !selection.includes(email)) },
        selection.length === 1
          ? t('forward.toasts.deleted')
          : t('forward.toasts.deletedMany', { smart_count: selection.length }),
        'forward.errors.delete'
      )
      if (isSaved) setSelected([])
    }
    run().catch((error: unknown) => {
      console.error('[forward] Cannot remove the recipients', error)
    })
  }

  const handleLocalCopy = (localCopy: boolean): void => {
    void change(
      { localCopy },
      t(
        localCopy ? 'forward.toasts.localCopyOn' : 'forward.toasts.localCopyOff'
      ),
      'forward.errors.localCopy'
    )
  }

  if (query.isPending) {
    return (
      <SettingsSectionLayout section={section}>
        <LoadingListSkeleton count={2} />
      </SettingsSectionLayout>
    )
  }

  if (query.isError) {
    return (
      <SettingsSectionLayout section={section}>
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              onClick={() => {
                void query.refetch()
              }}
            >
              {t('common.retry')}
            </Button>
          }
        >
          {t('forward.errors.load')}
        </Alert>
      </SettingsSectionLayout>
    )
  }

  return (
    <SettingsSectionLayout section={section}>
      <NarrowColumn>
        <Box className="u-mb-half">
          <SettingsFormRowLabel htmlFor={inputId}>
            {t('forward.inputLabel')}
          </SettingsFormRowLabel>
        </Box>
        <Box
          component="form"
          ref={formRef}
          onSubmit={handleAdd}
          noValidate
          // As tmail-flutter: on a phone the field and the button fill the
          // row, one under the other
          className={
            isPhone
              ? 'u-flex u-flex-column'
              : 'u-flex u-flex-items-start u-flex-wrap'
          }
        >
          <SettingsFieldSlot
            isFullWidth={isPhone}
            className={isPhone ? 'u-mb-1' : 'u-mr-1 u-mb-half'}
          >
            <ForwardRecipientField
              inputId={inputId}
              values={pending}
              onChange={values => {
                setPending(values)
                setProblem(null)
              }}
              inputValue={typed}
              onInputChange={value => {
                setTyped(value)
                setProblem(null)
              }}
              forwards={forwards}
              hasError={problem !== null}
              describedBy={problemId}
              actions={fieldRef}
            />
            {problem === null ? (
              <FormHelperText id={problemId}>
                {t('forward.pasteHint')}
              </FormHelperText>
            ) : (
              <FormHelperText
                error
                id={problemId}
                data-testid="forward-input-error"
              >
                {t(problem)}
              </FormHelperText>
            )}
          </SettingsFieldSlot>
          <Button
            type="submit"
            className={isPhone ? undefined : 'u-flex-shrink-0'}
            startIcon={<Icon icon={Plus} aria-hidden="true" />}
            disabled={isSaving}
            fullWidth={isPhone}
            data-testid="forward-add-button"
          >
            {t('forward.add')}
          </Button>
        </Box>
        <SettingsLabelPill
          component="h2"
          id={recipientsTitleId}
          label={t('forward.recipients')}
          pill={
            forwards.length > 0
              ? t('forward.recipientCount', { smart_count: forwards.length })
              : null
          }
        />
        {forwards.length > 0 ? (
          <SettingsSwitchRow
            title={t('forward.localCopy')}
            description={t('forward.localCopyDescription')}
            isChecked={query.data.localCopy}
            isDisabled={isSaving}
            onChange={handleLocalCopy}
            endWidth={628}
            data-testid="forward-local-copy-toggle"
          />
        ) : (
          <SettingsEmptyState
            icon={ForwardSingle}
            look="tinted"
            title={t('forward.emptyTitle')}
            text={t('forward.emptyText')}
            data-testid="forward-empty"
          />
        )}
        {forwards.length > 0 ? (
          <>
            {/* As tmail-flutter: "Select all", or once some are selected the
              cross leaving the selection with how many, and "Remove" */}
            {/* The number selected, said as it changes (RGAA 7.5) */}
            <LiveRegion data-testid="forward-selection-status">
              {selection.length > 0
                ? t('forward.selectedCount', {
                    smart_count: selection.length
                  })
                : null}
            </LiveRegion>
            <SettingsListHeader>
              {selection.length > 0 ? (
                <span ref={selectionFocusFallbackRef}>
                  <SettingsHeaderButton
                    label={
                      isAllSelected
                        ? t('forward.deselectAll', { count: selection.length })
                        : t('forward.selectedCount', {
                            smart_count: selection.length
                          })
                    }
                    icon={<Icon icon={Cross} size={20} aria-hidden="true" />}
                    onClick={() => {
                      setSelected([])
                    }}
                    data-testid="forward-cancel-selection-button"
                  />
                </span>
              ) : null}
              {isAllSelected ? null : (
                <SettingsHeaderButton
                  label={t('forward.selectAll')}
                  onClick={() => {
                    setSelected(forwards)
                  }}
                  data-testid="forward-select-all-button"
                />
              )}
              {selection.length > 0 ? (
                <span ref={removeSelectedFocusFallbackRef}>
                  <SettingsHeaderButton
                    label={t('forward.remove')}
                    tone="danger"
                    onClick={handleRemoveSelected}
                    data-testid="forward-remove-selected-button"
                  />
                </span>
              ) : null}
            </SettingsListHeader>
            <SettingsRecipientList
              label={t('forward.listLabel')}
              data-testid="forward-list"
            >
              {forwards.map(email => {
                const removeLabel = t('forward.removeOf', { email })
                const isSelected = selection.includes(email)
                return (
                  <SettingsRecipientCard
                    key={email}
                    avatar={
                      <SelectableAvatar
                        size="small"
                        checked={isSelected}
                        label={t('forward.selectOf', { email })}
                        ref={
                          email === nextRecipient ? nextRecipientRef : undefined
                        }
                        onClick={() => {
                          setSelected(current =>
                            current.includes(email)
                              ? current.filter(other => other !== email)
                              : [...current, email]
                          )
                        }}
                        avatar={
                          <GradientAvatar
                            text={initialsOf(email)}
                            colorKey={email}
                            size={32}
                          />
                        }
                        data-testid="forward-select-checkbox"
                      />
                    }
                    name={email}
                    status={
                      isExternal(email) ? (
                        <Tooltip title={t('forward.external')}>
                          <span className="u-flex">
                            <Icon
                              icon={InfoOutlined}
                              size={20}
                              role="img"
                              aria-label={t('forward.external')}
                            />
                          </span>
                        </Tooltip>
                      ) : (
                        <Icon icon={Check} size={20} aria-hidden="true" />
                      )
                    }
                    isSelected={isSelected}
                    actions={
                      selection.length > 0 ? null : (
                        <span ref={focusFallbackRef}>
                          <IconAction
                            label={removeLabel}
                            icon={Trash}
                            tone="icon"
                            size={36}
                            disabled={isSaving}
                            onClick={() => {
                              handleRemove(email)
                            }}
                            data-testid="forward-remove-button"
                          />
                        </span>
                      )
                    }
                    data-testid="forward-item"
                    dataAttributes={{ 'data-email': email }}
                  />
                )
              })}
            </SettingsRecipientList>
          </>
        ) : null}
        {hasExternal ? (
          <SettingsFormColumn>
            <Alert
              severity="warning"
              className="u-mt-1-half"
              data-testid="forward-warning-banner"
            >
              {configuredWarning ?? t('forward.externalBanner')}
            </Alert>
          </SettingsFormColumn>
        ) : null}
      </NarrowColumn>
    </SettingsSectionLayout>
  )
}
