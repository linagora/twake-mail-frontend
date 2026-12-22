import {
  infiniteQueryOptions,
  queryOptions,
  type InfiniteData
} from '@tanstack/react-query'
import {
  JmapMethodError,
  type Email,
  type EmailComparator,
  type EmailFilterCondition,
  type Filter,
  type JmapClient,
  type QueryResponse,
  type SearchSnippet,
  type Thread
} from '@linagora/jmap-client-ts'

import {
  CALENDAR_EVENT_HEADER,
  type CalendarEventHeader
} from '@common/features/calendar/calendarHeader'
import {
  PRIORITY_HEADERS,
  type PriorityHeaders
} from '@common/features/email/importance'
import type {
  InfiniteQueryOptionsFor,
  QueryOptionsFor
} from '@common/app/queryOptionsTypes'
import { maxCallsInRequest } from '@common/jmap/maxCallsInRequest'
import { getInChunks, isRequestTooLarge } from '@common/jmap/maxObjectsInGet'
import { settle } from '@common/jmap/settle'

import { filterVerdict } from './filterVerdict'

/** Emails fetched per page of the list */
export const EMAIL_LIST_PAGE_SIZE = 30

/** The email properties a list row shows, without its headers */
export const EMAIL_ROW_PROPERTIES = [
  'id',
  'threadId',
  'mailboxIds',
  'keywords',
  'receivedAt',
  'subject',
  'from',
  'to',
  'preview',
  'hasAttachment'
] as const

/**
 * The Message-ID of an email: tells the copies of one message in a thread
 * (in a team mailbox and in the user's folders) apart from its other emails
 */
export type MessageIdentity = Partial<Pick<Email, 'messageId'>>

/**
 * The email properties a list row shows: the fields, the Message-ID, the
 * priority headers and the header of a calendar event
 */
export const EMAIL_LIST_PROPERTIES = [
  ...EMAIL_ROW_PROPERTIES,
  'messageId',
  ...PRIORITY_HEADERS,
  CALENDAR_EVENT_HEADER
] as const

export type EmailListItemData = Pick<
  Email,
  (typeof EMAIL_ROW_PROPERTIES)[number]
> &
  MessageIdentity &
  PriorityHeaders &
  CalendarEventHeader

/**
 * What a list of conversations knows of every email of a listed thread:
 * enough to tell its participants and its state (unread, starred,
 * attachment), to find the email standing for it in a mailbox, and to act
 * on all of them
 */
export const THREAD_MEMBER_PROPERTIES = [
  'id',
  'threadId',
  'mailboxIds',
  'keywords',
  'receivedAt',
  'from',
  'to',
  'hasAttachment',
  'messageId'
] as const

export type ThreadMember = Pick<
  Email,
  Exclude<(typeof THREAD_MEMBER_PROPERTIES)[number], 'messageId'>
> &
  MessageIdentity

export interface EmailListPage {
  emails: EmailListItemData[]
  /** Position of the first email of the page in the query results */
  position: number
  /**
   * Number of query results the page covers: the ids the query returned,
   * then moved by the emails push inserts or removes
   */
  count: number
  total: number | null
  /** No result after this page when it was fetched */
  isLast: boolean
  /** `Email` state the emails of the page are up to date with */
  state: string
  /**
   * Search results: the subject and preview of the emails with the matches
   * marked (`SearchSnippet/get`), by email id
   */
  snippets?: Readonly<Record<string, EmailSnippet>>
  /**
   * Lists of conversations: every email of each thread listed, the oldest
   * first, by thread id (`Thread/get`, then `Email/get` of their ids)
   */
  threads?: Readonly<Record<string, readonly ThreadMember[]>>
  /**
   * Emails the server could not read (their message is lost): listed with
   * their metadata only
   */
  unavailable?: readonly string[]
}

/** The highlighted subject and preview of a search result */
export type EmailSnippet = Pick<SearchSnippet, 'subject' | 'preview'>

export type EmailListData = InfiniteData<EmailListPage, number>

export type ThreadListKey = readonly ['thread', string, 'list', string]

