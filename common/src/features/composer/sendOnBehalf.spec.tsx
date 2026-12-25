import { act, renderHook } from '@testing-library/react'

import {
  clearSendOnBehalf,
  ownIdentityName,
  readSendOnBehalf,
  rememberSendOnBehalf,
  useSendOnBehalfChoice
} from './sendOnBehalf'

describe('useSendOnBehalfChoice', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it('reads the choice again once the owner is known', () => {
    rememberSendOnBehalf('alice@example.com', 'boss@example.com', true)
    const { result, rerender } = renderHook(
      ({ owner }: { owner: string | null }) =>
        useSendOnBehalfChoice('alice@example.com', owner),
      { initialProps: { owner: null as string | null } }
    )
    expect(result.current[0]).toBe(false)

    rerender({ owner: 'boss@example.com' })

    expect(result.current[0]).toBe(true)
  })

  it('reads the choice of the other owner when the owner changes', () => {
    rememberSendOnBehalf('alice@example.com', 'boss@example.com', true)
    const { result, rerender } = renderHook(
      ({ owner }: { owner: string | null }) =>
        useSendOnBehalfChoice('alice@example.com', owner),
      { initialProps: { owner: 'boss@example.com' as string | null } }
    )
    expect(result.current[0]).toBe(true)

    rerender({ owner: 'other@example.com' })

    expect(result.current[0]).toBe(false)
  })

  it('remembers the choice made', () => {
    const { result } = renderHook(() =>
      useSendOnBehalfChoice('alice@example.com', 'boss@example.com')
    )

    act(() => {
      result.current[1](true)
    })

    expect(result.current[0]).toBe(true)
    expect(readSendOnBehalf('alice@example.com', 'boss@example.com')).toBe(true)
  })
})

describe('clearSendOnBehalf', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it('forgets the choices of every user and owner, and nothing else', () => {
    rememberSendOnBehalf('alice@example.com', 'boss@example.com', true)
    rememberSendOnBehalf('bob@example.com', 'other@example.com', true)
    window.localStorage.setItem('twake-mail.theme', 'dark')

    clearSendOnBehalf()

    expect(readSendOnBehalf('alice@example.com', 'boss@example.com')).toBe(
      false
    )
    expect(readSendOnBehalf('bob@example.com', 'other@example.com')).toBe(false)
    expect(window.localStorage.getItem('twake-mail.theme')).toBe('dark')
  })
})

describe('ownIdentityName', () => {
  it('is the name of the identity sending from the user address', () => {
    expect(
      ownIdentityName(
        [
          { name: 'Boss', email: 'boss@example.com' },
          { name: 'Alice Martin', email: 'Alice@Example.com' }
        ],
        'alice@example.com'
      )
    ).toBe('Alice Martin')
  })

  it('is null without such an identity, or when it is named after its address', () => {
    expect(
      ownIdentityName(
        [{ name: 'Boss', email: 'boss@example.com' }],
        'alice@example.com'
      )
    ).toBe(null)
    expect(
      ownIdentityName(
        [{ name: 'alice@example.com', email: 'alice@example.com' }],
        'alice@example.com'
      )
    ).toBe(null)
  })
})
