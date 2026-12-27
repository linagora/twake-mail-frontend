import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import {
  prepareViewTransition,
  type ViewTransitionDirection
} from '@/ds/ViewTransition/viewTransition'
import { FLAGGED, hasKeyword } from '@common/features/email/keywords'
import { useEmailActions } from '@common/features/emailActions/useEmailActions'
import { useRemoveEmails } from '@common/features/emailActions/useRemoveEmails'
import { useThreadPreference } from '@common/features/settings/threadPreference'
import {
  useShortcuts,
  type ShortcutBindings
} from '@common/features/shortcuts/ShortcutsProvider'
import { OPENED_FROM_LIST } from '@common/features/thread/conversationTarget'
import { emailPath } from '@common/features/thread/EmailCell'
import type { EmailListLocationState } from '@common/features/thread/EmailList'
import {
  emailListSourceQueryOptions,
  mailboxFilterScope,
  mailboxListSource
} from '@common/features/thread/emailListSource'
import { useListFilter } from '@common/features/thread/ListFilterProvider'
import {
  forgetHoveredEmailRow,
  hoveredEmailId
} from '@common/features/thread/hoveredEmailRow'
import { focusedEmailId } from '@common/features/thread/useEmailListShortcuts'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import type { EmailDetail } from './queries'
import { useReplyOptions } from './useReplyOptions'

interface Neighbors {
  /** The email above in the list (more recent) */
  previousId: string | null
  /** The email below (older) */
  nextId: string | null
}

const NO_NEIGHBORS: Neighbors = { previousId: null, nextId: null }

interface KnownNeighbors {
  emailId: string
  neighbors: Neighbors
}

/**
 * The emails around `emailId` in the list of its folder, if any: the list
 * its rows show (conversations, filter), so that both follow one order.
 * Once the email leaves that list (read under the Unread filter, archived…),
 * they stay the ones of the rows shown when it was in it
 */
function useNeighbors(mailboxId: string | null, emailId: string): Neighbors {
  const listed = useListedNeighbors(mailboxId, emailId)
  const [known, setKnown] = useState<KnownNeighbors | null>(null)
  if (
    listed !== null &&
    (known?.emailId !== emailId ||
      known.neighbors.previousId !== listed.previousId ||
      known.neighbors.nextId !== listed.nextId)
  ) {
    setKnown({ emailId, neighbors: listed })
  }
  if (listed !== null) return listed
  return known?.emailId === emailId ? known.neighbors : NO_NEIGHBORS
}

/** The emails around `emailId` in the list, null when it is not listed */
function useListedNeighbors(
  mailboxId: string | null,
  emailId: string
): Neighbors | null {
  const client = useJmapClient()
  const { accountId } = useJmapSession()
  const { isEnabled: collapseThreads } = useThreadPreference()
  const { filter } = useListFilter(
    mailboxId === null ? null : mailboxFilterScope(mailboxId)
  )
  const { data } = useInfiniteQuery({
    ...emailListSourceQueryOptions(
      client,
      accountId,
      mailboxListSource(mailboxId ?? '', filter, collapseThreads)
    ),
    enabled: mailboxId !== null
  })
  return useMemo(() => {
    const ids = (data?.pages ?? []).flatMap(page =>
      page.emails.map(email => email.id)
    )
    const index = ids.indexOf(emailId)
    if (index === -1) return null
    return {
      previousId: ids[index - 1] ?? null,
      nextId: ids[index + 1] ?? null
    }
  }, [data, emailId])
}

export interface EmailViewNavigation {
  /** Opens the email above in the folder, null when there is none */
  openPrevious: (() => void) | null
  /** Opens the email below in the folder, null when there is none */
  openNext: (() => void) | null
}

export interface EmailViewShortcutsOptions {
  emailId: string
  email: EmailDetail | null | undefined
  /** The folder the email is open from, null from search results */
  mailboxId: string | null
  /** The list to go back to */
  backPath: string
  /** Goes back to the list once the email left the folder (by default) */
  leavesWhenMoved?: boolean
  /**
   * The email is shown in its conversation, whose shortcuts archive,
   * delete, star and mark it read or unread, as its menu
   * (`useConversationActions`): these keys are left to it
   */
  isConversation?: boolean
}

