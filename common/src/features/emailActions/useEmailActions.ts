import { useQueryClient } from '@tanstack/react-query'
import { JmapHttpError } from '@linagora/jmap-client-ts'
import { useMemo } from 'react'

import { emailKeys } from '@common/features/email/queries'
import { FLAGGED, SEEN, UNSUBSCRIBED } from '@common/features/email/keywords'
import {
  findMailboxIdByRole,
  findSentAndDraftsIds,
  findTeamFolderId,
  findTeamHomeId,
  isPersonalMailbox,
  isTeamMailbox,
  mailboxPath
} from '@common/features/mailbox/mailboxTree'
import {
  mailboxesQueryOptions,
  mailboxKeys,
  type MailboxListData,
  type MailboxSummary
} from '@common/features/mailbox/queries'
import { labelDisplayName } from '@common/features/labels/labelDisplayName'
import { useMailboxName } from '@common/features/mailbox/useMailboxName'
import type { EmailListItemData } from '@common/features/thread/queries'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { ownStatesOf } from '@common/features/push/ownStates'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { mayOnEmail, rightForAction } from './emailRights'
import { fetchCurrentEmails } from './fetchCurrentEmails'
import {
  applyEmailChanges,
  findCachedEmail,
  findListRows
} from './optimisticEmailChanges'
import {
  planEmailChanges,
  undoEmailChanges,
  type EmailChange,
  type EmailOperation,
  type TargetEmail
} from './planEmailChanges'
import { emailSetBatchSize, sendEmailChanges } from './sendEmailChanges'

export type EmailActionName =
  | 'archive'
  | 'moveToTrash'
  | 'moveTo'
  | 'markAsSpam'
  | 'markAsNotSpam'
  | 'markAsRead'
  | 'markAsUnread'
  | 'star'
  | 'unstar'
  | 'markUnsubscribed'
  | 'deletePermanently'
  | 'addLabel'
  | 'removeLabel'
  | 'setLabels'
  | 'setKeyword'

export interface EmailActionRequest {
  action: EmailActionName
  emails: readonly TargetEmail[]
  /** The folder the emails are shown in; null elsewhere */
  mailboxId: string | null
  /** The folder `moveTo` moves them to */
  destinationId?: string
  /** The label `addLabel` and `removeLabel` set or take off */
  label?: { keyword: string; displayName: string }
  /**
   * The labels `setLabels` puts on and takes off, in one `Email/set`:
   * concurrent ones on the same email would overwrite each other
   */
  labels?: {
    added: readonly { keyword: string }[]
    removed: readonly { keyword: string }[]
  }
  /** The keyword `setKeyword` sets (no label, no toast of its own) */
  keyword?: string
  /**
   * No toast: the control that ran it shows the new state, or the state
   * back as it was when it failed
   */
  silent?: boolean
  /** While sending: how many of the emails to change were sent so far */
  onProgress?: (sent: number, total: number) => void
}

export interface EmailActions {
  /**
   * Runs an action on emails: shown at once, sent with `Email/set`, then a
   * toast with "Undo"; rolled back, with an error toast offering to retry,
   * for the emails the server did not change. Resolves to whether every
   * email was changed.
   */
  run: (request: EmailActionRequest) => Promise<boolean>
}

/** The system folder an action moves emails to, by role */
const DESTINATION_ROLES: Partial<Record<EmailActionName, string>> = {
  archive: 'archive',
  moveToTrash: 'trash',
  markAsSpam: 'junk',
  markAsNotSpam: 'inbox'
}

/**
 * The folder an action moves emails to, null when it moves none or the
 * account has no such folder (no Archive: tmail-flutter does not create it)
 */
export function findActionDestination(
  mailboxes: readonly MailboxSummary[],
  action: EmailActionName,
  /**
   * The folder the emails are in: a team mailbox has its own Trash, a
   * folder shared by another user goes to the user's Trash
   */
  fromMailboxId: string | null = null
): string | null {
  const role = DESTINATION_ROLES[action]
  if (role === undefined) return null
  const from = mailboxes.find(mailbox => mailbox.id === fromMailboxId)
  if (role === 'trash' && from !== undefined && isTeamMailbox(from)) {
    return findTeamFolderId(mailboxes, from.id, 'trash')
  }
  return findMailboxIdByRole(mailboxes, role)
}

