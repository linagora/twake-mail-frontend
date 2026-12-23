import { describe, expect, it, vi } from 'vitest'
import { Identities } from '@linagora/twake-icons'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import {
  SettingsMenuGroups,
  SettingsMenuItem,
  SettingsMenuList,
  SettingsMenuTitle
} from './SettingsMenu'

describe('SettingsMenu', () => {
  it('lists its entries, the selected one marked as the current page', async () => {
    const onClick = vi.fn()
    renderDs(
      <nav aria-labelledby="title">
        <SettingsMenuGroups>
          <SettingsMenuTitle id="title">Manage account</SettingsMenuTitle>
          <SettingsMenuList>
            <SettingsMenuItem icon={Identities} label="Profiles" isSelected />
          </SettingsMenuList>
          <SettingsMenuTitle>More</SettingsMenuTitle>
          <SettingsMenuList>
            <SettingsMenuItem
              icon={Identities}
              label="Sign out"
              onClick={onClick}
            />
          </SettingsMenuList>
        </SettingsMenuGroups>
      </nav>
    )

    expect(
      screen.getByRole('navigation', { name: 'Manage account' })
    ).toBeVisible()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Profiles' })).toHaveAttribute(
      'aria-current',
      'page'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
