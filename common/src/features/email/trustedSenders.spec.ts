import { describe, expect, it } from 'vitest'
import {
  clearTrustedSenders,
  isSameDomain,
  readTrustedSenders,
  TRUSTED_SENDERS_STORAGE_KEY,
  trustedSendersStorageKey,
  trustSender
} from './trustedSenders'

type FakeStorage = Pick<
  Storage,
  'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
>

function makeStorage(initial: Record<string, string> = {}): FakeStorage {
  const items = new Map(Object.entries(initial))
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    },
    removeItem: key => {
      items.delete(key)
    },
    key: index => [...items.keys()][index] ?? null,
    get length(): number {
      return items.size
    }
  }
}

describe('trustedSenders', () => {
  it('remembers a trusted sender, whatever its case', () => {
    const storage = makeStorage()

    trustSender('a', ' Bob@Example.com ', storage)
    trustSender('a', 'alice@example.com', storage)

    expect(readTrustedSenders('a', storage)).toEqual(
      new Set(['bob@example.com', 'alice@example.com'])
    )
  })

  it('keeps the trusted senders of each account apart', () => {
    const storage = makeStorage()

    trustSender('a', 'news@example.org', storage)

    expect(readTrustedSenders('a', storage)).toEqual(
      new Set(['news@example.org'])
    )
    expect(readTrustedSenders('b', storage)).toEqual(new Set())
  })

  it('ignores the list kept before it was per account', () => {
    const storage = makeStorage({
      [TRUSTED_SENDERS_STORAGE_KEY]: JSON.stringify(['news@example.org'])
    })

    expect(readTrustedSenders('a', storage)).toEqual(new Set())
  })

  it('ignores a broken stored value', () => {
    const storage = makeStorage({
      [trustedSendersStorageKey('a')]: '{not json'
    })

    expect(readTrustedSenders('a', storage)).toEqual(new Set())
  })

  it('works without storage', () => {
    expect(readTrustedSenders('a', null)).toEqual(new Set())
    expect(() => {
      trustSender('a', 'bob@example.com', null)
    }).not.toThrow()
    expect(() => {
      clearTrustedSenders(null)
    }).not.toThrow()
  })

  it('forgets the trusted senders of every account, the old list too', () => {
    const storage = makeStorage({
      [TRUSTED_SENDERS_STORAGE_KEY]: JSON.stringify(['old@example.org']),
      'twake-mail.search.sort-order': 'oldest'
    })
    trustSender('a', 'news@example.org', storage)
    trustSender('b', 'bank@example.org', storage)

    clearTrustedSenders(storage)

    expect(storage.getItem(TRUSTED_SENDERS_STORAGE_KEY)).toBe(null)
    expect(readTrustedSenders('a', storage)).toEqual(new Set())
    expect(readTrustedSenders('b', storage)).toEqual(new Set())
    expect(storage.getItem('twake-mail.search.sort-order')).toBe('oldest')
  })
})

describe('isSameDomain', () => {
  it('trusts the addresses of the domain of the user, whatever the case', () => {
    expect(isSameDomain('Alice@Example.com', 'bob@example.com')).toBe(true)
    expect(isSameDomain('alice@other.org', 'bob@example.com')).toBe(false)
    expect(isSameDomain('no-domain', 'bob@example.com')).toBe(false)
  })
})