/**
 * The actions team mailboxes and the folders other users share do not
 * have, as their menus (they have neither Archive nor Spam): refused here
 * too, for the shortcuts that run them
 */
const PERSONAL_ONLY_ACTIONS: readonly EmailActionName[] = [
  'archive',
  'markAsSpam'
]

/**
 * Whether the email is a team one: by the folder it is shown in, or out of
 * a folder by the folders it is in (as `availableEmailActions`)
 */
function isTeamEmail(
  email: TargetEmail,
  mailboxes: readonly MailboxSummary[],
  fromMailboxId: string | null
): boolean {
  const from = mailboxes.find(mailbox => mailbox.id === fromMailboxId)
  return from === undefined
    ? findTeamHomeId(mailboxes, email) !== null
    : !isPersonalMailbox(from)
}

/**
 * The emails of a request by the folder they are taken out of. Shown in a
 * folder they are all in it. In a search or in Starred, an email of a team
 * mailbox is taken out of its own folder, so that its Trash is the one of
 * its team mailbox (tmail-flutter `_moveEmailsToTrashAcrossNamespaces`).
 */
function groupByHome(
  { action, emails, mailboxId }: EmailActionRequest,
  mailboxes: readonly MailboxSummary[]
): { mailboxId: string | null; emails: TargetEmail[] }[] {
  if (action !== 'moveToTrash' || mailboxId !== null) {
    return [{ mailboxId, emails: [...emails] }]
  }
  const groups = new Map<string | null, TargetEmail[]>()
  for (const email of emails) {
    const home = findTeamHomeId(mailboxes, email)
    groups.set(home, [...(groups.get(home) ?? []), email])
  }
  return [...groups].map(([home, group]) => ({
    mailboxId: home,
    emails: group
  }))
}

/** The actions that take emails out of the folder they are in */
const MOVE_ACTIONS: readonly EmailActionName[] = [
  'archive',
  'moveToTrash',
  'moveTo',
  'markAsSpam',
  'markAsNotSpam'
]

/**
 * The emails a move takes out of the folder it starts from. A conversation
 * acted on from a folder moves its emails of that folder only: those the
 * user sent stay in Sent, the drafts in Drafts, as in a mailbox sorted by
 * folders. When none is in it (an email opened from another folder), all
 * of them move.
 */
export function inStartFolder(
  emails: readonly TargetEmail[],
  mailboxId: string | null
): readonly TargetEmail[] {
  if (mailboxId === null) return emails
  const inFolder = emails.filter(email => mailboxId in email.mailboxIds)
  return inFolder.length === 0 ? emails : inFolder
}

/**
 * Out of a folder (search results, Starred, a label), the emails a move of
 * conversations takes: the emails of the rows, whatever folder they are
 * in, and the other emails of their conversations but those the user sent,
 * in Sent, and the drafts, which stay where users look for them, as the
 * conversation view does (`withoutSentAndDrafts`)
 */
export function withoutConversationSentAndDrafts(
  emails: readonly TargetEmail[],
  mailboxes: readonly MailboxSummary[]
): readonly TargetEmail[] {
  const staying = findSentAndDraftsIds(mailboxes)
  return emails.filter(
    email =>
      email.isConversationMember !== true ||
      !Object.keys(email.mailboxIds).some(id => staying.has(id))
  )
}