/** What a search asks the server: an `Email/query` filter and its order */
export interface SearchRequest {
  filter: Filter<EmailFilterCondition>
  sort: readonly EmailComparator[]
  /** One row per conversation: its most recent email */
  collapseThreads?: boolean
  /**
   * The list is a folder narrowed by a filter: an email leaving it leaves
   * the list (search results keep it, in its new state)
   */
  mailboxId?: string
  /**
   * The list is narrowed by a filter of the toolbar (unread, starred,
   * attachments), or is a label or the Starred view: an email that stops matching it
   * leaves the list, as tmail-flutter's client-side `filterEmail`. Search
   * results keep it
   */
  isListFiltered?: boolean
}

/** The search request of a `threadKeys.search` key */
export function isSearchRequest(value: unknown): value is SearchRequest {
  return (
    typeof value === 'object' &&
    value !== null &&
    'filter' in value &&
    typeof value.filter === 'object' &&
    value.filter !== null &&
    'sort' in value &&
    Array.isArray(value.sort)
  )
}

export type SearchListKey = readonly ['thread', string, 'search', SearchRequest]

export type ConversationListKey = readonly ['thread', string, 'threads', string]

export type ConversationKey = readonly ['conversation', string, string]

/** The emails of a conversation, and the `Email` state they are at */
export interface ConversationData {
  state: string
  /** Every email of the thread, the oldest first */
  emails: EmailListItemData[]
}

/**
 * Keys of the email lists (thread view). Distinct from the `email` keys of
 * the reading view, so that a list refetch does not refetch the open email.
 */
export const threadKeys = {
  all: (accountId: string): readonly ['thread', string] => [
    'thread',
    accountId
  ],
  list: (accountId: string, mailboxId: string): ThreadListKey => [
    ...threadKeys.all(accountId),
    'list',
    mailboxId
  ],
  /** The conversations of a mailbox: one row per thread */
  threads: (accountId: string, mailboxId: string): ConversationListKey => [
    ...threadKeys.all(accountId),
    'threads',
    mailboxId
  ],
  /** The results of a search, also patched by push and the email actions */
  search: (accountId: string, request: SearchRequest): SearchListKey => [
    ...threadKeys.all(accountId),
    'search',
    request
  ]
}

/** Orders `emails` as `ids`: Email/get does not keep the order of the ids */
export function orderByIds(
  emails: EmailListItemData[],
  ids: readonly string[]
): EmailListItemData[] {
  const byId = new Map(emails.map(email => [email.id, email]))
  return ids.flatMap(id => {
    const email = byId.get(id)
    return email ? [email] : []
  })
}

/** Orders the members of a thread: the oldest first */
export function byReceivedAt<T extends Pick<Email, 'receivedAt'>>(
  left: T,
  right: T
): number {
  return left.receivedAt.localeCompare(right.receivedAt)
}

/**
 * The members of the threads of `listed`, by thread id, the oldest first.
 * A listed email missing from its thread stays one of its members:
 * tmail-backend answers `Thread/get` with `notFound` for some threads whose
 * emails exist.
 */
export function groupThreadMembers(
  listed: readonly ThreadMember[],
  members: readonly ThreadMember[]
): Record<string, ThreadMember[]> {
  const threads: Record<string, ThreadMember[]> = Object.fromEntries(
    listed.map(email => [email.threadId, []])
  )
  for (const member of members) threads[member.threadId]?.push(member)
  for (const email of listed) {
    const list = threads[email.threadId]
    if (list?.some(member => member.id === email.id) === false) list.push(email)
  }
  for (const list of Object.values(threads)) list.sort(byReceivedAt)
  return threads
}

/**
 * Emails of a conversation per `Email/get` when the session does not tell
 * `maxObjectsInGet`, as tmail-flutter (`ThreadConstants.defaultLimit`)
 */
export const THREAD_EMAILS_PER_GET = 20

/** The members `emailIds` of threads, in chunks of `maxObjectsInGet` */
export async function fetchThreadMembersInChunks(
  client: JmapClient,
  accountId: string,
  emailIds: readonly string[],
  signal?: AbortSignal
): Promise<{ list: ThreadMember[] }> {
  return getInChunks(
    client,
    emailIds,
    (builder, chunk) =>
      builder.call('Email/get', {
        accountId,
        ids: chunk,
        properties: [...THREAD_MEMBER_PROPERTIES]
      }),
    { fallbackSize: THREAD_EMAILS_PER_GET, ...(signal ? { signal } : {}) }
  )
}

/**
 * Whether a row `Email/query` returned matches its filter as far as
 * `Email/get` tells: the search index may lag behind the emails (a missed
 * flag update lists a read email under "Unread"). On a list of
 * conversations, one email of the thread matching is enough. `maybe` stays:
 * only the server knows.
 */
