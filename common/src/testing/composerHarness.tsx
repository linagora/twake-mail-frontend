import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import type { AppConfig } from '@common/config/config'
import type { AuthService } from '@common/features/auth/types'
import {
  ComposerProvider,
  useComposer
} from '@common/features/composer/ComposerProvider'
// Loaded up front: the provider loads it lazily, which takes longer than the
// wait for the composer on a loaded CI runner under Vitest
import '@common/features/composer/ComposerForm'
import { PlatformProvider } from '@common/features/platform/PlatformProvider'

import { makeFakeJmapServer, type FakeJmapServer } from './fakeJmapServer'
import { renderWithProviders } from './renderWithProviders'

// What the specs of ComposerForm share: they are split in several files, each
// in a fresh jsdom (one file of them all grew its heap until its last tests,
// the attachments, went over their timeout on a loaded machine; #368)

/** The addresses of the "Open mailto" button, a list of guests */
export const MAILTO_RECIPIENTS = Array.from(
  { length: 300 },
  (_, index) => `guest${index + 1}@example.com`
)

function Opener(): ReactElement {
  const { openComposer } = useComposer()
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
          openComposer({ draftId: 'draft-1' })
        }}
      >
        Open draft
      </button>
      <button
        type="button"
        onClick={() => {
          openComposer({ templateId: 'template-1' })
        }}
      >
        Open template
      </button>
      <button
        type="button"
        onClick={() => {
          openComposer({ templateId: 'template-1', asTemplate: true })
        }}
      >
        Edit template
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
          openComposer({
            mailto: {
              to: MAILTO_RECIPIENTS,
              cc: [],
              bcc: [],
              subject: null,
              body: null
            }
          })
        }}
      >
        Open mailto
      </button>
      {(['reply', 'replyAll', 'forward'] as const).map(action => (
        <button
          key={action}
          type="button"
          onClick={() => {
            openComposer({ reply: { emailId: 'source-1', action } })
          }}
        >
          {`Answer ${action}`}
        </button>
      ))}
    </>
  )
}

export function renderComposer(
  jmapServer: FakeJmapServer = makeFakeJmapServer(),
  /** A configuration and a signed-in user: the client of their Workplace */
  workplace: { config: AppConfig; authService: AuthService } | null = null
): ReturnType<typeof renderWithProviders> {
  const composer = (
    <ComposerProvider>
      <Opener />
    </ComposerProvider>
  )
  return renderWithProviders(
    workplace === null ? (
      composer
    ) : (
      <PlatformProvider>{composer}</PlatformProvider>
    ),
    { jmapServer, withJmapSession: true, ...workplace }
  )
}

export async function openComposer(name = 'Compose'): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name }))
  const editor = await screen.findByRole('textbox', { name: 'Message body' })
  const composer = editor.closest('[role="dialog"]')
  if (!(composer instanceof HTMLElement)) throw new Error('No composer')
  // Opening moves the focus into the composer, a moment after it shows; a
  // click meanwhile would be undone by it (the body folds the recipients)
  await waitFor(() => {
    expect(composer.contains(document.activeElement)).toBe(true)
  })
  return composer
}

export async function fill(
  composer: HTMLElement,
  { to, subject }: { to?: string; subject?: string }
): Promise<void> {
  if (to !== undefined) {
    await userEvent.type(
      within(composer).getByRole('combobox', { name: 'To' }),
      `${to},`
    )
  }
  if (subject !== undefined) {
    // Pasted: typing it costs about 40 ms a character (a render of the composer each), which
    // a loaded CI runner multiplies
    await userEvent.click(
      within(composer).getByRole('textbox', { name: 'Subject' })
    )
    await userEvent.paste(subject)
  }
}

export function draftsOf(server: FakeJmapServer): typeof server.emails {
  return server.emails.filter(email => 'mailbox-drafts' in email.mailboxIds)
}
