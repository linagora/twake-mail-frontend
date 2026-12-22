import { useState } from 'react'

import { identityDisplayName } from '@common/features/identities/identityName'
import type { IdentitySummary } from '@common/features/identities/queries'

/**
 * Whether the user, delegate of a mailbox whose owner lets them send as
 * them, chose to send on their behalf instead (`Sender`): kept in the
 * browser, per user and owner, for the next messages
 */
const STORAGE_PREFIX = 'twake-mail:send-on-behalf'

function storageKey(user: string, owner: string): string {
  return `${STORAGE_PREFIX}:${user.toLowerCase()}:${owner.toLowerCase()}`
}

export function readSendOnBehalf(user: string, owner: string): boolean {
  try {
    return window.localStorage.getItem(storageKey(user, owner)) === 'true'
  } catch {
    return false
  }
}

export function rememberSendOnBehalf(
  user: string,
  owner: string,
  isOnBehalf: boolean
): void {
  try {
    if (isOnBehalf) {
      window.localStorage.setItem(storageKey(user, owner), 'true')
    } else {
      window.localStorage.removeItem(storageKey(user, owner))
    }
  } catch {
    // Storage full or refused: the choice lives for this composer only
  }
}

/**
 * The name the user goes by, from their identity sending from their own
 * address (`user`): null when there is none, or it has no name
 */
export function ownIdentityName(
  identities: readonly Pick<IdentitySummary, 'name' | 'email'>[],
  user: string
): string | null {
  const own = identities.find(
    identity => identity.email.trim().toLowerCase() === user.toLowerCase()
  )
  return own === undefined ? null : identityDisplayName(own)
}

/**
 * The remembered choice of the user for this owner, and how to change it
 * (kept for the next messages): read again when the user or the owner
 * changes, as when the owner's account becomes known after the first render
 */
export function useSendOnBehalfChoice(
  user: string,
  owner: string | null
): [boolean, (isOnBehalf: boolean) => void] {
  const key =
    owner === null ? null : `${user.toLowerCase()}\n${owner.toLowerCase()}`
  const read = (): boolean =>
    owner === null ? false : readSendOnBehalf(user, owner)
  const [choice, setChoice] = useState(() => ({ key, isOn: read() }))
  // Adjusted while rendering, as React advises for state derived from props
  if (choice.key !== key) setChoice({ key, isOn: read() })
  const choose = (isOnBehalf: boolean): void => {
    if (owner === null) return
    setChoice({ key, isOn: isOnBehalf })
    rememberSendOnBehalf(user, owner, isOnBehalf)
  }
  return [choice.key === key && choice.isOn, choose]
}