export function matchesListFilter(
  filter: Filter<EmailFilterCondition>,
  email: EmailListItemData,
  members: readonly ThreadMember[] | undefined
): boolean {
  return (members ?? [email]).some(
    member => filterVerdict(filter, member) !== 'no'
  )
}

/**
 * Number of results a list shows: the server's total, less the results the
 * loaded pages cover without listing them (a stale index returned them, see
 * `matchesListFilter`)
 */
export function listedTotal(pages: readonly EmailListPage[]): number | null {
  const total = pages[0]?.total ?? null
  if (total === null) return null
  const hidden = pages.reduce(
    (sum, page) => sum + Math.max(0, page.count - page.emails.length),
    0
  )
  return Math.max(0, total - hidden)
}

function toSnippets(
  list: readonly SearchSnippet[]
): Record<string, EmailSnippet> {
  return Object.fromEntries(
    list.map(({ emailId, subject, preview }) => [emailId, { subject, preview }])
  )
}

/** What tmail-backend still reads of an email whose message blob is lost */
const UNAVAILABLE_EMAIL_PROPERTIES = [
  'id',
  'threadId',
  'mailboxIds',
  'keywords',
  'receivedAt'
] as const

function isServerFail(error: unknown): boolean {
  return error instanceof JmapMethodError && error.type === 'serverFail'
}

interface ListedEmails {
  state: string
  list: EmailListItemData[]
  unavailable: string[]
}

/**
 * tmail-backend fails a whole `Email/get` with `serverFail` when the message
 * of one email is lost (linagora/tmail-backend#3285), so after that failure
 * each id gets its own call; the lost ones come back with metadata only, so
 * the others still list.
 */
async function fetchEmailsOneByOne(
  client: JmapClient,
  accountId: string,
  ids: readonly string[],
  signal?: AbortSignal
): Promise<ListedEmails> {
  const options = signal ? { signal } : {}
  const size = maxCallsInRequest((await client.getSession()).capabilities)
  const chunks = Array.from({ length: Math.ceil(ids.length / size) }, (_, n) =>
    ids.slice(n * size, (n + 1) * size)
  )
  const settled = await Promise.all(
    chunks.map(async chunk => {
      const calls = await client.requestSettled(
        builder =>
          chunk.map(id =>
            builder.call('Email/get', {
              accountId,
              ids: [id],
              properties: [...EMAIL_LIST_PROPERTIES]
            })
          ),
        options
      )
      return chunk.flatMap((id, index) => {
        const result = calls[index]
        if (result === undefined) return []
        if (!result.ok && !isServerFail(result.error)) throw result.error
        return [{ id, result }]
      })
    })
  )
  const results = settled.flat()
  const read = results.flatMap(({ result }) => (result.ok ? result.value : []))
  const unavailable = results.flatMap(({ id, result }) =>
    result.ok ? [] : [id]
  )
  const [lost] =
    unavailable.length > 0
      ? await client.request(
          builder => [
            builder.call('Email/get', {
              accountId,
              ids: unavailable,
              properties: [...UNAVAILABLE_EMAIL_PROPERTIES]
            })
          ],
          options
        )
      : [null]
  return {
    state: read[0]?.state ?? lost?.state ?? '',
    list: [
      ...read.flatMap(response => response.list),
      ...(lost?.list ?? []).map(email => ({
        ...email,
        subject: null,
        from: null,
        to: null,
        preview: '',
        hasAttachment: false
      }))
    ],
    unavailable
  }
}

interface ListCalls {
  query: PromiseLike<QueryResponse>
  emails: PromiseLike<{ state: string; list: EmailListItemData[] }>
  snippets: PromiseLike<{ list: SearchSnippet[] }> | null
  threads: PromiseLike<{ list: Pick<Thread, 'emailIds'>[] }> | null
  members: PromiseLike<{ list: ThreadMember[] }> | null
}

export interface ListPageOptions {
  position: number
  limit: number
  /** Asks the server to mark the matches (`SearchSnippet/get`) */
  withSnippets: boolean
}

/**
 * One page of an email list: `Email/query`, then the `Email/get` of its ids
 * and, through back-references, the `SearchSnippet/get` of a search and,
 * for a list showing one row per conversation, the `Thread/get` of the
 * threads listed and the `Email/get` of all their emails (their members,
 * the `emailIds` of the threads, RFC 8620 section 3.7), in one request.
 * Members the server refuses in one call (`requestTooLarge`) are fetched
 * again in chunks of `maxObjectsInGet`. Snippets and members are optional:
 * a server failing on them still lists the emails.
 */
