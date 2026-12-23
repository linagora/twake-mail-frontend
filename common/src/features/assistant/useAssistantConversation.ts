import {
  useQuery,
  useQueryClient,
  type QueryClient
} from '@tanstack/react-query'
import type { Label } from '@linagora/jmap-client-ts/linagora'

import { useAuthService } from '@common/features/auth/AuthProvider'
import { emailKeys } from '@common/features/email/queries'
import { useLabels } from '@common/features/labels/queries'
import { mailboxKeys } from '@common/features/mailbox/queries'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useMailboxName } from '@common/features/mailbox/useMailboxName'
import { searchKeys } from '@common/features/search/queries'
import type { SearchFilter } from '@common/features/search/searchFilter'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import {
  settle,
  startTurn,
  NEW_CONVERSATION,
  type ChatAction,
  type ChatFailure,
  type ChatItem,
  type Conversation
} from './conversation'
import {
  answerPendingCall,
  sendAssistantMessage,
  type AssistantError
} from './harnessApi'
import { buildQuestion } from './question'
import {
  assistantKeys,
  callHarness,
  conversationQueryOptions,
  type ConversationKey
} from './queries'

export interface AssistantConversation {
  items: readonly ChatItem[]
  pending: Conversation['pending']
  /** The assistant is working: the first question, or a follow-up */
  isBusy: boolean
  /** Why the last call failed, null when it did not */
  error: AssistantError | null
  /** The failed call can be sent again (not a request that is closed) */
  canRetry: boolean
  draft: string
  setDraft: (draft: string) => void
  /** A reply the user typed */
  reply: (message: string) => void
  /** A quick action: `prompt` goes to the assistant, `label` is what shows */
  ask: (prompt: string, label: string) => void
  decide: (decision: 'approve' | 'refuse') => void
  retry: () => void
  /** Drops the question that waits or is on its way (the card is folded) */
  cancelQuestion: () => void
}

function logError(error: unknown): void {
  console.error('[assistant] Cannot refresh the mail', error)
}

/** What an action of the assistant may have changed */
function refreshMail(queryClient: QueryClient, accountId: string): void {
  for (const queryKey of [
    emailKeys.all(accountId),
    mailboxKeys.all(accountId),
    searchKeys.all(accountId)
  ]) {
    queryClient.invalidateQueries({ queryKey }).catch(logError)
  }
}

/** The name of a label by its keyword, the keyword itself when unknown */
function labelNameOf(
  labels: readonly Pick<Label, 'keyword' | 'displayName'>[],
  keyword: string
): string {
  return (
    labels.find(candidate => candidate.keyword === keyword)?.displayName ??
    keyword
  )
}

/** The message that opens the conversation, once the names in it are known */
function useQuestion(filter: SearchFilter): {
  question: string
  isReady: boolean
} {
  const { t } = useI18n()
  const mailboxes = useMailboxes()
  const labels = useLabels()
  const getMailboxName = useMailboxName()
  // The names are in the message, so they must be known before it leaves
  const isWaitingForFolders =
    filter.scope.kind === 'mailbox' && mailboxes.isPending
  const isWaitingForLabels =
    filter.label !== null && labels.isPending && labels.fetchStatus !== 'idle'
  const question = buildQuestion(t('assistant.ask'), filter, {
    folder: id => {
      const mailbox = mailboxes.data?.find(candidate => candidate.id === id)
      return mailbox === undefined ? id : getMailboxName(mailbox)
    },
    label: keyword => labelNameOf(labels.data?.list ?? [], keyword)
  })
  return { question, isReady: !isWaitingForFolders && !isWaitingForLabels }
}

/** Why the last call failed, and whether sending it again can help */
function describeFailure(failure: ChatFailure | null): {
  error: AssistantError | null
  canRetry: boolean
} {
  if (failure === null) return { error: null, canRetry: false }
  return { error: failure.error, canRetry: failure.error !== 'closed' }
}

type Send = Extract<ChatAction, { kind: 'send' }>

/** Sends a failed call again, the way that can succeed */
function retryFailure(
  failure: ChatFailure | null,
  writer: {
    send: (action: Send) => void
    decide: (decision: 'approve' | 'refuse') => void
    restart: () => void
  }
): void {
  if (failure === null) return
  // The session is gone: sending into it again can only fail
  if (failure.error === 'expired') writer.restart()
  else if (failure.action.kind === 'send') writer.send(failure.action)
  else writer.decide(failure.action.decision)
}

