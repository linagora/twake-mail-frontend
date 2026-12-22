import type { EmailBodyPart } from '@linagora/jmap-client-ts'

import { makeBodyPart } from '@common/testing/fakeJmapServer'

import {
  DESCRIPTION_MAX_LENGTH,
  emailText,
  readCreatedTask,
  safeTaskUrl,
  SELECTION_TITLE_LENGTH,
  taskDraftOfEmail,
  taskDraftOfSelection
} from './taskDraft'

const LINK = 'https://mail.example.com/email/e1'

function body(
  value: string,
  type: 'text/html' | 'text/plain' = 'text/html'
): {
  htmlBody: EmailBodyPart[]
  bodyValues: Record<
    string,
    { value: string; isEncodingProblem: boolean; isTruncated: boolean }
  >
} {
  return {
    htmlBody: [makeBodyPart({ partId: '1', type })],
    bodyValues: {
      '1': { value, isEncodingProblem: false, isTruncated: false }
    }
  }
}

describe('emailText', () => {
  it('keeps the lines of an HTML body, without the quoted history nor the signature', () => {
    const text = emailText(
      body(
        '<div>Hi Zoé,</div><div><br></div>' +
          '<p>Could you update the <b>Q1 roadmap</b>?<br>By Friday.</p>' +
          '<div class="tmail-signature">-- <br>Camille</div>' +
          '<blockquote><p>On Monday, Bob wrote: older things</p></blockquote>'
      )
    )

    expect(text).toBe('Hi Zoé,\n\nCould you update the Q1 roadmap?\nBy Friday.')
  })

  it('keeps a text body as it is, its empty lines one at a time', () => {
    expect(
      emailText(body('Hi Zoé,\r\n\r\n\r\n  Thanks  \r\nCamille', 'text/plain'))
    ).toBe('Hi Zoé,\n\nThanks\nCamille')
  })

  it('is empty without a body', () => {
    expect(emailText({ htmlBody: [], bodyValues: {} })).toBe('')
  })
})

describe('taskDraftOfEmail', () => {
  it('proposes the subject as title, and the email as a quote with its sender and its link', () => {
    const draft = taskDraftOfEmail(
      {
        subject: '  Product committee prep  ',
        from: [{ name: 'Camille Bernard', email: 'camille@example.com' }],
        ...body('<p>Hi Zoé,</p><p>Update the slides.</p>')
      },
      { link: LINK, noSubject: '(No subject)' }
    )

    expect(draft).toEqual({
      title: 'Product committee prep',
      description:
        '> Hi Zoé,\n>\n> Update the slides.\n\n' +
        'Camille Bernard · Product committee prep\n\n' +
        `<${LINK}>`
    })
  })

  it('names an email without a subject, and a sender without a name by its address', () => {
    const draft = taskDraftOfEmail(
      {
        subject: '',
        from: [{ name: null, email: 'camille@example.com' }],
        htmlBody: [],
        bodyValues: {}
      },
      { link: LINK, noSubject: '(No subject)' }
    )

    expect(draft).toEqual({
      title: '(No subject)',
      description: `camille\\@example\\.com · \\(No subject\\)\n\n<${LINK}>`
    })
  })

  it('keeps Markdown from reading the sender and the subject', () => {
    const { description } = taskDraftOfEmail(
      {
        subject: '[Urgent] *Budget* #2027',
        from: [{ name: 'Bob_Dupont', email: 'bob@example.com' }],
        htmlBody: [],
        bodyValues: {}
      },
      { link: LINK, noSubject: '(No subject)' }
    )

    expect(description.split('\n')[0]).toBe(
      'Bob\\_Dupont · \\[Urgent\\] \\*Budget\\* \\#2027'
    )
  })

  it('cuts a long body so that the description fits in Twake Project, the link kept', () => {
    const { description } = taskDraftOfEmail(
      {
        subject: 'Minutes',
        from: [{ name: 'Camille Bernard', email: 'camille@example.com' }],
        ...body('word '.repeat(20_000), 'text/plain')
      },
      { link: LINK, noSubject: '(No subject)' }
    )

    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX_LENGTH)
    expect(description).toMatch(/…\n\nCamille Bernard · Minutes\n\n<.+>$/)
  })
})

describe('taskDraftOfSelection', () => {
  const EMAIL = {
    subject: 'Product committee prep',
    from: [{ name: 'Camille Bernard', email: 'camille@example.com' }]
  }

  it('proposes the start of the passage as title, and the passage as a quote with its sender and its link', () => {
    const draft = taskDraftOfSelection(
      EMAIL,
      '  Update the Q1   roadmap slides\r\n\n\n\n  before Friday.  ',
      { link: LINK, noSubject: '(No subject)' }
    )

    expect(draft).toEqual({
      title: 'Update the Q1 roadmap slides before Friday.',
      description:
        '> Update the Q1 roadmap slides\n>\n> before Friday.\n\n' +
        'Camille Bernard · Product committee prep\n\n' +
        `<${LINK}>`
    })
  })

  it('cuts a long passage after a word for the title, the whole passage quoted', () => {
    const passage = `${'word '.repeat(40)}end`
    const { title, description } = taskDraftOfSelection(EMAIL, passage, {
      link: LINK,
      noSubject: '(No subject)'
    })

    expect(title.length).toBeLessThanOrEqual(SELECTION_TITLE_LENGTH)
    expect(title).toMatch(/^(word )*word…$/)
    expect(description.startsWith(`> ${passage}\n\n`)).toBe(true)
  })

  it('names an email without a subject', () => {
    const { description } = taskDraftOfSelection(
      { subject: null, from: null },
      'Call Bob',
      { link: LINK, noSubject: '(No subject)' }
    )

    expect(description).toBe(`> Call Bob\n\n\\(No subject\\)\n\n<${LINK}>`)
  })
})

describe('readCreatedTask', () => {
  it('reads the task the intent ends with', () => {
    expect(
      readCreatedTask({
        id: 't1',
        key: 'MAIL-12',
        title: 'Update the slides',
        url: 'https://tasks.example.com/boards/b1?task=MAIL-12',
        extra: true
      })
    ).toEqual({
      id: 't1',
      key: 'MAIL-12',
      title: 'Update the slides',
      url: 'https://tasks.example.com/boards/b1?task=MAIL-12'
    })
  })

  it('is null for anything else', () => {
    expect(readCreatedTask(null)).toBe(null)
    expect(readCreatedTask({ id: 't1', key: 'MAIL-12' })).toBe(null)
  })
})

describe('safeTaskUrl', () => {
  it('keeps web pages only', () => {
    expect(safeTaskUrl('https://tasks.example.com/boards/b1')).toBe(
      'https://tasks.example.com/boards/b1'
    )
    expect(safeTaskUrl('javascript:alert(1)')).toBe(null)
    expect(safeTaskUrl('not a url')).toBe(null)
  })
})