export async function fetchListPage(
  client: JmapClient,
  accountId: string,
  { filter, sort, collapseThreads = false }: SearchRequest,
  { position, limit, withSnippets }: ListPageOptions,
  signal?: AbortSignal
): Promise<EmailListPage> {
  // The calls of the request, to read each one, whether it failed or not
  const calls: { current: ListCalls | null } = { current: null }
  await client.requestSettled(
    builder => {
      const query = builder.call('Email/query', {
        accountId,
        filter,
        sort: sort.length > 0 ? [...sort] : null,
        position,
        limit,
        calculateTotal: true,
        collapseThreads
      })
      const emails = builder.call('Email/get', {
        accountId,
        '#ids': query.ref('/ids'),
        properties: [...EMAIL_LIST_PROPERTIES]
      })
      const snippets = withSnippets
        ? builder.call('SearchSnippet/get', {
            accountId,
            filter,
            '#emailIds': query.ref('/ids')
          })
        : null
      const threads = collapseThreads
        ? builder.call('Thread/get', {
            accountId,
            '#ids': emails.ref('/list/*/threadId')
          })
        : null
      const members = threads
        ? builder.call('Email/get', {
            accountId,
            '#ids': threads.ref('/list/*/emailIds'),
            properties: [...THREAD_MEMBER_PROPERTIES]
          })
        : null
      calls.current = { query, emails, snippets, threads, members }
      return [
        query,
        emails,
        ...(snippets ? [snippets] : []),
        ...(threads ? [threads] : []),
        ...(members ? [members] : [])
      ]
    },
    signal ? { signal } : {}
  )
  if (calls.current === null) throw new Error('The list request was not built')
  const { query, emails, snippets, threads, members: inline } = calls.current
  const [
    queryResult,
    emailsResult,
    snippetsResult,
    threadsResult,
    inlineResult
  ] = await Promise.all([
    settle(query),
    settle(emails),
    snippets === null ? null : settle(snippets),
    threads === null ? null : settle(threads),
    inline === null ? null : settle(inline)
  ])
  // More members than one call takes: fetched again, in chunks
  const membersResult =
    threadsResult?.ok === true &&
    inlineResult?.ok === false &&
    isRequestTooLarge(inlineResult.error)
      ? await settle(
          fetchThreadMembersInChunks(
            client,
            accountId,
            threadsResult.value.list.flatMap(thread => thread.emailIds),
            signal
          )
        )
      : inlineResult
  if (!queryResult.ok) throw queryResult.error
  const { ids } = queryResult.value
  if (!emailsResult.ok && !isServerFail(emailsResult.error)) {
    throw emailsResult.error
  }
  const loaded: ListedEmails = emailsResult.ok
    ? { ...emailsResult.value, unavailable: [] }
    : await fetchEmailsOneByOne(client, accountId, ids, signal)
  const total = queryResult.value.total ?? null
  const next = queryResult.value.position + ids.length
  const fetched = orderByIds(loaded.list, ids)
  const members = membersResult?.ok
    ? groupThreadMembers(fetched, membersResult.value.list)
    : null
  // A stale index may return emails that no longer match: they are not
  // listed, but still count, so that the next page starts where the
  // server's results go on
  const listed = fetched.filter(email =>
    matchesListFilter(filter, email, members?.[email.threadId])
  )
  return {
    emails: listed,
    position: queryResult.value.position,
    count: ids.length,
    total,
    isLast: ids.length < limit || (total !== null && next >= total),
    state: loaded.state,
    ...(loaded.unavailable.length > 0
      ? { unavailable: loaded.unavailable }
      : {}),
    ...(snippetsResult?.ok
      ? { snippets: toSnippets(snippetsResult.value.list) }
      : {}),
    ...(members === null
      ? {}
      : {
          threads: Object.fromEntries(
            listed.map(email => [email.threadId, members[email.threadId] ?? []])
          )
        })
  }
}

/** The order of a mailbox: the most recent first */
export const MAILBOX_SORT: readonly EmailComparator[] = [
  { property: 'receivedAt', isAscending: false }
]

