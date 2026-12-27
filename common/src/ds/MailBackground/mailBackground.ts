// Upstream to twake-ui: no, a colour of the Twake Mail list only (#1292).
import type { ThemeOptions } from '@mui/material/styles'

declare module '@mui/material/styles' {
  interface TypeBackground {
    mail: { read: string }
  }
}

/** The background of a read row of the email list, when it has one */
export const MAIL_READ_BACKGROUND = 'background.mail.read'

const readBackground = (token: string): { palette: object } => ({
  palette: { background: { mail: { read: `var(--twake-palette-${token})` } } }
})

/**
 * The colour schemes of the theme with `background.mail.read`, a colour of
 * each scheme's palette, the nearest to the design of #1292. The contrast
 * scheme names its own: it would take the light one otherwise.
 */
export const MAIL_COLOR_SCHEMES: ThemeOptions['colorSchemes'] = {
  light: readBackground('background-default'),
  dark: readBackground('grey-A900'),
  contrast: readBackground('grey-300')
}
