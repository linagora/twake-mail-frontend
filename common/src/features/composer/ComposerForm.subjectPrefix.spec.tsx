import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { SupportedLanguage } from '@common/i18n/languages'
import { renderComposer } from '@common/testing/composerHarness'
import {
  makeEmailWithBody,
  makeFakeJmapServer,
  type FakeJmapServer
} from '@common/testing/fakeJmapServer'

// James threads an answer with its source only when their base subjects
// match, and it drops only Re:, Fw: and Fwd: from them (RFC 5256): the
// subject of an answer never takes the prefix of the UI language

function serverWithSource(subject: string): FakeJmapServer {
  return makeFakeJmapServer({
    emails: [
      makeEmailWithBody(
        {
          id: 'source-1',
          subject,
          from: [{ name: 'Emma', email: 'emma@example.com' }],
          to: [{ name: null, email: 'alice@example.com' }],
          messageId: ['plans@example.com']
        },
        { html: '<p>The plans</p>' }
      )
    ]
  })
}

async function answerSubject(
  subject: string,
  action: 'reply' | 'replyAll' | 'forward',
  lang: SupportedLanguage
): Promise<string> {
  renderComposer(serverWithSource(subject), null, lang)
  await userEvent.click(
    await screen.findByRole('button', { name: `Answer ${action}` })
  )
  const input = await screen.findByTestId('composer-subject-input')
  if (!(input instanceof HTMLInputElement)) throw new Error('No subject')
  return input.value
}

describe('the subject of an answer', () => {
  it.each(['fr', 'de', 'es', 'vi'] as const)(
    'starts with Re: in %s',
    async lang => {
      expect(await answerSubject('Plans', 'reply', lang)).toBe('Re: Plans')
    }
  )

  it.each(['fr', 'de', 'es', 'vi'] as const)(
    'starts with Fwd: in %s',
    async lang => {
      expect(await answerSubject('Plans', 'forward', lang)).toBe('Fwd: Plans')
    }
  )

  it('keeps the prefix an Outlook in German or French wrote', async () => {
    expect(await answerSubject('AW: Plans', 'replyAll', 'de')).toBe('AW: Plans')
  })

  it('does not stack a second prefix', async () => {
    expect(await answerSubject('TR: Plans', 'forward', 'fr')).toBe('TR: Plans')
  })
})
