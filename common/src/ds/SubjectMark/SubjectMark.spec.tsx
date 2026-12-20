import { describe, expect, it } from 'vitest'
import { CalendarToday, InfoOutlined } from '@linagora/twake-icons'
import { screen } from '@testing-library/react'

import { renderDs } from '@/ds/testing/renderDs'

import { SubjectMark } from './SubjectMark'

describe('SubjectMark', () => {
  it('draws any icon at the top of the line, centred, before the subject', () => {
    renderDs(
      <>
        <SubjectMark
          icon={CalendarToday}
          gap={4}
          size={18}
          data-testid="event"
        />
        <SubjectMark
          icon={InfoOutlined}
          gap={4}
          size={18}
          data-testid="important"
        />
      </>
    )

    for (const mark of [
      screen.getByTestId('event'),
      screen.getByTestId('important')
    ]) {
      expect(mark).toHaveStyle({
        verticalAlign: 'top',
        alignItems: 'center',
        marginRight: '4px'
      })
      expect(mark.querySelector('svg')).toHaveAttribute('width', '18')
    }
  })
})
