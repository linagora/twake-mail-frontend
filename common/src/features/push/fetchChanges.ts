import type {
  AnyCallHandle,
  ChangesResponse,
  JmapClient
} from '@linagora/jmap-client-ts'

import {
  toMailboxPatch,
  type MailboxPatch,
  type PartialRawMailbox
} from '@common/features/mailbox/patchMailboxes'
import { MAILBOX_PROPERTIES } from '@common/features/mailbox/queries'
import {
  EMAIL_LIST_PROPERTIES,
  type EmailListItemData
} from '@common/features/thread/queries'

/**
 * `/changes` requests in a row before giving up on `hasMoreChanges`, as
 * tmail-flutter (`ThreadDataSourceImpl.getAllEmailChanges`): past them,
 * refetching the lists costs less
 */
export const MAX_CHANGES_ROUNDS = 100

/**
 * Most changes one `/changes` reports, as tmail-flutter (`ThreadAPI`,
 * `MailboxAPI`): the `/get` of its created and updated ids by
 * back-reference asks as many
 */
export const MAX_CHANGES_PER_CALL = 128

/** Changes of one data type since one state, accumulated over the rounds */
export interface TypeChanges<T extends { id: string }> {
  sinceState: string
  newState: string
  changed: T[]
  destroyed: string[]
}

/** `null` when the changes since that state could not be computed */
export type TypeChangesResult<T extends { id: string }> = TypeChanges<T> | null

export interface ChangesRequest {
  /** State of the cached mailboxes, null to skip them */
  mailboxSince: string | null
  /** States of the cached email lists (one `Email/changes` each) */
  emailSince: readonly string[]
  /**
   * Asks the updated mailboxes only for the properties that changed; off,
   * for every property the app reads (`JMAP_UPDATED_PROPERTIES_ENABLED`)
   */
  updatedPropertiesEnabled: boolean
}

/** What the deployment sets of a synchronization */
export type SyncOptions = Partial<
  Pick<ChangesRequest, 'updatedPropertiesEnabled'>
>

export interface ChangesResult {
  /** Updated mailboxes may come with only the properties that changed */
  mailbox: TypeChangesResult<MailboxPatch> | null
  /** Same order as `emailSince` */
  email: TypeChangesResult<EmailListItemData>[]
}

interface Branch<T extends { id: string }> {
  /** Where the next round starts from */
  cursor: string
  changes: TypeChanges<T>
  failed: boolean
  done: boolean
}

interface Found<T> {
  list: T[]
  notFound: string[]
}

interface RoundHandles<T> {
  changes: PromiseLike<ChangesResponse>
  created: PromiseLike<Found<T>>
  updated: PromiseLike<Found<T>>
}

type Settled<T> = { ok: true; value: T } | { ok: false }

async function settle<T>(handle: PromiseLike<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await handle }
  } catch {
    return { ok: false }
  }
}

function makeBranch<T extends { id: string }>(sinceState: string): Branch<T> {
  return {
    cursor: sinceState,
    changes: { sinceState, newState: sinceState, changed: [], destroyed: [] },
    failed: false,
    done: false
  }
}

/**
 * Merges one round in the branch: later rounds win, destruction wins. An
 * object changed again keeps the properties the later change does not tell.
 */
async function readRound<T extends { id: string }>(
  branch: Branch<T>,
  handles: RoundHandles<T>
): Promise<void> {
  const [changes, created, updated] = await Promise.all([
    settle(handles.changes),
    settle(handles.created),
    settle(handles.updated)
  ])
  // A server with more changes that does not move on would loop forever, as
  // tmail-flutter stops it; Mailbox/changes too, though tmail-flutter does
  // not follow its `hasMoreChanges`
  const isStuck =
    changes.ok &&
    changes.value.hasMoreChanges &&
    changes.value.newState === branch.cursor
  if (!changes.ok || !created.ok || !updated.ok || isStuck) {
    branch.failed = true
    return
  }
  const destroyed = new Set([
    ...branch.changes.destroyed,
    ...changes.value.destroyed,
    ...created.value.notFound,
    ...updated.value.notFound
  ])
  const changedById = new Map(
    branch.changes.changed.map(item => [item.id, item])
  )
  for (const item of [...created.value.list, ...updated.value.list]) {
    changedById.set(item.id, { ...changedById.get(item.id), ...item })
  }
  branch.changes = {
    sinceState: branch.changes.sinceState,
    newState: changes.value.newState,
    changed: [...changedById.values()].filter(item => !destroyed.has(item.id)),
    destroyed: [...destroyed]
  }
  branch.cursor = changes.value.newState
  branch.done = !changes.value.hasMoreChanges
}

function result<T extends { id: string }>(
  branch: Branch<T>
): TypeChangesResult<T> {
  return branch.failed || !branch.done ? null : branch.changes
}

type MailboxChangesResponse = ChangesResponse & {
  updatedProperties: string[] | null
}

/**
 * Throws when every property was asked for and the server left out ones it
 * always has, as the servers `JMAP_UPDATED_PROPERTIES_ENABLED` is turned off
 * for: such changes cannot be applied, and every mailbox is read again.
 */
