import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'

import { renderDs } from '@/ds/testing/renderDs'
import { declaredStyle } from '@common/testing/declaredStyle'

import { CompactRowLines } from './CompactRowLines'

describe('CompactRowLines', () => {
  it('puts the sender, the subject and the preview on their lines, in order', () => {
    const { container } = renderDs(
      <CompactRowLines
        marker={<i>•</i>}
        sender="Alice"
        senderEnd={<b>10:00</b>}
        end={<u>›</u>}
        subject="Hello"
        preview="Some text"
        isStrong
        testIds={{ sender: 'sender', subject: 'subject', preview: 'preview' }}
      />
    )

    expect(container).toHaveTextContent('•Alice10:00›HelloSome text')
    expect(screen.getByTestId('sender')).toHaveStyle({ fontWeight: 600 })
    expect(screen.getByTestId('subject')).toHaveTextContent('Hello')
    // Room for the marks before the subject, the line no taller
    expect(screen.getByTestId('subject')).toHaveStyle({
      paddingTop: '1px',
      paddingBottom: '1px',
      marginTop: '-1px',
      marginBottom: '-1px'
    })
    expect(screen.getByTestId('preview')).toHaveTextContent('Some text')
  })

  it('writes the preview of an unread email in Regular, in the colour of its sender', () => {
    renderDs(
      <CompactRowLines
        sender="Alice Martin"
        subject="Hello"
        preview="Some text"
        isStrong
        testIds={{ sender: 'sender', subject: 'subject', preview: 'preview' }}
      />
    )

    expect(screen.getByTestId('sender')).toHaveStyle({ fontWeight: 600 })
    expect(screen.getByTestId('subject')).toHaveStyle({ fontWeight: 600 })
    expect(screen.getByTestId('preview')).toHaveStyle({ fontWeight: 400 })
    expect(getComputedStyle(screen.getByTestId('preview')).color).toBe(
      getComputedStyle(screen.getByTestId('sender')).color
    )
  })

  it('writes a read email in Regular, its preview in the colour of its subject', () => {
    renderDs(
      <CompactRowLines
        sender="Alice Martin"
        subject="Hello"
        preview="Some text"
        testIds={{ sender: 'sender', subject: 'subject', preview: 'preview' }}
      />
    )

    for (const testId of ['sender', 'subject', 'preview']) {
      expect(screen.getByTestId(testId)).toHaveStyle({ fontWeight: 400 })
    }
    expect(getComputedStyle(screen.getByTestId('preview')).color).toBe(
      getComputedStyle(screen.getByTestId('subject')).color
    )
  })

  it.each([
    [true, 600, 'primary'],
    [false, 400, 'secondary']
  ])(
    'writes the sender in 16 px, unread %s: weight %s, its message count right after it in 14 px Regular, both in text.%s',
    (isStrong, weight, colour) => {
      renderDs(
        <CompactRowLines
          sender="Alice Martin"
          senderCount={<span>(2)</span>}
          senderEnd={<b>10:00</b>}
          subject="Hello"
          preview="Some text"
          isStrong={isStrong}
          testIds={{
            sender: 'sender',
            senderCount: 'count',
            subject: 'subject',
            preview: 'preview'
          }}
        />
      )
      const sender = screen.getByTestId('sender')
      const count = screen.getByTestId('count')

      expect(sender).toHaveStyle({ fontSize: '16px', fontWeight: weight })
      expect(sender.nextElementSibling).toBe(count)
      expect(count).toHaveTextContent('(2)')
      expect(count).toHaveStyle({ fontSize: '14px', fontWeight: 400 })
      for (const text of [sender, count]) {
        expect(declaredStyle(text, 'color')).toBe(
          `var(--twake-palette-text-${colour})`
        )
      }
    }
  )

  it('spaces the marks and the date at the end of the first line by one step of the theme', () => {
    renderDs(
      <CompactRowLines
        sender="Alice Martin"
        senderEnd={
          <>
            <i data-testid="mark">clip</i>
            <b data-testid="date">10:00</b>
          </>
        }
        subject="Hello"
        preview="Some text"
      />
    )

    const ends = screen.getByTestId('mark').parentElement
    expect(ends).toBe(screen.getByTestId('date').parentElement)
    // One step of the spacing scale of twake-mui (8 px)
    expect(declaredStyle(ends as Element, 'gap')).toBe('var(--twake-spacing)')
  })
})
