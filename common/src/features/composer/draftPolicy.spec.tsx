import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import {
  FAKE_ACCOUNT_ID,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { parseSnapshot } from './composerContent'
import {
  clearComposerStorage,
  listComposers,
  resumeComposerStorage
} from './composerStorage'
import { ComposerProvider, useComposer } from './ComposerProvider'
import { DRAFT_IDLE_MS } from './draftPolicy'
// Loaded up front: the provider imports it lazily, and the fake timers would
// time out the wait for the composer before Vitest has loaded the module
import './ComposerForm'

/** Benoit's rule (issue #134), written out so that a change of the constant fails here */
const FIVE_MINUTES = 5 * 60 * 1000

function Opener(): ReactElement {
  const { openComposer, saveUnsaved } = useComposer()
  return (
    <>
      <button
        type="button"
        onClick={() => {
          openComposer()
        }}
      >
        Compose
      </button>
      <button
        type="button"
        onClick={() => {
          openComposer({ asTemplate: true })
        }}
      >
        New template
      </button>
      <button
        type="button"
        onClick={() => {
          void saveUnsaved()
        }}
      >
        Sign out
      </button>
    </>
  )
}

function draftsOf(server: FakeJmapServer): typeof server.emails {
  return server.emails.filter(email => 'mailbox-drafts' in email.mailboxIds)
}

/** Lets the clock run by `ms`, the requests of the app answered meanwhile */
async function pass(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('the save policy of a draft', () => {
  it('waits five minutes of inactivity', () => {
    expect(DRAFT_IDLE_MS).toBe(FIVE_MINUTES)
  })

  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    resumeComposerStorage()
  })

  afterEach(async () => {
    vi.useRealTimers()
    await clearComposerStorage()
  })

  async function openAndType(
    jmapServer: FakeJmapServer
  ): Promise<{ composer: HTMLElement; subject: HTMLElement }> {
    renderWithProviders(
      <ComposerProvider>
        <Opener />
      </ComposerProvider>,
      { jmapServer, withJmapSession: true }
    )
    await user.click(await screen.findByRole('button', { name: 'Compose' }))
    const composer = await screen.findByRole('dialog', { name: 'New message' })
    await within(composer).findByRole('textbox', { name: 'Message body' })
    const subject = within(composer).getByRole('textbox', { name: 'Subject' })
    return { composer, subject }
  }

  it('writes nothing on the server while the user types, then once after the idle delay', async () => {
    const jmapServer = makeFakeJmapServer()
    const { subject } = await openAndType(jmapServer)
    const writes = (): number => jmapServer.callsOf('Email/set').length

    await user.type(subject, 'Hello')
    await pass(FIVE_MINUTES - 1000)
    expect(writes()).toBe(0)

    await pass(1500)
    await waitFor(() => {
      expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
        'Hello'
      ])
    })
    // One creation; nothing to destroy for a first version
    expect(writes()).toBe(1)
  })

  it('waits for the user to stop: each change starts the delay again', async () => {
    const jmapServer = makeFakeJmapServer()
    const { subject } = await openAndType(jmapServer)

    await user.type(subject, 'One')
    await pass(FIVE_MINUTES - 1000)
    await user.type(subject, ' two')
    await pass(FIVE_MINUTES - 1000)
    expect(jmapServer.callsOf('Email/set')).toHaveLength(0)

    await pass(2000)
    await waitFor(() => {
      expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
        'One two'
      ])
    })
  })

  it('writes nothing more while the message is the saved one', async () => {
    const jmapServer = makeFakeJmapServer()
    const { subject } = await openAndType(jmapServer)

    await user.type(subject, 'Same')
    await pass(FIVE_MINUTES + 1000)
    await waitFor(() => {
      expect(draftsOf(jmapServer)).toHaveLength(1)
    })
    const calls = jmapServer.callsOf('Email/set').length

    // Typed and erased: the message is what the server has
    await user.type(subject, 'x')
    await user.type(subject, '{Backspace}')
    await pass(3 * FIVE_MINUTES)
    expect(jmapServer.callsOf('Email/set')).toHaveLength(calls)
  })

  it('replaces the draft by one version per real change, not per keystroke', async () => {
    const jmapServer = makeFakeJmapServer()
    const { subject } = await openAndType(jmapServer)

    await user.type(subject, 'First')
    await pass(FIVE_MINUTES + 1000)
    await waitFor(() => {
      expect(draftsOf(jmapServer)).toHaveLength(1)
    })
    await user.type(subject, ' and second')
    await pass(FIVE_MINUTES + 1000)
    await waitFor(() => {
      expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
        'First and second'
      ])
    })
    // Two creations and one destruction in all
    const sets = jmapServer.callsOf('Email/set')
    expect(sets.filter(call => call.create !== undefined)).toHaveLength(2)
    expect(sets.filter(call => call.destroy !== undefined)).toHaveLength(1)
  })

  it('saves the changes the server does not have before signing out, once', async () => {
    const jmapServer = makeFakeJmapServer()
    const { subject } = await openAndType(jmapServer)
    await user.type(subject, 'Before signing out')
    expect(jmapServer.callsOf('Email/set')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => {
      expect(draftsOf(jmapServer).map(email => email.subject)).toEqual([
        'Before signing out'
      ])
    })
    const calls = jmapServer.callsOf('Email/set').length

    // Saved: nothing more to write
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await pass(1000)
    expect(jmapServer.callsOf('Email/set')).toHaveLength(calls)
  })

  it('never makes a draft of a template being edited, not even before signing out', async () => {
    const jmapServer = makeFakeJmapServer()
    renderWithProviders(
      <ComposerProvider>
        <Opener />
      </ComposerProvider>,
      { jmapServer, withJmapSession: true }
    )
    await user.click(
      await screen.findByRole('button', { name: 'New template' })
    )
    const composer = await screen.findByRole('dialog', { name: 'New template' })
    await within(composer).findByRole('textbox', { name: 'Message body' })
    await user.type(
      within(composer).getByRole('textbox', { name: 'Subject' }),
      'My template'
    )

    await pass(FIVE_MINUTES + 1000)
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await pass(1000)

    expect(jmapServer.callsOf('Email/set')).toHaveLength(0)
    expect(draftsOf(jmapServer)).toEqual([])
  })

  // The text is typed in the editor, which does not render the form: its saves must not depend on it
  it('keeps what is typed in the body in the browser, then on the server after the idle delay', async () => {
    const jmapServer = makeFakeJmapServer()
    const { composer } = await openAndType(jmapServer)
    const body = within(composer).getByRole('textbox', { name: 'Message body' })

    await user.click(body)
    await user.keyboard('Only in the body')
    await pass(1500)
    await waitFor(async () => {
      const stored = await listComposers(FAKE_ACCOUNT_ID)
      expect(
        stored.map(record => parseSnapshot(record.snapshot)?.html ?? '')
      ).toEqual([expect.stringContaining('Only in the body')])
    })
    expect(jmapServer.callsOf('Email/set')).toHaveLength(0)

    await pass(FIVE_MINUTES)
    await waitFor(() => {
      expect(draftsOf(jmapServer)).toHaveLength(1)
    })
    expect(JSON.stringify(draftsOf(jmapServer))).toContain('Only in the body')
  })

  it('starts the delay again at each key typed in the body', async () => {
    const jmapServer = makeFakeJmapServer()
    const { composer } = await openAndType(jmapServer)
    const body = within(composer).getByRole('textbox', { name: 'Message body' })

    await user.click(body)
    await user.keyboard('One')
    await pass(FIVE_MINUTES - 1000)
    await user.keyboard(' two')
    await pass(FIVE_MINUTES - 1000)
    expect(jmapServer.callsOf('Email/set')).toHaveLength(0)

    await pass(2000)
    await waitFor(() => {
      expect(JSON.stringify(draftsOf(jmapServer))).toContain('One two')
    })
  })
})
