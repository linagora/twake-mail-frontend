import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'

import { I18nProvider } from './I18nProvider'
import type { SupportedLanguage } from './languages'
import { useI18n } from './useI18n'

function TeamMailboxes(): ReactElement {
  const { t } = useI18n()
  return (
    <>
      <p>{t('sidebar.teamMailboxes')}</p>
      <p>{t('delegation.remove.teamOf', { name: 'Sales' })}</p>
      <p>{t('delegation.switcher.team')}</p>
    </>
  )
}

function renderIn(lang: SupportedLanguage): void {
  render(
    <I18nProvider lang={lang}>
      <TeamMailboxes />
    </I18nProvider>
  )
}

const UNIT_MAILBOXES = {
  en: {
    'sidebar.teamMailboxes': 'Unit mailboxes',
    'delegation.remove.teamOf': 'Leave the unit mailbox %{name}'
  },
  fr: {
    'sidebar.teamMailboxes': "Boîtes d'unité",
    'delegation.remove.teamOf': "Quitter la boîte d'unité %{name}"
  }
}

describe('I18nProvider', () => {
  afterEach(() => {
    delete window.I18N_OVERRIDES
  })

  it('shows the texts of the product without overrides', () => {
    renderIn('en')

    // The category of the sidebar and the label of the mailbox switcher
    expect(screen.getAllByText('Team mailboxes')).toHaveLength(2)
    expect(screen.getByText('Leave the team mailbox Sales')).toBeInTheDocument()
  })

  it('shows the wording of the deployment from window.I18N_OVERRIDES', () => {
    window.I18N_OVERRIDES = UNIT_MAILBOXES

    renderIn('en')

    expect(screen.getByText('Unit mailboxes')).toBeInTheDocument()
    expect(screen.getByText('Leave the unit mailbox Sales')).toBeInTheDocument()
    expect(screen.getByText('Team mailboxes')).toBeInTheDocument()
  })

  it('shows another language once its texts are loaded, and nothing before', async () => {
    renderIn('de')

    expect(screen.queryByText('Team-mailboxes')).toBe(null)
    expect(
      await screen.findByText('Team-Postfach Sales verlassen')
    ).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('de')
  })

  it('applies the overrides of the language of the user', async () => {
    window.I18N_OVERRIDES = UNIT_MAILBOXES

    renderIn('fr')

    expect(await screen.findByText("Boîtes d'unité")).toBeInTheDocument()
    expect(
      screen.getByText("Quitter la boîte d'unité Sales")
    ).toBeInTheDocument()
    expect(screen.getByText("Boîtes d'équipe")).toBeInTheDocument()
  })
})
