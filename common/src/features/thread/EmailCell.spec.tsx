import { afterEach, describe, expect, it, type Mock, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'

import {
  addressAvatar,
  formatAddressNames
} from '@common/features/email/addresses'
import type * as Addresses from '@common/features/email/addresses'
import type { EmailActionId } from '@common/features/emailActions/emailActionItems'
import type { ListQuickActionId } from '@common/features/settings/listQuickActions'
import { makeEmail } from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import type { ScreenSize } from '@/ds/useScreenSize/useScreenSize'

import { EmailCell, type EmailColumnId } from './EmailCell'

vi.mock('@common/features/email/addresses', async () => {
  const actual = await vi.importActual<typeof Addresses>(
    '@common/features/email/addresses'
  )
  return {
    ...actual,
    addressAvatar: vi.fn(actual.addressAvatar),
    formatAddressNames: vi.fn(actual.formatAddressNames)
  }
})

const row = { ...makeEmail({ id: 'email-1' }), snippet: null, thread: null }

function renderCell(
  column: EmailColumnId,
  {
    screenSize = 'desktop',
    cellRow = row
  }: {
    screenSize?: ScreenSize
    cellRow?: ComponentProps<typeof EmailCell>['row']
  } = {}
): void {
  renderWithProviders(
    <div data-testid={`cell-${column}`}>
      <EmailCell
        getEmailPath={id => `/mailbox/inbox/email/${id}`}
        showRecipients={false}
        onToggleStar={vi.fn()}
        onToggleSeen={vi.fn()}
        onRemove={vi.fn()}
        deletesForever={false}
        onOpenMenu={vi.fn()}
        onMove={vi.fn()}
        openEmailId={null}
        screenSize={screenSize}
        isHandheld={false}
        row={cellRow}
        column={{ id: column, label: column }}
      />
    </div>,
    { withJmapSession: true }
  )
}

describe('EmailCell', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  // A table renders the cell once per column: 4 times for a wide row, 2 for
  // a compact one
  it.each<[EmailColumnId, boolean, boolean]>([
    ['lead', false, false],
    ['sender', true, true],
    ['subject', false, true],
    ['trailing', false, false],
    ['select', true, false],
    ['message', false, true]
  ])(
    'builds in the %s column only what it shows (avatar %s, names %s)',
    async (column, hasAvatar, hasNames) => {
      renderCell(column)

      expect(await screen.findByTestId(`cell-${column}`)).toBeInTheDocument()
      expect(vi.mocked(addressAvatar).mock.calls.length > 0).toBe(hasAvatar)
      expect(vi.mocked(formatAddressNames).mock.calls.length > 0).toBe(hasNames)
    }
  )

  // The compact row of a desktop split view, as a tablet
  it.each<[ScreenSize, string]>([
    ['desktop', '8px'],
    ['tablet', '8px'],
    ['mobile', '4px']
  ])(
    'leaves room before the subject of a compact row on a %s (%s)',
    async (screenSize, gap) => {
      renderCell('message', {
        screenSize,
        cellRow: {
          ...row,
          'header:Importance:asText': 'high',
          snippet: null,
          thread: null
        }
      })

      expect(await screen.findByTestId('important-flag-icon')).toHaveStyle({
        marginRight: gap
      })
    }
  )
})

describe('EmailCell quick actions', () => {
  function renderActions({
    quickActions,
    // What the menu of an email of the Inbox offers
    offered = ['move-to-trash', 'mark-as-read', 'star', 'move'],
    onRunAction = vi.fn()
  }: {
    quickActions?: readonly ListQuickActionId[]
    offered?: readonly EmailActionId[]
    onRunAction?: Mock
  }): void {
    renderWithProviders(
      <div data-testid="cell-trailing">
        <EmailCell
          getEmailPath={id => `/mailbox/inbox/email/${id}`}
          showRecipients={false}
          onToggleStar={vi.fn()}
          onToggleSeen={vi.fn()}
          onRemove={vi.fn()}
          deletesForever={false}
          onOpenMenu={vi.fn()}
          onMove={vi.fn()}
          onRunAction={onRunAction}
          quickActions={quickActions}
          getEmailActions={() => new Set(offered)}
          openEmailId={null}
          screenSize="desktop"
          isHandheld={false}
          row={row}
          column={{ id: 'trailing', label: 'trailing' }}
        />
      </div>,
      { withJmapSession: true }
    )
  }

  function buttonNames(cell: HTMLElement): string[] {
    return within(cell)
      .getAllByRole('button')
      .map(button => button.getAttribute('aria-label') ?? '')
  }

  it('shows the buttons the list had before, then More, by default', async () => {
    renderActions({})

    const cell = await screen.findByTestId('cell-trailing')
    expect(buttonNames(cell)).toEqual([
      'Open in new tab',
      'Mark as read',
      'Move message',
      'Move to trash',
      'Message actions'
    ])
  })

  it('shows the actions of the settings in their order, without those the row does not offer', async () => {
    renderActions({
      quickActions: ['spam', 'archive', 'toggle-star', 'label-as'],
      offered: ['mark-as-spam', 'star', 'label-as']
    })

    const cell = await screen.findByTestId('cell-trailing')
    // No Archive here (in Archive, a team mailbox...)
    expect(buttonNames(cell)).toEqual([
      'Mark as spam',
      'Starred',
      'Label as',
      'Message actions'
    ])
    // A toggle keeps its name: aria-pressed carries the state
    expect(
      within(cell).getByTestId('email-list-item-hover-star')
    ).toHaveAttribute('aria-pressed', 'false')
  })

  it('names and draws a button as its choice in Settings > Preferences', async () => {
    renderActions({
      quickActions: ['open-in-new-tab', 'archive', 'move', 'label-as'],
      offered: ['archive', 'move', 'label-as']
    })

    const cell = await screen.findByTestId('cell-trailing')
    // The names of the options of the settings (PreferencesSettings.spec)
    expect(buttonNames(cell)).toEqual([
      'Open in new tab',
      'Archive message',
      'Move message',
      'Label as',
      'Message actions'
    ])
  })

  it('leaves out what the rights of the folder forbid, as the menu', async () => {
    renderActions({
      quickActions: ['toggle-seen', 'toggle-star', 'move', 'remove'],
      // Read only: the menu offers nothing of these
      offered: []
    })

    const cell = await screen.findByTestId('cell-trailing')
    expect(buttonNames(cell)).toEqual(['Message actions'])
  })

  it('stars or unstars as the menu, on the emails the row acts on', async () => {
    const onRunAction = vi.fn()
    renderActions({
      quickActions: ['toggle-star'],
      // A selection with every email starred
      offered: ['unstar'],
      onRunAction
    })

    const star = await screen.findByTestId('email-list-item-hover-star')
    expect(star).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(star)
    expect(onRunAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: row.id }),
      'unstar'
    )
  })

  it('takes the email out of Spam from Spam', async () => {
    const onRunAction = vi.fn()
    renderActions({
      quickActions: ['spam'],
      offered: ['not-spam'],
      onRunAction
    })

    await userEvent.click(await screen.findByTestId('email-list-item-spam'))
    expect(onRunAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'email-1' }),
      'not-spam'
    )
  })

  it('archives the row', async () => {
    const onRunAction = vi.fn()
    renderActions({
      quickActions: ['archive'],
      offered: ['archive'],
      onRunAction
    })

    await userEvent.click(await screen.findByTestId('email-list-item-archive'))
    expect(onRunAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'email-1' }),
      'archive'
    )
  })
})
