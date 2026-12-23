import { screen, within } from '@testing-library/react'

import { renderDs } from '@/ds/testing/renderDs'

import { AssistantMessage } from './AssistantMessage'

describe('AssistantMessage', () => {
  it('is a group named after who speaks, holding the text', () => {
    renderDs(
      <AssistantMessage author="assistant" label="Assistant">
        Found 2 emails
      </AssistantMessage>
    )

    const group = screen.getByRole('group', { name: 'Assistant' })
    expect(within(group).getByText('Found 2 emails')).toBeVisible()
  })

  it('shows the caption but keeps it from assistive technology, the group name says it', () => {
    renderDs(
      <AssistantMessage author="user" label="You">
        Sort my newsletters
      </AssistantMessage>
    )

    const caption = screen.getByText('You')
    expect(caption).toBeVisible()
    expect(caption).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getAllByText('You')).toHaveLength(1)
    expect(screen.getByRole('group', { name: 'You' })).toBeVisible()
  })

  it('tells the user from the assistant by their names, not by colour or side alone', () => {
    renderDs(
      <>
        <AssistantMessage author="user" label="You">
          Hello
        </AssistantMessage>
        <AssistantMessage author="assistant" label="Assistant">
          Hi
        </AssistantMessage>
      </>
    )

    const groups = screen.getAllByRole('group')
    expect(groups.map(group => group.getAttribute('aria-label'))).toEqual([
      'You',
      'Assistant'
    ])
  })

  it('sets the user on the right and the assistant on the left', () => {
    renderDs(
      <>
        <AssistantMessage author="user" label="You">
          Hello
        </AssistantMessage>
        <AssistantMessage author="assistant" label="Assistant">
          Hi
        </AssistantMessage>
      </>
    )

    expect(
      getComputedStyle(screen.getByRole('group', { name: 'You' })).alignItems
    ).toBe('flex-end')
    expect(
      getComputedStyle(screen.getByRole('group', { name: 'Assistant' }))
        .alignItems
    ).toBe('flex-start')
  })

  it('keeps the name of its group but shows no caption when the caption is hidden', () => {
    renderDs(
      <AssistantMessage author="assistant" label="Assistant" hasHiddenCaption>
        Found 2 emails
      </AssistantMessage>
    )

    const group = screen.getByRole('group', { name: 'Assistant' })
    expect(within(group).queryByText('Assistant')).toBe(null)
    expect(within(group).getByText('Found 2 emails')).toBeVisible()
  })

  it('shows its caption by default', () => {
    renderDs(
      <AssistantMessage author="assistant" label="Assistant">
        Found 2 emails
      </AssistantMessage>
    )

    expect(
      within(screen.getByRole('group', { name: 'Assistant' })).getByText(
        'Assistant'
      )
    ).toBeVisible()
  })
})