/**
 * The keyboard shortcuts of an open email (`j` / `k`, → / ←, open the next /
 * previous one of its folder, Escape goes back to the list, `e` archives,
 * `#` (Delete, Backspace) deletes, `s` stars, `q` marks read, `u` marks
 * unread and goes back to the list; in a conversation, these act on all of
 * it, `useConversationActions`; `r`, `R`, `f` answer the email opened),
 * unless the focus is in the list
 * beside it. Once the email leaves its folder (archived, deleted, moved
 * here or by another client), or is deleted, the view goes back to the
 * list, on the row that took its place. Returns what the "previous" and
 * "next" buttons of the toolbar do (the same moves as `k` and `j`).
 */
export function useEmailViewShortcuts({
  emailId,
  email,
  mailboxId,
  backPath,
  leavesWhenMoved = true,
  isConversation = false
}: EmailViewShortcutsOptions): EmailViewNavigation {
  const navigate = useNavigate()
  const { run } = useEmailActions()
  const removeEmails = useRemoveEmails()
  const neighbors = useNeighbors(mailboxId, emailId)
  const replies = useReplyOptions(email)
  const wasInMailbox = useRef(false)

  const isInMailbox =
    !leavesWhenMoved ||
    (email !== undefined &&
      email !== null &&
      (mailboxId === null || mailboxId in email.mailboxIds))
  useEffect(() => {
    if (isInMailbox) {
      wasInMailbox.current = true
      return
    }
    if (!wasInMailbox.current || email === undefined) return
    wasInMailbox.current = false
    // Without a neighbor known, the list focuses its first row
    const { nextId, previousId } = neighbors
    const focusEmailId = nextId ?? previousId ?? emailId
    void navigate(backPath, {
      state: { focusEmailId } satisfies EmailListLocationState,
      viewTransition: prepareViewTransition('backward')
    })
  }, [isInMailbox, email, emailId, neighbors, backPath, navigate])

  // The next email comes in like an opened one, the previous one the other way
  const open = (
    id: string | null,
    direction: ViewTransitionDirection
  ): void => {
    if (id !== null && mailboxId !== null) {
      void navigate(emailPath(mailboxId, id), {
        state: OPENED_FROM_LIST,
        viewTransition: prepareViewTransition(direction)
      })
    }
  }

  /** Back to the list, the focus on the row of the email (`focusEmailId`) */
  const backToList = (focusEmailId: string): void => {
    // The focus shows the row the next key acts on, until the mouse moves
    forgetHoveredEmailRow()
    void navigate(backPath, {
      state: { focusEmailId } satisfies EmailListLocationState,
      viewTransition: prepareViewTransition('backward')
    })
  }

  // The email shown, not the row the mouse rests on, takes the next keys
  // until the mouse moves
  const openNext = (): void => {
    forgetHoveredEmailRow()
    open(neighbors.nextId, 'forward')
  }
  const openPrevious = (): void => {
    forgetHoveredEmailRow()
    open(neighbors.previousId, 'backward')
  }

  const emailBindings: ShortcutBindings = {
    e: () => {
      if (email) void run({ action: 'archive', emails: [email], mailboxId })
    },
    '#': () => {
      if (email) void removeEmails([email], mailboxId)
    },
    s: () => {
      if (email) {
        void run({
          action: hasKeyword(email, FLAGGED) ? 'unstar' : 'star',
          emails: [email],
          mailboxId
        })
      }
    },
    q: () => {
      if (email) void run({ action: 'markAsRead', emails: [email], mailboxId })
    },
    u: () => {
      if (!email) return
      void run({ action: 'markAsUnread', emails: [email], mailboxId })
      // As tmail-flutter: an email left unread is closed
      backToList(email.id)
    }
  }

  useShortcuts(
    {
      Escape: () => {
        backToList(emailId)
      },
      r: () => {
        replies.open('reply')
      },
      R: () => {
        replies.open('replyAll')
      },
      f: () => {
        replies.open('forward')
      },
      j: openNext,
      ArrowRight: openNext,
      k: openPrevious,
      ArrowLeft: openPrevious
    },
    () => focusedEmailId() === null
  )

  // The actions on the email: a row of the list beside it under the mouse
  // pointer takes them ("shortcuts on the hovered row"); in a conversation,
  // the conversation registers its own, acting on all of it
  useShortcuts(
    isConversation ? {} : emailBindings,
    () => focusedEmailId() === null && hoveredEmailId() === null
  )

  const { previousId, nextId } = neighbors
  return {
    openPrevious:
      previousId === null || mailboxId === null
        ? null
        : () => {
            open(previousId, 'backward')
          },
    openNext:
      nextId === null || mailboxId === null
        ? null
        : () => {
            open(nextId, 'forward')
          }
  }
}
