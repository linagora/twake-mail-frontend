import type { Email, EmailAddress } from '@linagora/jmap-client-ts'

import { initialsOf } from '@/ds/RecipientField/initials'
import {
  endOfRun,
  indexOfPattern,
  matchAllFrom
} from '@common/utils/linearMatch'

// An address written in a display name, as `ceo@bank.com` in
// `"ceo@bank.com" <x@evil.com>`
const ADDRESS_IN_NAME =
  /[^\s<>()[\]"',;:@]+@[^\s<>()[\]"',;:@]+\.[^\s<>()[\]"',;:@]+/y
const ADDRESS_CHAR = /[^\s<>()[\]"',;:@]/g
const ADDRESS_CHARS = /[^\s<>()[\]"',;:@]*/y

/**
 * The addresses written in a text. Linear (ReDoS): a match starts on an
 * address character, and when none starts there, none starts before the end
 * of its run of address characters (the local part of a match starting
 * later in the run would make one start there).
 */
function addressesIn(text: string): string[] {
  return matchAllFrom(text, ADDRESS_IN_NAME, {
    next: from => indexOfPattern(text, ADDRESS_CHAR, from),
    afterFailure: start => endOfRun(text, ADDRESS_CHARS, start)
  }).map(([found]) => found)
}

/**
 * Whether the display name holds another address than the real one, as
 * `"ceo@bank.com" <x@evil.com>`: showing it would pass the sender off as
 * someone else (tmail-flutter#977). The name is read in its NFKC form, so a
 * look-alike at sign or dot (`＠`, `﹫`, `．`, `․`) counts as the ASCII one.
 */
function isSpoofingName(name: string, email: string): boolean {
  const realAddress = email.toLowerCase()
  return addressesIn(name.normalize('NFKC')).some(
    found => found.toLowerCase() !== realAddress
  )
}

/**
 * The display name of an address, trimmed, or `''` when it has none or when
 * it holds another address (the real address is shown instead)
 */
export function addressDisplayName(address: EmailAddress): string {
  const name = address.name?.trim() ?? ''
  return isSpoofingName(name, address.email) ? '' : name
}

/** The name of an address, or the address itself when it has none */
export function formatAddressName(address: EmailAddress): string {
  const name = addressDisplayName(address)
  return name === '' ? address.email : name
}

/**
 * The avatar of an address, the same in the list, the reading view and its
 * card: two initials of its name (of the address without one), the colour
 * drawn from the address
 */
export function addressAvatar(address: EmailAddress | null): {
  text: string
  colorKey: string
} {
  if (address === null) return { text: '', colorKey: '' }
  return {
    text: initialsOf(formatAddressName(address)),
    colorKey: address.email
  }
}

/** `Name <address>`, or the bare address when it has no name */
export function formatAddress(address: EmailAddress): string {
  const name = addressDisplayName(address)
  return name === '' ? address.email : `${name} <${address.email}>`
}

/** The names of a list of addresses, comma separated */
export function formatAddressNames(
  addresses: readonly EmailAddress[] | null
): string {
  return (addresses ?? []).map(formatAddressName).join(', ')
}

/**
 * Who sent an email on behalf of its author (`Sender`, RFC 5322 §3.6.2):
 * the person who wrote a message of a team mailbox, or the delegate of the
 * mailbox it is from. Null when it names no one else than the author.
 */
export function onBehalfSender(
  email: Pick<Email, 'from'> & Partial<Pick<Email, 'sender'>>
): EmailAddress | null {
  const sender = email.sender?.[0] ?? null
  if (sender === null || sender.email === '') return null
  const wanted = sender.email.toLowerCase()
  const isAuthor = (email.from ?? []).some(
    author => author.email.toLowerCase() === wanted
  )
  return isAuthor ? null : sender
}