function toPatches(
  { list, notFound }: Found<PartialRawMailbox>,
  properties: readonly string[] | null
): Found<MailboxPatch> {
  if (
    properties === null &&
    list.some(({ name, myRights }) => name === undefined || !myRights)
  ) {
    throw new Error('Mailbox/get left out properties it was asked for')
  }
  return {
    list: list.map(mailbox => toMailboxPatch(mailbox, properties)),
    notFound
  }
}

async function readWholeMailboxes(
  found: PromiseLike<Found<PartialRawMailbox>>
): Promise<Found<MailboxPatch>> {
  return toPatches(await found, null)
}

/**
 * The updated mailboxes, with only the properties that changed when the
 * server told them: null (more than the counters changed) is all of them
 */
async function readUpdatedMailboxes(
  changes: PromiseLike<MailboxChangesResponse>,
  updated: PromiseLike<Found<PartialRawMailbox>>
): Promise<Found<MailboxPatch>> {
  const [{ updatedProperties }, found] = await Promise.all([changes, updated])
  return toPatches(found, updatedProperties)
}

/**
 * Fetches what changed since the cached states, in one JMAP request per
 * round: `Mailbox/changes` and `Email/changes`, each followed by the
 * `Mailbox/get` / `Email/get` of its created and updated ids through
 * back-references (the list properties for emails, the properties that
 * changed for the updated mailboxes: their counters alone, most of the
 * time). Another round follows while the server has more changes and moves
 * on, up to `MAX_CHANGES_ROUNDS`.
 *
 * A type whose changes fail (`cannotCalculateChanges`, an unknown state, too
 * many changes) comes back `null`: its cache has to be refetched.
 */
export async function fetchChanges(
  client: JmapClient,
  accountId: string,
  { mailboxSince, emailSince, updatedPropertiesEnabled }: ChangesRequest
): Promise<ChangesResult> {
  const mailbox =
    mailboxSince === null ? null : makeBranch<MailboxPatch>(mailboxSince)
  const emails = emailSince.map(state => makeBranch<EmailListItemData>(state))
  const isPending = (branch: Branch<{ id: string }> | null): boolean =>
    branch !== null && !branch.done && !branch.failed

  for (let round = 0; round < MAX_CHANGES_ROUNDS; round++) {
    const pendingEmails = emails.filter(isPending)
    const pendingMailbox =
      mailbox !== null && isPending(mailbox) ? mailbox : null
    if (pendingMailbox === null && pendingEmails.length === 0) break

    const reads: Promise<void>[] = []
    await client.requestSettled(builder => {
      const handles: AnyCallHandle[] = []
      if (pendingMailbox) {
        const changes = builder.call('Mailbox/changes', {
          accountId,
          sinceState: pendingMailbox.cursor,
          maxChanges: MAX_CHANGES_PER_CALL
        })
        const created = builder.call('Mailbox/get', {
          accountId,
          '#ids': changes.ref('/created'),
          properties: [...MAILBOX_PROPERTIES]
        })
        const updatedIds = { accountId, '#ids': changes.ref('/updated') }
        const updated = updatedPropertiesEnabled
          ? builder.call('Mailbox/get', {
              ...updatedIds,
              // Not typed: the client types do not take a reference to null
              '#properties': changes.ref<string>('/updatedProperties')
            })
          : builder.call('Mailbox/get', {
              ...updatedIds,
              properties: [...MAILBOX_PROPERTIES]
            })
        handles.push(changes, created, updated)
        reads.push(
          readRound(pendingMailbox, {
            changes,
            created: readWholeMailboxes(created),
            updated: updatedPropertiesEnabled
              ? readUpdatedMailboxes(changes, updated)
              : readWholeMailboxes(updated)
          })
        )
      }
      for (const branch of pendingEmails) {
        const changes = builder.call('Email/changes', {
          accountId,
          sinceState: branch.cursor,
          maxChanges: MAX_CHANGES_PER_CALL
        })
        const created = builder.call('Email/get', {
          accountId,
          '#ids': changes.ref('/created'),
          properties: [...EMAIL_LIST_PROPERTIES]
        })
        const updated = builder.call('Email/get', {
          accountId,
          '#ids': changes.ref('/updated'),
          properties: [...EMAIL_LIST_PROPERTIES]
        })
        handles.push(changes, created, updated)
        reads.push(readRound(branch, { changes, created, updated }))
      }
      return handles
    })
    await Promise.all(reads)
  }

  return {
    mailbox: mailbox === null ? null : result(mailbox),
    email: emails.map(result)
  }
}

/** The current `Email` and `Mailbox` states of the account */
export interface CurrentStates {
  Email: string
  Mailbox: string
}

/**
 * The current `Email` and `Mailbox` states of the account, in one small
 * request (`/get` of no id): what a push would say, to tell whether the
 * cache is behind
 */
export async function fetchCurrentStates(
  client: JmapClient,
  accountId: string
): Promise<CurrentStates> {
  const [emails, mailboxes] = await client.request(builder => [
    builder.call('Email/get', { accountId, ids: [], properties: ['id'] }),
    builder.call('Mailbox/get', { accountId, ids: [], properties: ['id'] })
  ])
  return { Email: emails.state, Mailbox: mailboxes.state }
}
