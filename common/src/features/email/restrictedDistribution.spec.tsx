import { describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { Outlet, Route, useParams } from 'react-router'

import { ComposerProvider } from '@common/features/composer/ComposerProvider'
import { LabelActionsProvider } from '@common/features/labels/LabelActionsProvider'
import { MailboxPickerProvider } from '@common/features/mailbox/MailboxPickerProvider'
import { ShortcutsProvider } from '@common/features/shortcuts/ShortcutsProvider'
import {
  makeDefaultMailboxes,
  makeEmailWithBody,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'
import { listEmailsOneByOne } from '@common/testing/emailsOneByOne'
import { installFakeLabels } from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { EmailView } from './EmailView'

function MailScreen(): ReactElement {
  return (
    <ShortcutsProvider>
      <ComposerProvider>
        <MailboxPickerProvider>
          <LabelActionsProvider>
            <Outlet />
          </LabelActionsProvider>
        </MailboxPickerProvider>
      </ComposerProvider>
    </ShortcutsProvider>
  )
}

function ViewPage(): ReactElement {
  const { mailboxId = '', emailId = '' } = useParams()
  return (
    <EmailView
      mailboxId={mailboxId}
      emailId={emailId}
      backPath={`/mailbox/${mailboxId}`}
    />
  )
}

const DR_LABEL = {
  id: 'label-dr',
  displayName: 'DR',
  keyword: 'dr',
  color: '#E53935',
  readOnly: true
}

function makeServer({
  hasLabel = true,
  keywords = { $seen: true, dr: true }
}: {
  hasLabel?: boolean
  keywords?: Record<string, true>
} = {}): FakeJmapServer {
  const server = makeFakeJmapServer({
    capabilities: { 'com:linagora:params:jmap:labels': { version: 2 } },
    mailboxes: makeDefaultMailboxes(),
    emails: [
      makeEmailWithBody(
        {
          id: 'e1',
          subject: 'Note',
          keywords,
          blobId: 'blob-e1',
          from: [{ name: 'Bob', email: 'bob@example.com' }],
          to: [{ name: 'Alice', email: 'alice@example.com' }]
        },
        { html: '<p>Hello</p>' }
      )
    ]
  })
  installFakeLabels(server, hasLabel ? [DR_LABEL] : [])
  return server
}

async function openEmail(server: FakeJmapServer): Promise<void> {
  renderWithProviders(<MailScreen />, {
    route: '/mailbox/mailbox-inbox/email/e1',
    path: '/',
    withJmapSession: true,
    jmapServer: server,
    childRoutes: (
      <Route path="mailbox/:mailboxId/email/:emailId" element={<ViewPage />} />
    )
  })
  await screen.findByTestId('email-view-subject')
}

async function openMoreMenu(): Promise<HTMLElement> {
  await userEvent.click(screen.getByTestId('email-view-more-button'))
  return screen.findByRole('menu', { name: 'Message actions' })
}

describe('reading a restricted email', () => {
  listEmailsOneByOne()

  it('says it, and offers neither Forward, Print nor Edit as new', async () => {
    await openEmail(makeServer())

    const banner = await screen.findByTestId(
      'email-restricted-distribution-banner'
    )
    expect(banner).toHaveAccessibleName('Information: Restricted distribution')
    expect(banner).toHaveTextContent(
      'This message can be neither forwarded nor printed.'
    )
    // Part of the page, not announced
    expect(banner).not.toHaveAttribute('role', 'alert')
    expect(banner).not.toHaveAttribute('aria-live')
    expect(screen.getByTestId('reply-email-button')).toBeInTheDocument()
    expect(screen.queryByTestId('forward-email-button')).toBe(null)

    const menu = await openMoreMenu()
    expect(
      within(menu).getByRole('menuitem', { name: 'Reply' })
    ).toBeInTheDocument()
    expect(within(menu).queryByRole('menuitem', { name: 'Forward' })).toBe(null)
    expect(within(menu).queryByRole('menuitem', { name: 'Print' })).toBe(null)
    expect(within(menu).queryByTestId('email-action-edit-as-new')).toBe(null)
    // The restriction is about the mail system: the EML stays
    expect(
      within(menu).getByTestId('email-action-download-eml')
    ).toBeInTheDocument()
  })

  it('does nothing on F', async () => {
    await openEmail(makeServer())
    await screen.findByTestId('email-restricted-distribution-banner')

    await userEvent.keyboard('f')

    expect(screen.queryByTestId('composer')).toBe(null)
  })

  it('shows its label without a way to take it off', async () => {
    await openEmail(makeServer({ keywords: { $seen: true, dr: true } }))

    const chip = await screen.findByTestId('label-chip')
    expect(chip).toHaveTextContent('DR')
    expect(screen.queryByRole('button', { name: 'Remove the label DR' })).toBe(
      null
    )
  })

  it('is an email as any other without the label of the feature', async () => {
    await openEmail(makeServer({ hasLabel: false }))
    await waitFor(() => {
      expect(screen.getByTestId('forward-email-button')).toBeInTheDocument()
    })

    expect(screen.queryByTestId('email-restricted-distribution-banner')).toBe(
      null
    )
    const menu = await openMoreMenu()
    expect(
      within(menu).getByRole('menuitem', { name: 'Print' })
    ).toBeInTheDocument()
    expect(
      within(menu).getByTestId('email-action-edit-as-new')
    ).toBeInTheDocument()
  })

  it('keeps everything on an email that is not restricted', async () => {
    await openEmail(makeServer({ keywords: { $seen: true } }))
    await waitFor(() => {
      expect(screen.getByTestId('forward-email-button')).toBeInTheDocument()
    })

    expect(screen.queryByTestId('email-restricted-distribution-banner')).toBe(
      null
    )
    // F forwards it
    await userEvent.keyboard('f')
    expect(await screen.findByTestId('composer')).toBeInTheDocument()
  })
})