/** One page of the emails of a mailbox, or of its conversations */
export async function fetchEmailListPage(
  client: JmapClient,
  accountId: string,
  mailboxId: string,
  position: number,
  signal: AbortSignal,
  collapseThreads = false
): Promise<EmailListPage> {
  return fetchListPage(
    client,
    accountId,
    { filter: { inMailbox: mailboxId }, sort: MAILBOX_SORT, collapseThreads },
    { position, limit: EMAIL_LIST_PAGE_SIZE, withSnippets: false },
    signal
  )
}

/** Position of the next page, undefined after the last one */
export function getNextPosition(page: EmailListPage): number | undefined {
  return page.isLast ? undefined : page.position + page.count
}

/**
 * The emails of a mailbox, most recent first, page by page: each page is
 * one JMAP request, `Email/query` then `Email/get` of its ids.
 *
 * Push keeps the loaded pages up to date from `Email/changes`
 * (`features/push/`): James has no `Email/queryChanges`.
 */
export function emailListQueryOptions(
  client: JmapClient,
  accountId: string,
  mailboxId: string
): InfiniteQueryOptionsFor<EmailListPage, ThreadListKey, number> {
  return infiniteQueryOptions({
    queryKey: threadKeys.list(accountId, mailboxId),
    queryFn: ({ pageParam, signal }) =>
      fetchEmailListPage(client, accountId, mailboxId, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: getNextPosition
  })
}

/**
 * Keys of the conversations (thread detail). Not under `thread`: their data
 * is no list of pages; push and the keyword updates handle them apart.
 */
export const conversationKeys = {
  all: (accountId: string): readonly ['conversation', string] => [
    'conversation',
    accountId
  ],
  detail: (accountId: string, threadId: string): ConversationKey => [
    ...conversationKeys.all(accountId),
    threadId
  ]
}

/**
 * The opened email alone, when `Thread/get` does not find its thread though
 * the email exists (tmail-backend loses threads at times): a conversation of
 * one message rather than none
 */
async function fetchOpenedEmail(
  client: JmapClient,
  accountId: string,
  threadId: string,
  emailId: string,
  signal: AbortSignal
): Promise<ConversationData> {
  const [emails] = await client.request(
    builder => [
      builder.call('Email/get', {
        accountId,
        ids: [emailId],
        properties: [...EMAIL_LIST_PROPERTIES]
      })
    ],
    { signal }
  )
  return {
    state: emails.state,
    emails: emails.list.filter(email => email.threadId === threadId)
  }
}

/**
 * The emails of a conversation, the oldest first: `Thread/get` and the
 * `Email/get` of its emails (by back-reference) in one request; again in
 * chunks of `maxObjectsInGet`, as tmail-flutter, when the server refuses
 * them in one call. Its thread not found, the opened email `emailId` alone.
 * Push keeps it up to date.
 */
export function conversationQueryOptions(
  client: JmapClient,
  accountId: string,
  threadId: string,
  emailId: string
): QueryOptionsFor<ConversationData, ConversationKey> {
  // emailId is only the fallback of a lost thread: push and the keyword
  // updates find the conversation by its thread alone
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return queryOptions({
    queryKey: conversationKeys.detail(accountId, threadId),
    queryFn: async ({ signal }): Promise<ConversationData> => {
      const [thread, inline] = await client.requestSettled(
        builder => {
          const threads = builder.call('Thread/get', {
            accountId,
            ids: [threadId]
          })
          return [
            threads,
            builder.call('Email/get', {
              accountId,
              '#ids': threads.ref('/list/*/emailIds'),
              properties: [...EMAIL_LIST_PROPERTIES]
            })
          ] as const
        },
        { signal }
      )
      if (!thread.ok) throw thread.error
      if (thread.value.list.length === 0) {
        return fetchOpenedEmail(client, accountId, threadId, emailId, signal)
      }
      if (!inline.ok && !isRequestTooLarge(inline.error)) throw inline.error
      const emails = inline.ok
        ? inline.value
        : await getInChunks(
            client,
            thread.value.list.flatMap(found => found.emailIds),
            (builder, chunk) =>
              builder.call('Email/get', {
                accountId,
                ids: chunk,
                properties: [...EMAIL_LIST_PROPERTIES]
              }),
            { fallbackSize: THREAD_EMAILS_PER_GET, signal }
          )
      return {
        state: emails.state,
        emails: [...emails.list].sort(byReceivedAt)
      }
    }
  })
}
