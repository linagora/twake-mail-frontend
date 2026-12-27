import { useTheme } from '@linagora/twake-mui'
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'

import { AppProviders } from './AppProviders'
import { makeQueryClient } from './queryClient'

function ReadBackgrounds(): ReactElement {
  const { colorSchemes } = useTheme()
  return (
    <output data-testid="read-backgrounds">
      {JSON.stringify({
        light: colorSchemes.light?.palette.background.mail.read,
        dark: colorSchemes.dark?.palette.background.mail.read,
        contrast: colorSchemes.contrast?.palette.background.mail.read
      })}
    </output>
  )
}

describe('AppProviders', () => {
  it('gives each colour scheme its own background of the read rows, the contrast one too', () => {
    render(
      <AppProviders lang="en" queryClient={makeQueryClient()}>
        <ReadBackgrounds />
      </AppProviders>
    )

    expect(
      JSON.parse(screen.getByTestId('read-backgrounds').textContent)
    ).toEqual({
      light: 'var(--twake-palette-background-default)',
      dark: 'var(--twake-palette-grey-A900)',
      contrast: 'var(--twake-palette-grey-300)'
    })
  })
})
