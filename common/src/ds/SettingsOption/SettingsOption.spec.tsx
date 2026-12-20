import { afterEach, describe, expect, it, vi } from 'vitest'
import { Eye } from '@linagora/twake-icons'
import { radius } from '@linagora/twake-mui'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { renderDs } from '@/ds/testing/renderDs'
import { declaredStyle } from '@common/testing/declaredStyle'

import {
  SettingsOption,
  SettingsOptionGroup,
  SettingsSwitchRow
} from './SettingsOption'

describe('SettingsOption', () => {
  afterEach(resetViewport)

  it.each([
    [1280, 1],
    [1199, 0],
    [800, 0],
    [400, 0]
  ])('at %i px wide, shows %i icon before the text', (width, iconCount) => {
    mockViewport({ width })
    renderDs(
      <SettingsOption
        description="View related emails together"
        toggleLabel="Enable thread"
        isChecked={false}
        onChange={vi.fn()}
        icon={Eye}
      />
    )

    const icons = screen.queryAllByTestId('settings-option-icon')
    expect(icons).toHaveLength(iconCount)
    icons.forEach(icon => {
      expect(icon).toHaveAttribute('aria-hidden', 'true')
    })
    expect(
      screen.getByRole('switch', { name: 'Enable thread' })
    ).toHaveAccessibleDescription('View related emails together')
  })

  it('draws its icon white on a 12 px neutral tile, in every scheme', () => {
    mockViewport({ width: 1280 })
    renderDs(
      <SettingsOption
        description="View related emails together"
        toggleLabel="Enable thread"
        isChecked={false}
        onChange={vi.fn()}
        icon={Eye}
      />
    )

    const tile = screen.getByTestId('settings-option-icon')
    // common.white, not primary.contrastText, which is dark in dark mode
    expect(declaredStyle(tile, 'color')).toBe(
      'var(--twake-palette-common-white)'
    )
    expect(getComputedStyle(tile).borderRadius).toBe(radius.lg)
  })

  it('names its switch by its label and describes it by its text', async () => {
    const onChange = vi.fn()
    renderDs(
      <SettingsOptionGroup title="Inbox">
        <SettingsOption
          description="View related emails together"
          toggleLabel="Enable thread"
          isChecked={false}
          onChange={onChange}
        />
      </SettingsOptionGroup>
    )

    const toggle = screen.getByRole('switch', { name: 'Enable thread' })
    expect(toggle).toHaveAccessibleDescription('View related emails together')
    expect(screen.getByRole('region', { name: 'Inbox' })).toContainElement(
      toggle
    )
    await userEvent.click(screen.getByText('Enable thread'))
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('says what the choice made costs under the switch, as it appears', async () => {
    function Option(): ReactElement {
      const [isChecked, setChecked] = useState(false)
      return (
        <SettingsOption
          description="Show them without asking"
          toggleLabel="Show remote images"
          isChecked={isChecked}
          onChange={setChecked}
          warning={isChecked ? 'You can be tracked' : null}
        />
      )
    }
    renderDs(<Option />)
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()

    const toggle = screen.getByRole('switch', { name: 'Show remote images' })
    await userEvent.click(toggle)

    // In the live region kept in the page, so that it is announced
    expect(status).toHaveTextContent('You can be tracked')
    expect(toggle).toHaveAccessibleDescription(
      'Show them without asking You can be tracked'
    )

    await userEvent.click(toggle)
    expect(status).toBeEmptyDOMElement()
  })

  it('links to a page that tells more, in a new tab', () => {
    renderDs(
      <SettingsOption
        description="Sent to the AI service"
        toggleLabel="Enable AI"
        isChecked={false}
        onChange={vi.fn()}
        link={{
          href: 'https://example.com/privacy',
          label: 'Privacy notice',
          accessibleName: 'Privacy notice (opens in a new tab)'
        }}
      />
    )

    const link = screen.getByRole('link', {
      name: 'Privacy notice (opens in a new tab)'
    })
    expect(link).toHaveAttribute('href', 'https://example.com/privacy')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveTextContent('Privacy notice')
  })

  it('has no link by default', () => {
    renderDs(
      <SettingsOption
        description="View related emails together"
        toggleLabel="Enable thread"
        isChecked={false}
        onChange={vi.fn()}
      />
    )

    expect(screen.queryByRole('link')).toBe(null)
  })

  it('names the switch of a row by its title', async () => {
    const onChange = vi.fn()
    renderDs(
      <SettingsSwitchRow
        title="Keep a copy in Inbox"
        description="Store forwarded emails"
        isChecked
        onChange={onChange}
      />
    )

    const toggle = screen.getByRole('switch', { name: 'Keep a copy in Inbox' })
    expect(toggle).toHaveAccessibleDescription('Store forwarded emails')
    await userEvent.click(toggle)
    expect(onChange).toHaveBeenCalledWith(false)
  })
})