function toOperation(
  {
    action,
    mailboxId,
    destinationId,
    label,
    labels,
    keyword
  }: EmailActionRequest,
  mailboxes: readonly MailboxSummary[]
): EmailOperation | null {
  switch (action) {
    case 'markAsRead':
    case 'markAsUnread':
      return { kind: 'keyword', keyword: SEEN, isSet: action === 'markAsRead' }
    case 'star':
    case 'unstar':
      return { kind: 'keyword', keyword: FLAGGED, isSet: action === 'star' }
    case 'markUnsubscribed':
      return { kind: 'keyword', keyword: UNSUBSCRIBED, isSet: true }
    case 'deletePermanently':
      return { kind: 'destroy' }
    case 'addLabel':
    case 'removeLabel':
      return label === undefined
        ? null
        : {
            kind: 'keyword',
            keyword: label.keyword,
            isSet: action === 'addLabel'
          }
    case 'setLabels':
      return labels === undefined
        ? null
        : {
            kind: 'keywords',
            keywords: Object.fromEntries([
              ...labels.added.map(({ keyword }) => [keyword, true] as const),
              ...labels.removed.map(({ keyword }) => [keyword, false] as const)
            ])
          }
    case 'setKeyword':
      return keyword === undefined
        ? null
        : { kind: 'keyword', keyword, isSet: true }
    case 'moveTo':
      // Into Spam it is read, as "Mark as spam" (tmail-flutter #2203)
      return destinationId === undefined
        ? null
        : {
            kind: 'move',
            from: mailboxId,
            to: destinationId,
            markSeen: mailboxes.some(
              mailbox => mailbox.id === destinationId && mailbox.role === 'junk'
            )
          }
    default: {
      const to = findActionDestination(mailboxes, action, mailboxId)
      return to === null
        ? null
        : {
            kind: 'move',
            from: mailboxId,
            to,
            markSeen: action === 'markAsSpam'
          }
    }
  }
}

/** A network failure or a server error, rather than a refusal */
function isConnectionError(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof JmapHttpError && error.status >= 500)
  )
}

interface ExecuteResult {
  done: EmailChange[]
  failed: EmailChange[]
  error: unknown
  /** The list rows of the emails, to put them back in the lists later */
  rows: ReadonlyMap<string, EmailListItemData>
}

/**
 * The email actions of the mail screens: archive, trash, move, spam, read,
 * star, delete forever, with optimistic updates (`applyEmailChanges`),
 * batched `Email/set` (`sendEmailChanges`), undo and retry.
 */
