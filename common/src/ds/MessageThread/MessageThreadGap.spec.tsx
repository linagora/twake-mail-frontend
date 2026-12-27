import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { MessageThread } from './MessageThread'
import { MessageThreadGap } from './MessageThreadGap'
import { MessageThreadItem } from './MessageThreadItem'

describe('MessageThreadGap', () => {
  it('stands in the list for the messages not shown, and shows them', async () => {
    const onReveal = jest.fn()
    renderDs(
      <MessageThread label="Messages of the conversation">
        <MessageThreadItem isExpanded={false} onToggle={jest.fn()} header="a">
          <p>Body of a</p>
        </MessageThreadItem>
        <MessageThreadGap label="12 more messages" onReveal={onReveal} />
        <MessageThreadItem isExpanded={false} onToggle={jest.fn()} header="z">
          <p>Body of z</p>
        </MessageThreadItem>
      </MessageThread>
    )

    const gap = screen.getByRole('button', { name: '12 more messages' })
    expect(gap.closest('li')).not.toBe(null)
    await userEvent.click(gap)

    expect(onReveal).toHaveBeenCalledTimes(1)
  })

  it('is reached with the arrows, as the messages around it', async () => {
    const user = userEvent.setup()
    renderDs(
      <MessageThread label="Messages of the conversation">
        <MessageThreadItem isExpanded={false} onToggle={jest.fn()} header="a">
          <p>Body of a</p>
        </MessageThreadItem>
        <MessageThreadGap label="12 more messages" onReveal={jest.fn()} />
        <MessageThreadItem isExpanded={false} onToggle={jest.fn()} header="z">
          <p>Body of z</p>
        </MessageThreadItem>
      </MessageThread>
    )

    screen.getByRole('button', { name: 'a' }).focus()
    await user.keyboard('{ArrowDown}')
    expect(
      screen.getByRole('button', { name: '12 more messages' })
    ).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'z' })).toHaveFocus()
  })
})
