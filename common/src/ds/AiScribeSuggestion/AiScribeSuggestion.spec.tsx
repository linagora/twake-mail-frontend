import { describe, expect, it, vi } from 'vitest'
import {
  Bottom,
  Copy,
  Warning,
  Cross,
  Refresh,
  Assistant
} from '@linagora/twake-icons'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import {
  AiScribeSuggestion,
  type AiScribeSuggestionProps
} from './AiScribeSuggestion'

const LABELS = {
  close: 'Close',
  generating: 'Generating response',
  failed: 'Failed to generate AI response',
  result: 'Suggestion',
  copy: 'Copy',
  retry: 'Retry',
  improve: 'Improve',
  replace: 'Replace',
  insert: 'Insert'
}
const ICONS = {
  sparkle: Assistant,
  warning: Warning,
  close: Cross,
  copy: Copy,
  retry: Refresh,
  chevron: Bottom
}

function renderSuggestion(props: Partial<AiScribeSuggestionProps>): void {
  const anchor = document.createElement('button')
  document.body.append(anchor)
  renderDs(
    <AiScribeSuggestion
      open
      anchorEl={anchor}
      title="Change tone > More casual"
      state={{ status: 'loading' }}
      labels={LABELS}
      icons={ICONS}
      onClose={vi.fn()}
      onCopy={vi.fn()}
      onRetry={vi.fn()}
      onImprove={vi.fn()}
      onReplace={null}
      onInsert={vi.fn()}
      {...props}
    />
  )
}

describe('AiScribeSuggestion', () => {
  it('is a dialog named by what was asked, saying it is generating', () => {
    renderSuggestion({})

    const dialog = screen.getByRole('dialog', {
      name: 'Change tone > More casual'
    })
    expect(within(dialog).getByRole('status')).toHaveTextContent(
      'Generating response'
    )
  })

  it('offers the actions of tmail-flutter on the answer', async () => {
    const onInsert = vi.fn()
    const onReplace = vi.fn()
    const onImprove = vi.fn()
    renderSuggestion({
      state: { status: 'done', text: 'Hi!' },
      onInsert,
      onReplace,
      onImprove
    })

    expect(
      screen.getByRole('region', { name: 'Suggestion' })
    ).toHaveTextContent('Hi!')
    expect(screen.getByRole('button', { name: 'Copy' })).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Improve' }))
    expect(onImprove).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Replace' }))
    expect(onReplace).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Insert' }))
    expect(onInsert).toHaveBeenCalledTimes(1)
  })

  it('says when it failed', () => {
    renderSuggestion({ state: { status: 'failed' } })

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Failed to generate AI response'
    )
    expect(screen.queryByRole('button', { name: 'Insert' })).toBe(null)
  })
})
