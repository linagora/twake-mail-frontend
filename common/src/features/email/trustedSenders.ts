import { useCallback, useSyncExternalStore } from 'react'

/**
 * Senders whose remote content (images, backgrounds, fonts) the user chose
 * to always show, kept in this browser for each account (issue #1306:
 * another account of the browser does not follow the choice) and
 * forgotten when the session ends.
 *
 * TODO: keep them in the Linagora JMAP settings (`Settings/set`), so that
 * they follow the user on every device.
 */
export const TRUSTED_SENDERS_STORAGE_KEY = 'twake-mail.remote-content.senders'

/** The key of the trusted senders of an account */
export function trustedSendersStorageKey(accountId: string): string {
  return `${TRUSTED_SENDERS_STORAGE_KEY}.${accountId}`
}

type SenderStorage = Pick<Storage, 'getItem' | 'setItem'>

const listeners = new Set<() => void>()
/**
 * Last value read for each key, so that the snapshot is stable between
 * renders
 */
const cache = new Map<
  string,
  { raw: string | null; senders: ReadonlySet<string> }
>()

function normalize(email: string): string {
  return email.trim().toLowerCase()
}

function getStorage(): SenderStorage | null {
  try {
    return window.localStorage
  } catch {
    // Storage disabled by the browser settings
    return null
  }
}

/** The trusted senders of an account, lower-cased */
export function readTrustedSenders(
  accountId: string,
  storage: SenderStorage | null = getStorage()
): ReadonlySet<string> {
  const key = trustedSendersStorageKey(accountId)
  const raw = storage?.getItem(key) ?? null
  const cached = cache.get(key)
  if (cached?.raw === raw) return cached.senders
  let senders = new Set<string>()
  try {
    const parsed: unknown = raw === null ? [] : JSON.parse(raw)
    if (Array.isArray(parsed)) {
      senders = new Set(
        parsed.filter(item => typeof item === 'string').map(normalize)
      )
    }
  } catch {
    // A broken value is as good as none
  }
  cache.set(key, { raw, senders })
  return senders
}

/** Always shows the remote content of `email` for the account from now on */
export function trustSender(
  accountId: string,
  email: string,
  storage: SenderStorage | null = getStorage()
): void {
  const senders = new Set(readTrustedSenders(accountId, storage))
  senders.add(normalize(email))
  try {
    storage?.setItem(
      trustedSendersStorageKey(accountId),
      JSON.stringify([...senders])
    )
  } catch (error: unknown) {
    console.warn('[email] Cannot remember the trusted sender', error)
  }
  listeners.forEach(listener => {
    listener()
  })
}

type ClearableStorage = Pick<Storage, 'key' | 'length' | 'removeItem'>

function getClearableStorage(): ClearableStorage | null {
  try {
    return window.localStorage
  } catch {
    // Storage disabled by the browser settings
    return null
  }
}

function isTrustedSendersKey(key: string | null): key is string {
  return (
    key === TRUSTED_SENDERS_STORAGE_KEY ||
    (key?.startsWith(`${TRUSTED_SENDERS_STORAGE_KEY}.`) ?? false)
  )
}

/**
 * Forgets the trusted senders of every account, when the session ends: they
 * are the user's choice about their correspondents, not a preference of the
 * device. The list kept before it was per account goes too.
 */
export function clearTrustedSenders(
  storage: ClearableStorage | null = getClearableStorage()
): void {
  if (!storage) return
  try {
    const keys: string[] = []
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (isTrustedSendersKey(key)) keys.push(key)
    }
    keys.forEach(key => storage.removeItem(key))
  } catch (error: unknown) {
    console.warn('[email] Cannot forget the trusted senders', error)
  }
  cache.clear()
  listeners.forEach(listener => {
    listener()
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // Another tab trusted a sender, or forgot them all
  const handleStorage = (event: StorageEvent): void => {
    if (event.key === null || isTrustedSendersKey(event.key)) listener()
  }
  window.addEventListener('storage', handleStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', handleStorage)
  }
}

/**
 * Whether the remote content of `email` is always shown for the account,
 * outside React
 */
export function isTrustedSender(accountId: string, email: string): boolean {
  return readTrustedSenders(accountId).has(normalize(email))
}

export interface TrustedSender {
  isTrusted: boolean
  /** Always shows the remote content of this sender */
  trust: () => void
}

/** Whether the remote content of `email` is always shown for the account */
export function useTrustedSender(
  accountId: string,
  email: string | null
): TrustedSender {
  const senders = useSyncExternalStore(subscribe, () =>
    readTrustedSenders(accountId)
  )
  const trust = useCallback(() => {
    if (email !== null) trustSender(accountId, email)
  }, [accountId, email])
  return {
    isTrusted: email !== null && senders.has(normalize(email)),
    trust
  }
}

function domainOf(address: string): string | null {
  const at = address.lastIndexOf('@')
  return at === -1 ? null : normalize(address.slice(at + 1))
}

/**
 * Whether two addresses share their domain: the remote content of a sender
 * of the domain of the user shows without asking (for now: the From of an
 * email can be forged)
 */
export function isSameDomain(sender: string, user: string): boolean {
  const domain = domainOf(sender)
  return domain !== null && domain !== '' && domain === domainOf(user)
}
