import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { resolveConfig, type AppConfig } from '@common/config/config'
import { READ_BACKGROUND_PREFERENCE_STORAGE_KEY } from '@common/features/settings/readBackgroundPreference'
import { SPLIT_VIEW_PREFERENCE_STORAGE_KEY } from '@common/features/settings/splitViewPreference'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { PersonalizeDialog } from './PersonalizeDialog'
import { PERSONALIZED_STORAGE_KEY } from './personalizeSteps'

function makeConfig(source: Record<string, unknown>): AppConfig {
  const result = resolveConfig(
    { SERVER_URL: 'https://jmap.example.com', AUTH_MODE: 'basic', ...source },
    'https://mail.example.com'
  )
  if (!result.ok) throw new Error('invalid test configuration')
  return result.value
}

function renderDialog(isEnabled = true): void {
  renderWithProviders(<PersonalizeDialog />, {
    withJmapSession: true,
    config: makeConfig(isEnabled ? { PERSONALIZE_DIALOG_ENABLED: 'true' } : {})
  })
}

function seenSteps(): unknown {
  return JSON.parse(window.localStorage.getItem(PERSONALIZED_STORAGE_KEY) ?? '')
}

describe('PersonalizeDialog', () => {
  beforeEach(() => {
    window.localStorage.removeItem(PERSONALIZED_STORAGE_KEY)
  })
  afterEach(() => {
    window.localStorage.removeItem(READ_BACKGROUND_PREFERENCE_STORAGE_KEY)
    window.localStorage.removeItem(SPLIT_VIEW_PREFERENCE_STORAGE_KEY)
  })

  it('never opens unless the deployment turns it on', () => {
    renderDialog(false)

    expect(screen.queryByRole('dialog')).toBe(null)
    expect(window.localStorage.getItem(PERSONALIZED_STORAGE_KEY)).toBe(null)
  })

  it('walks through the unread highlight and the reading pane in pictures, each applied at once, then is seen', async () => {
    renderDialog()

    const dialog = await screen.findByRole('dialog', {
      name: 'Make Twake Mail yours'
    })
    expect(within(dialog).getByText('Step 1 of 2')).toBeInTheDocument()
    expect(
      within(dialog).getByRole('heading', { name: 'Highlight unread emails' })
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText(
        'Use a distinct background color to differentiate unread emails from read emails.'
      )
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('img', {
        name: 'The email list, read emails on a tinted background'
      })
    ).toHaveAttribute(
      'src',
      '/assets/images/personalize/highlight-unread-on-light.webp'
    )
    await userEvent.click(
      within(dialog).getByTestId('personalize-highlight-unread-on')
    )
    expect(
      window.localStorage.getItem(READ_BACKGROUND_PREFERENCE_STORAGE_KEY)
    ).toBe('true')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Next' }))
    await userEvent.click(
      within(dialog).getByRole('img', {
        name: 'An open email beside the email list'
      })
    )
    expect(window.localStorage.getItem(SPLIT_VIEW_PREFERENCE_STORAGE_KEY)).toBe(
      'true'
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back' }))
    expect(within(dialog).getByText('Step 1 of 2')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Next' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }))

    expect(screen.queryByRole('dialog')).toBe(null)
    expect(seenSteps()).toEqual(['highlight-unread', 'split-view'])
  })

  it('counts the steps shown as seen when closed with Escape, not the next ones', async () => {
    renderDialog()

    await screen.findByRole('dialog', { name: 'Make Twake Mail yours' })
    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBe(null)
    expect(seenSteps()).toEqual(['highlight-unread'])
  })

  it('opens again for a step not seen yet only', async () => {
    window.localStorage.setItem(
      PERSONALIZED_STORAGE_KEY,
      JSON.stringify(['theme', 'split-view'])
    )
    renderDialog()

    const dialog = await screen.findByRole('dialog', {
      name: 'Make Twake Mail yours'
    })
    expect(within(dialog).getByText('Step 1 of 1')).toBeInTheDocument()
    expect(
      within(dialog).getByRole('radiogroup', {
        name: 'Highlight unread emails'
      })
    ).toBeInTheDocument()
  })

  it('does not open on a phone, its steps left for a desktop', () => {
    mockViewport({ width: 390, touch: true })
    renderDialog()

    expect(screen.queryByRole('dialog')).toBe(null)
    expect(window.localStorage.getItem(PERSONALIZED_STORAGE_KEY)).toBe(null)
    resetViewport()
  })
})