/**
 * What follows the first question: each call writes into the conversation
 * of `key`, the one it started under, so that an answer that comes late
 * lands in its own conversation and never in the one of another search.
 */
function useConversationWriter(
  apiUrl: string,
  key: ConversationKey
): Pick<AssistantConversation, 'setDraft' | 'decide' | 'cancelQuestion'> & {
  send: (action: Send) => void
  retry: (failure: ChatFailure | null) => void
} {
  const auth = useAuthService()
  const queryClient = useQueryClient()
  const { accountId } = useJmapSession()

  const read = (): Conversation | undefined =>
    queryClient.getQueryData<Conversation>(key)
  const write = (to: (current: Conversation) => Conversation): void => {
    // A conversation the cache has let go is not brought back by a late answer
    queryClient.setQueryData<Conversation>(key, current =>
      current === undefined ? undefined : to(current)
    )
  }

  const send = (action: Send): void => {
    const sessionId = read()?.sessionId ?? null
    write(current => startTurn(current, action.bubble, action.typed))
    callHarness(auth, (authorization, fetchFunction) =>
      sendAssistantMessage(
        apiUrl,
        authorization,
        { message: action.message, sessionId },
        { fetchFunction }
      )
    )
      .then(result => {
        write(current => settle(current, result, action))
      })
      .catch(logError)
  }

  const decide = (decision: 'approve' | 'refuse'): void => {
    const pending = read()?.pending
    if (pending === null || pending === undefined) return
    const action: ChatAction = { kind: 'decide', decision }
    write(current => startTurn(current, null, false))
    callHarness(auth, (authorization, fetchFunction) =>
      answerPendingCall(apiUrl, authorization, pending.id, decision, {
        fetchFunction
      })
    )
      .then(result => {
        // An answer after an approval: the action ran, the lists may differ
        if (result.ok && result.value !== null) {
          refreshMail(queryClient, accountId)
        }
        write(current => settle(current, result, action))
      })
      .catch(logError)
  }

  const restart = (): void => {
    queryClient.resetQueries({ queryKey: key, exact: true }).catch(logError)
  }

  return {
    send,
    decide,
    retry: failure => {
      retryFailure(failure, { send, decide, restart })
    },
    setDraft: (draft: string): void => {
      write(current => ({ ...current, draft }))
    },
    cancelQuestion: (): void => {
      queryClient.cancelQueries({ queryKey: key, exact: true }).catch(logError)
    }
  }
}

/**
 * The conversation with the assistant of the Harness at `apiUrl` about a
 * search. It lives in the query cache, under a key made of the account and
 * the search: the first question is the query itself (see
 * `conversationQueryOptions`), and what follows (replies, quick actions,
 * Allow and Refuse) is written into the same entry with `setQueryData`. Once
 * an approved action has answered, the emails, the mailboxes and the search
 * results are fetched again, as the assistant may have moved or deleted some.
 * Nothing is asked while `isEnabled` is false (the card is folded).
 *
 * Used by: SearchAssistantCard
 */
export function useAssistantConversation(
  apiUrl: string,
  filter: SearchFilter,
  isEnabled: boolean
): AssistantConversation {
  const auth = useAuthService()
  const { accountId } = useJmapSession()
  const { question, isReady } = useQuestion(filter)
  const query = useQuery(
    conversationQueryOptions({
      apiUrl,
      auth,
      accountId,
      filter,
      question,
      enabled: isEnabled && isReady
    })
  )
  const writer = useConversationWriter(
    apiUrl,
    assistantKeys.search(accountId, filter)
  )
  const conversation = query.data ?? NEW_CONVERSATION
  const { failure } = conversation
  // A question that waits for its names is already on its way to the user
  const isWaitingForNames = isEnabled && !isReady && query.data === undefined

  return {
    items: conversation.items,
    pending: conversation.pending,
    isBusy: query.isFetching || conversation.isBusy || isWaitingForNames,
    ...describeFailure(failure),
    draft: conversation.draft,
    setDraft: writer.setDraft,
    reply: message => {
      writer.send({ kind: 'send', message, bubble: message, typed: true })
    },
    ask: (prompt, label) => {
      writer.send({
        kind: 'send',
        message: prompt,
        bubble: label,
        typed: false
      })
    },
    decide: writer.decide,
    cancelQuestion: writer.cancelQuestion,
    retry: () => {
      writer.retry(failure)
    }
  }
}