export function useEmailActions(): EmailActions {
  const { t } = useI18n()
  const client = useJmapClient()
  const { accountId, session, extraCapabilities } = useJmapSession()
  const queryClient = useQueryClient()
  const { notify } = useNotify()
  const getMailboxName = useMailboxName()
  const batchSize = emailSetBatchSize(session)

  return useMemo(() => {
    const mailboxes = (): MailboxSummary[] =>
      queryClient.getQueryData<MailboxListData>(mailboxKeys.list(accountId))
        ?.list ?? []

    /**
     * Shows the changes, sends them, rolls back the ones refused.
     * `planSent` plans what is sent once they are shown, when it differs
     * (an undo, from the server state): the screen does not wait for it.
     */
    async function execute(
      changes: readonly EmailChange[],
      knownRows: ReadonlyMap<string, EmailListItemData> = new Map(),
      onProgress?: (sent: number, total: number) => void,
      planSent: () => Promise<readonly EmailChange[]> = () =>
        Promise.resolve(changes)
    ): Promise<ExecuteResult> {
      const ids = changes.map(change => change.before.id)
      // An email undone or retried may have left every loaded list
      const rows = new Map([
        ...knownRows,
        ...findListRows(queryClient, accountId, ids)
      ])
      const isComplete = applyEmailChanges(
        queryClient,
        accountId,
        changes,
        rows
      )
      const ownStates = ownStatesOf(client, accountId)
      // Its push may come before its answer: it waits for it
      const settle = isComplete ? ownStates.track('Email') : null
      const { failedIds, error } = await planSent()
        .then(sent =>
          sendEmailChanges(client, accountId, sent, {
            batchSize,
            extraCapabilities,
            onProgress: onProgress && (done => onProgress(done, sent.length)),
            // The lists already show these changes: their push needs no
            // `Email/changes`
            ...(isComplete
              ? {
                  onStateChanged: (oldState: string, newState: string) => {
                    ownStates.record('Email', oldState, newState)
                  }
                }
              : {})
          })
        )
        .finally(() => {
          settle?.()
        })
      const failedSet = new Set(failedIds)
      const failed = changes.filter(change => failedSet.has(change.before.id))
      if (failed.length > 0) {
        // Back to what the server still holds; a destroyed email comes
        // back from nowhere
        applyEmailChanges(
          queryClient,
          accountId,
          failed.map(({ before, after }) => ({
            before: after ?? { ...before, mailboxIds: {} },
            after: before
          })),
          rows
        )
        for (const change of failed) {
          if (change.after === null) {
            queryClient
              .invalidateQueries({
                queryKey: emailKeys.detail(accountId, change.before.id)
              })
              .catch(() => undefined)
          }
        }
        // The counters of the server, whatever was counted meanwhile
        queryClient
          .invalidateQueries({ queryKey: mailboxKeys.list(accountId) })
          .catch(() => undefined)
      }
      return {
        done: changes.filter(change => !failedSet.has(change.before.id)),
        failed,
        error,
        rows
      }
    }

    function notifyFailure(error: unknown, retry: () => void): void {
      console.error('[email] Cannot change the emails', error)
      notify({
        message: t(
          isConnectionError(error)
            ? 'common.connectionError'
            : 'common.unknownError'
        ),
        severity: 'error',
        action: {
          label: t('common.retry'),
          onClick: retry,
          'data-testid': 'toast-retry-button'
        }
      })
    }

    /** The emails as the server holds them now; null when unreadable */
    async function readCurrentEmails(
      ids: readonly string[]
    ): Promise<ReadonlyMap<string, TargetEmail> | null> {
      try {
        const emails = await fetchCurrentEmails(client, accountId, ids, {
          extraCapabilities
        })
        return new Map(emails.map(email => [email.id, email]))
      } catch (error: unknown) {
        console.error('[email] Cannot read the emails to undo', error)
        return null
      }
    }

    /**
     * Undoes changes, without a toast once done. Shown at once, planned
     * from the loaded lists. Sent as planned from where the server holds
     * the emails now, read each time (a retry too): another tab or client
     * may have moved them since, and the lists they left do not know
     * where. An email gone since is left out. When the server cannot be
     * read, the patch is planned from the state the action left.
     */
    async function undo(
      changes: readonly EmailChange[],
      rows: ReadonlyMap<string, EmailListItemData>
    ): Promise<void> {
      const shown = undoEmailChanges(changes, id =>
        findCachedEmail(queryClient, accountId, id)
      )
      const result = await execute(shown, rows, undefined, async () => {
        const current = await readCurrentEmails(
          changes.flatMap(({ before, after }) =>
            after === null ? [] : [before.id]
          )
        )
        return undoEmailChanges(
          current === null
            ? changes
            : changes.filter(({ before }) => current.has(before.id)),
          id => current?.get(id) ?? null
        )
      })
      if (result.failed.length > 0) {
        const failedIds = new Set(result.failed.map(({ before }) => before.id))
        notifyFailure(result.error, () => {
          undoLogged(
            changes.filter(({ before }) => failedIds.has(before.id)),
            result.rows
          )
        })
      }
    }

    function undoLogged(
      changes: readonly EmailChange[],
      rows: ReadonlyMap<string, EmailListItemData>
    ): void {
      undo(changes, rows).catch((error: unknown) => {
        console.error('[email] Cannot undo', error)
      })
    }

    function successMessage(
      request: EmailActionRequest,
      count: number,
      to: string | null
    ): string {
      switch (request.action) {
        case 'moveToTrash':
          return t('emailActions.toast.movedToTrash')
        case 'markAsSpam':
          return t('emailActions.toast.markedAsSpam')
        case 'markAsNotSpam':
          return t('emailActions.toast.markedAsNotSpam')
        case 'archive':
        case 'moveTo':
          return t('emailActions.toast.movedTo', {
            destinationMailboxPath:
              to === null ? '' : mailboxPath(mailboxes(), to, getMailboxName)
          })
        case 'markAsRead':
        case 'markAsUnread': {
          const state = t(
            request.action === 'markAsRead'
              ? 'emailActions.toast.read'
              : 'emailActions.toast.unread'
          )
          return count === 1
            ? t('emailActions.toast.markedMessageAs', {
                action: state.toLocaleLowerCase()
              })
            : t('emailActions.toast.markedMessagesAs', { action: state })
        }
        case 'star':
          return count === 1
            ? t('emailActions.toast.starred')
            : t('emailActions.toast.starredCount', { smart_count: count })
        case 'unstar':
          return count === 1
            ? t('emailActions.toast.unstarred')
            : t('emailActions.toast.unstarredCount', { smart_count: count })
        case 'addLabel':
          return count === 1
            ? t('labels.toasts.addedToEmail', {
                labelName: request.label
                  ? labelDisplayName(request.label, t)
                  : ''
              })
            : t('labels.toasts.addedToEmails')
        case 'removeLabel':
          return t('labels.toasts.removedFromEmail', {
            labelName: request.label ? labelDisplayName(request.label, t) : ''
          })
        case 'setLabels':
          return t('labels.toasts.updated')
        case 'markUnsubscribed':
          return t('unsubscribe.done')
        case 'setKeyword':
          return ''
        case 'deletePermanently':
          return count === 1
            ? t('emailActions.toast.deletedForever')
            : t('emailActions.toast.deletedForeverCount', {
                smart_count: count
              })
      }
    }

    async function run(initial: EmailActionRequest): Promise<boolean> {
      let request = MOVE_ACTIONS.includes(initial.action)
        ? {
            ...initial,
            emails: inStartFolder(initial.emails, initial.mailboxId)
          }
        : initial
      // The folders are loaded with the tree; fetched here if not yet
      const list =
        (
          await queryClient
            .query({
              ...mailboxesQueryOptions(client, accountId),
              staleTime: Infinity
            })
            .catch(() => null)
        )?.list ?? []
      if (MOVE_ACTIONS.includes(request.action) && request.mailboxId === null) {
        request = {
          ...request,
          emails: withoutConversationSentAndDrafts(request.emails, list)
        }
      }
      // What team mailboxes do not have would move them to personal folders
      if (PERSONAL_ONLY_ACTIONS.includes(request.action)) {
        const personal = request.emails.filter(
          email => !isTeamEmail(email, list, request.mailboxId)
        )
        if (personal.length < request.emails.length) {
          notify({
            message: t('emailActions.notInTeamMailbox'),
            severity: 'error'
          })
          if (personal.length === 0) return false
          request = { ...request, emails: personal }
        }
      }
      // What the rights of the folders forbid is refused, with its reason
      const right = rightForAction(request.action)
      const allowed = request.emails.filter(email =>
        mayOnEmail(email, right, list, request.mailboxId)
      )
      if (allowed.length < request.emails.length) {
        notify({ message: t('emailActions.noRights'), severity: 'error' })
        if (allowed.length === 0) return false
        request = { ...request, emails: allowed }
      }
      const planned = groupByHome(request, list).flatMap(
        ({ mailboxId, emails }) => {
          const operation = toOperation({ ...request, mailboxId }, list)
          return operation === null
            ? []
            : [{ operation, changes: planEmailChanges(emails, operation) }]
        }
      )
      const operation = planned[0]?.operation ?? null
      if (operation === null) {
        console.warn('[email] No folder to run this action', request.action)
        return false
      }
      const refused = planned.find(({ operation: candidate }) => {
        const destination =
          candidate.kind === 'move'
            ? list.find(mailbox => mailbox.id === candidate.to)
            : undefined
        return destination?.myRights.mayAddItems === false
      })
      if (refused !== undefined) {
        notify({
          message: t('emailActions.noRightsDestination'),
          severity: 'error'
        })
        return false
      }
      const changes = planned.flatMap(group => group.changes)
      if (changes.length === 0) return true
      const result = await execute(changes, new Map(), request.onProgress)
      if (result.failed.length > 0) {
        if (request.silent === true) {
          // The control that ran it shows the state back as it was
          console.error('[email] Cannot change the emails', result.error)
          return false
        }
        notifyFailure(result.error, () => {
          // From where the emails are now: the rollback put them back
          const emails = result.failed.map(
            ({ before }) =>
              findCachedEmail(queryClient, accountId, before.id) ?? before
          )
          void run({ ...request, emails })
        })
        return false
      }
      if (request.silent !== true) {
        const to = operation.kind === 'move' ? operation.to : null
        notify({
          message: successMessage(request, result.done.length, to),
          severity: 'success',
          action:
            operation.kind === 'destroy'
              ? null
              : {
                  label: t('common.undo'),
                  isUndo: true,
                  onClick: () => {
                    undoLogged(result.done, result.rows)
                  },
                  'data-testid': 'toast-undo-button'
                }
        })
      }
      return true
    }

    return { run }
  }, [
    t,
    client,
    accountId,
    extraCapabilities,
    queryClient,
    notify,
    getMailboxName,
    batchSize
  ])
}
