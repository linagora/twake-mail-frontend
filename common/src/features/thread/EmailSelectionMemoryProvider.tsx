import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode
} from 'react'

import type { ListTableScroll } from '@/ds/VirtualizedListTable/VirtualizedListTable'

import type { ConversationOpenState } from './conversationTarget'
import type { EmailListSource } from './emailListSource'

/** What a list has selected (`useEmailSelection`) */
export interface SelectionState {
  ids: ReadonlySet<string>
  /** The last email toggled, where a range starts */
  anchorId: string | null
  isAllInFolder: boolean
}

/**
 * What the last list shown had, kept while the list is unmounted: outside
 * the side by side layout, the open email takes the place of the list,
 * which comes back from scratch
 */
export interface ListMemory<T> {
  /** The value kept for `listKey`, null for another list */
  read: (listKey: string) => T | null
  write: (listKey: string, value: T) => void
  clear: () => void
}

export type EmailSelectionMemory = ListMemory<SelectionState>

function createListMemory<T>(): ListMemory<T> {
  let kept: { listKey: string; value: T } | null = null
  return {
    read: listKey => (kept?.listKey === listKey ? kept.value : null),
    write: (listKey, value) => {
      kept = { listKey, value }
    },
    clear: () => {
      kept = null
    }
  }
}

/**
 * A list shown out of a folder (search results, Starred, a label): what an
 * email opened from it needs to open the next and previous ones
 * (`useEmailViewShortcuts`)
 */
export interface OpenedEmailList {
  /** What it shows, its filter included: the same cache entry */
  source: EmailListSource
  /** The results of a typed query, which leave the cache soon */
  isTransient: boolean
  /** Path of one of its emails */
  emailPath: (emailId: string) => string
  /** Navigation state its rows open their email with */
  openState: ConversationOpenState | undefined
}

interface OpenedEmailListStore {
  get: () => OpenedEmailList | null
  set: (list: OpenedEmailList | null) => void
  subscribe: (listener: () => void) => () => void
}

function createOpenedEmailListStore(): OpenedEmailListStore {
  let current: OpenedEmailList | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => current,
    set: list => {
      if (list === current) return
      current = list
      listeners.forEach(listener => {
        listener()
      })
    },
    subscribe: listener => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}

const EmailSelectionMemoryContext = createContext<EmailSelectionMemory | null>(
  null
)

const EmailListScrollMemoryContext =
  createContext<ListMemory<ListTableScroll> | null>(null)

const OpenedEmailListContext = createContext<OpenedEmailListStore | null>(null)

/**
 * Keeps the selection and the scroll position of the email list while an
 * email opened from it is shown, for them to be there when going back to
 * the list. One list only: showing another one (folder, search, filter)
 * forgets them. Also the last list shown out of a folder, which its emails
 * open the next and previous ones of. Under the signed-in screens, so that
 * signing out forgets them too.
 */
export function EmailSelectionMemoryProvider({
  children
}: {
  children: ReactNode
}): ReactElement {
  const [memory] = useState(createListMemory<SelectionState>)
  const [scrollMemory] = useState(createListMemory<ListTableScroll>)
  const [openedList] = useState(createOpenedEmailListStore)
  return (
    <EmailSelectionMemoryContext.Provider value={memory}>
      <EmailListScrollMemoryContext.Provider value={scrollMemory}>
        <OpenedEmailListContext.Provider value={openedList}>
          {children}
        </OpenedEmailListContext.Provider>
      </EmailListScrollMemoryContext.Provider>
    </EmailSelectionMemoryContext.Provider>
  )
}

/** The memory of the selection, null outside the signed-in screens */
export function useEmailSelectionMemory(): EmailSelectionMemory | null {
  return useContext(EmailSelectionMemoryContext)
}

/** The memory of the scroll position, null outside the signed-in screens */
export function useEmailListScrollMemory(): ListMemory<ListTableScroll> | null {
  return useContext(EmailListScrollMemoryContext)
}

function noListener(): () => void {
  return () => undefined
}

function noList(): null {
  return null
}

/** Keeps the list shown out of a folder; a folder's list gives null */
export function useSetOpenedEmailList(): (
  list: OpenedEmailList | null
) => void {
  return useContext(OpenedEmailListContext)?.set ?? noOpenedListUpdate
}

function noOpenedListUpdate(): void {
  // Outside the signed-in screens: nothing kept
}

/** The last list shown out of a folder, null if none */
export function useOpenedEmailList(): OpenedEmailList | null {
  const store = useContext(OpenedEmailListContext)
  return useSyncExternalStore(
    store?.subscribe ?? noListener,
    store?.get ?? noList
  )
}
