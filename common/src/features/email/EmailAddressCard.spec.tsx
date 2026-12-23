import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'

import { ComposerProvider } from '@common/features/composer/ComposerProvider'
// Loaded up front: the provider loads it lazily, which takes longer than the
// wait for the composer on a loaded CI runner
import '@common/features/composer/ComposerForm'
import { makeFakeJmapServer } from '@common/testing/fakeJmapServer'
import { FAKE_LINAGORA_CAPABILITIES } from '@common/testing/fakeLinagora'
import { resolveConfig, type AppConfig } from '@common/config/config'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { readAddressDrag } from './addressDrag'
import { EmailAddressCard } from './EmailAddressCard'

const BOB = { name: 'Bob', email: 'bob@example.com' }

function makeConfig(source: Record<string, string>): AppConfig {
  const result = resolveConfig(
    {
      SERVER_URL: 'https://jmap.example.com',
      AUTH_MODE: 'basic',
      APP_VERSION: '1.2.3',
      ...source
    },
    'https://mail.example.com',
    () => undefined
  )
  if (!result.ok) throw new Error(result.errors.join(', '))
  return result.value
}

function RuleTarget(): React.ReactElement {
  return <p>Rules page</p>
}

describe('EmailAddressCard', () => {
  it('copies the address', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <EmailAddressCard address={BOB}>Bob</EmailAddressCard>,
      {
        withJmapSession: true
      }
    )

    await user.click(await screen.findByRole('button', { name: 'Bob' }))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Copy email'
      })
    )

    expect(await navigator.clipboard.readText()).toBe('bob@example.com')
    // Announced from the card (a modal: the rest of the page is hidden from
    // screen readers), drawn out of it
    const card = screen.getByRole('dialog')
    expect(await within(card).findByRole('status')).toHaveTextContent(
      'Email address copied'
    )
    expect(card).not.toContainElement(screen.getByTestId('toast'))
  })

  it('opens the rule creator for the address when the server has rules', async () => {
    renderWithProviders(
      <EmailAddressCard address={BOB}>Bob</EmailAddressCard>,
      {
        withJmapSession: true,
        jmapServer: makeFakeJmapServer({
          capabilities: FAKE_LINAGORA_CAPABILITIES
        }),
        routes: <Route path="/settings/email-rules" element={<RuleTarget />} />
      }
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Bob' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Create a rule with this email' })
    )

    expect(await screen.findByText('Rules page')).toBeVisible()
  })

  it('offers no rule without the filter extension', async () => {
    renderWithProviders(
      <EmailAddressCard address={BOB}>Bob</EmailAddressCard>,
      {
        withJmapSession: true
      }
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Bob' }))

    expect(
      screen.queryByRole('button', { name: 'Create a rule with this email' })
    ).toBe(null)
  })

  it('writes to the address in a new message', async () => {
    renderWithProviders(
      <ComposerProvider>
        <EmailAddressCard address={BOB}>Bob</EmailAddressCard>
      </ComposerProvider>,
      { withJmapSession: true }
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Bob' }))
    await userEvent.click(screen.getByRole('button', { name: 'Compose email' }))

    const composer = await screen.findByRole('dialog', { name: 'New message' })
    expect(
      await within(composer).findByRole('button', { name: /bob@example.com/ })
    ).toBeVisible()
  })

  it('shows the avatar, the name and the address in a named dialog', async () => {
    renderWithProviders(
      <EmailAddressCard address={BOB}>Bob</EmailAddressCard>,
      { withJmapSession: true }
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Bob' }))

    const card = await screen.findByRole('dialog', { name: 'Bob' })
    expect(within(card).getByText('bob@example.com')).toBeVisible()
    expect(within(card).getByText('BO')).toBeInTheDocument()
  })

  it('names the dialog by the address when there is no name', async () => {
    renderWithProviders(
      <EmailAddressCard address={{ name: null, email: 'eve@example.com' }}>
        eve@example.com
      </EmailAddressCard>,
      { withJmapSession: true }
    )

    await userEvent.click(
      await screen.findByRole('button', { name: 'eve@example.com' })
    )

    expect(
      await screen.findByRole('dialog', { name: 'eve@example.com' })
    ).toBeVisible()
  })

  it('closes on Escape and gives the focus back to the address', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <EmailAddressCard address={BOB}>Bob</EmailAddressCard>,
      { withJmapSession: true }
    )
    const trigger = await screen.findByRole('button', { name: 'Bob' })

    await user.click(trigger)
    const card = await screen.findByRole('dialog', { name: 'Bob' })
    expect(card).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
    expect(trigger).toHaveFocus()
  })

  it('closes with its close button', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <EmailAddressCard address={BOB}>Bob</EmailAddressCard>,
      { withJmapSession: true }
    )

    await user.click(await screen.findByRole('button', { name: 'Bob' }))
    await user.click(await screen.findByRole('button', { name: 'Close' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
  })

  it('offers neither an invitation nor a chat, even with Calendar and Chat configured', async () => {
    renderWithProviders(
      <EmailAddressCard address={BOB}>Bob</EmailAddressCard>,
      {
        withJmapSession: true,
        config: makeConfig({
          CALENDAR_SPA_URL: 'https://calendar.example.com',
          CHAT_SPA_URL: 'https://chat.example.com/#/chat/@{target}'
        })
      }
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Bob' }))

    expect(
      within(await screen.findByRole('dialog')).queryAllByRole('link')
    ).toEqual([])
  })

  it('is a mailto link opening the card, not the mail program, in running text', async () => {
    renderWithProviders(
      <EmailAddressCard address={BOB} isInline>
        Bob
      </EmailAddressCard>,
      { withJmapSession: true }
    )

    const link = await screen.findByRole('link', { name: 'Bob' })
    expect(link).toHaveAttribute('href', 'mailto:bob@example.com')
    expect(link).toHaveAttribute('aria-haspopup', 'dialog')
    await userEvent.click(link)

    expect(await screen.findByRole('dialog', { name: 'Bob' })).toBeVisible()
  })

  it('can be dragged, carrying the address to copy', async () => {
    renderWithProviders(
      <EmailAddressCard address={BOB}>Bob</EmailAddressCard>,
      { withJmapSession: true }
    )
    const data = new Map<string, string>()
    const transfer = {
      effectAllowed: 'all',
      setData: (type: string, value: string) => {
        data.set(type, value)
      },
      getData: (type: string) => data.get(type) ?? ''
    }
    const dataTransfer = transfer as Partial<DataTransfer> as DataTransfer

    const button = await screen.findByRole('button', { name: 'Bob' })
    expect(button).toHaveAttribute('draggable', 'true')
    fireEvent.dragStart(button, { dataTransfer })

    expect(readAddressDrag(dataTransfer)).toEqual(BOB)
    expect(dataTransfer.effectAllowed).toBe('copy')
    expect(data.get('text/plain')).toBe('Bob <bob@example.com>')
  })
})
