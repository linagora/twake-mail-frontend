import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import { THREAD_PREFERENCE_STORAGE_KEY } from '@common/features/settings/threadPreference'
import {
  makeDefaultMailboxes,
  makeFakeJmapServer
} from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import type { TargetEmail } from './planEmailChanges'
import { useRemoveEmails } from './useRemoveEmails'

/** Two deliveries of one mail, through two mailing lists */
const COPIES: TargetEmail[] = ['e1', 'e2'].map(id => ({
  id,
  mailboxIds: { 'mailbox-trash': true },
  keywords: {},
  messageId: ['news@example.com']
}))

function DeleteButton(): ReactElement {
  const removeEmails = useRemoveEmails()
  const handleClick = (): void => {
    void removeEmails(COPIES, 'mailbox-trash')
  }
  return (
    <button type="button" onClick={handleClick}>
      Delete
    </button>
  )
}

async function openConfirmation(): Promise<HTMLElement> {
  renderWithProviders(<DeleteButton />, {
    withJmapSession: true,
    jmapServer: makeFakeJmapServer({ mailboxes: makeDefaultMailboxes() })
  })
  await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  return screen.findByRole('dialog')
}

describe('useRemoveEmails', () => {
  afterEach(() => {
    window.localStorage.removeItem(THREAD_PREFERENCE_STORAGE_KEY)
  })

  it('asks to delete one mail for the copies of a Message-ID, with conversations', async () => {
    expect(await openConfirmation()).toHaveAccessibleName(
      'Delete message forever'
    )
  })

  it('asks to delete each copy without conversations', async () => {
    window.localStorage.setItem(THREAD_PREFERENCE_STORAGE_KEY, 'false')

    expect(await openConfirmation()).toHaveAccessibleName(
      'Delete messages forever'
    )
  })
})
