import { Assistant, AssistantColor, Icon } from '@linagora/twake-icons'
import { act, render, screen, waitFor } from '@testing-library/react'

import { renderDs } from '@/ds/testing/renderDs'

import { AssistantIcon } from './AssistantIcon'

type Handler = () => void

const animation = {
  destroy: jest.fn(),
  goToAndPlay: jest.fn(),
  goToAndStop: jest.fn(),
  play: jest.fn(),
  stop: jest.fn(),
  addEventListener: jest.fn<undefined, [string, Handler]>(),
  removeEventListener: jest.fn()
}
const loadAnimation = jest.fn<typeof animation, [Record<string, unknown>]>()
let isPlayerMissing = false

// The player is loaded on demand and is not a dependency the specs need
jest.mock(
  'lottie-web/build/player/lottie_light',
  () => {
    if (isPlayerMissing) throw new Error('The player cannot be loaded')
    return {
      __esModule: true,
      default: {
        loadAnimation: (options: Record<string, unknown>) =>
          loadAnimation(options)
      }
    }
  },
  { virtual: true }
)

function mockReducedMotion(reduce: boolean): void {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn()
  }))
}

/** What the pointer does on `target`, with the events a browser sends for it */
function point(
  target: Element,
  types: string[],
  pointerType: 'mouse' | 'touch' | 'pen'
): void {
  act(() => {
    for (const type of types) {
      const event = new Event(type, { bubbles: type !== 'pointerenter' })
      Object.defineProperty(event, 'pointerType', { value: pointerType })
      target.dispatchEvent(event)
    }
  })
}

function enter(
  target: Element,
  pointerType: 'mouse' | 'touch' | 'pen' = 'mouse'
): void {
  point(target, ['pointerover', 'pointerenter'], pointerType)
}

function leave(target: Element): void {
  point(target, ['pointerout', 'pointerleave'], 'mouse')
}

/** The player has drawn the animation */
function drawn(): void {
  act(() => {
    for (const [name, handler] of animation.addEventListener.mock.calls) {
      if (['DOMLoaded', 'data_ready', 'config_ready'].includes(name)) handler()
    }
  })
}

async function playerLoaded(): Promise<void> {
  await waitFor(() => {
    expect(loadAnimation).toHaveBeenCalled()
  })
}

/** The outlines of the drawing an icon of the set puts on the page */
function outlinesOf(icon: typeof Assistant): string[] {
  const { container, unmount } = render(<Icon icon={icon} size={20} />)
  const outlines = outlinesIn(container)
  unmount()
  return outlines
}

function outlinesIn(root: Element): string[] {
  return Array.from(root.querySelectorAll('path')).map(
    path => path.getAttribute('d') ?? ''
  )
}

const unhandled = jest.fn()

beforeEach(() => {
  jest.resetModules()
  jest.clearAllMocks()
  isPlayerMissing = false
  loadAnimation.mockReturnValue(animation)
  mockReducedMotion(false)
  process.on('unhandledRejection', unhandled)
})

afterEach(() => {
  process.off('unhandledRejection', unhandled)
})

describe('AssistantIcon', () => {
  it('is a decorative box of the size asked, with a test id', () => {
    renderDs(<AssistantIcon size={20} />)
    const box = screen.getByTestId('assistant-icon')

    expect(box).toHaveAttribute('aria-hidden', 'true')
    expect(getComputedStyle(box).width).toBe('20px')
    expect(getComputedStyle(box).height).toBe('20px')
  })

  it('shows the still colour star of the set, not the outline, until the animation is ready', () => {
    renderDs(<AssistantIcon size={20} />)

    const shown = outlinesIn(screen.getByTestId('assistant-icon'))
    expect(shown.length).toBeGreaterThan(0)
    expect(shown).toEqual(outlinesOf(AssistantColor))
    expect(shown).not.toEqual(outlinesOf(Assistant))
  })

  it('keeps its size once the player has drawn', async () => {
    renderDs(<AssistantIcon size={20} />)
    await playerLoaded()

    drawn()

    const box = screen.getByTestId('assistant-icon')
    expect(getComputedStyle(box).width).toBe('20px')
    expect(getComputedStyle(box).height).toBe('20px')
    expect(box).toHaveAttribute('aria-hidden', 'true')
  })

  it('loads an animation that does not run by itself, nor loops', async () => {
    renderDs(<AssistantIcon size={20} />)
    await playerLoaded()

    const options = loadAnimation.mock.calls[0]?.[0]
    expect(options).toEqual(
      expect.objectContaining({
        renderer: 'svg',
        loop: false,
        autoplay: false,
        container: screen.getByTestId('assistant-icon')
      })
    )
    expect(
      options?.path !== undefined || options?.animationData !== undefined
    ).toBe(true)
    drawn()
    expect(animation.goToAndPlay).not.toHaveBeenCalled()
    expect(animation.play).not.toHaveBeenCalled()
  })

  it('plays once from the start when the mouse enters its button', async () => {
    renderDs(
      <button type="button">
        <AssistantIcon size={20} />
      </button>
    )
    await playerLoaded()
    drawn()

    enter(screen.getByRole('button'))

    expect(animation.goToAndPlay).toHaveBeenCalledWith(0, true)
  })

  it('plays when the mouse enters a link that holds it', async () => {
    renderDs(
      <a href="/somewhere">
        <AssistantIcon size={20} />
      </a>
    )
    await playerLoaded()
    drawn()

    enter(screen.getByRole('link'))

    expect(animation.goToAndPlay).toHaveBeenCalledWith(0, true)
  })

  it('plays when the mouse enters a menu item that holds it', async () => {
    renderDs(
      <div role="menuitem">
        <AssistantIcon size={20} />
      </div>
    )
    await playerLoaded()
    drawn()
    animation.goToAndStop.mockClear()

    enter(screen.getByRole('menuitem'))

    expect(animation.goToAndPlay).toHaveBeenCalledWith(0, true)
  })

  it('does not play for a finger or a pen', async () => {
    renderDs(
      <button type="button">
        <AssistantIcon size={20} />
      </button>
    )
    await playerLoaded()
    drawn()

    enter(screen.getByRole('button'), 'touch')
    enter(screen.getByRole('button'), 'pen')

    expect(animation.goToAndPlay).not.toHaveBeenCalled()
  })

  it('does not play under reduced motion, even for the mouse', async () => {
    mockReducedMotion(true)
    renderDs(
      <button type="button">
        <AssistantIcon size={20} />
      </button>
    )
    await playerLoaded()
    drawn()

    enter(screen.getByRole('button'))

    expect(animation.goToAndPlay).not.toHaveBeenCalled()
    expect(animation.play).not.toHaveBeenCalled()
  })

  it('goes back to its first frame when the pointer leaves', async () => {
    renderDs(
      <button type="button">
        <AssistantIcon size={20} />
      </button>
    )
    await playerLoaded()
    drawn()
    enter(screen.getByRole('button'))
    animation.goToAndStop.mockClear()

    leave(screen.getByRole('button'))

    expect(animation.goToAndStop).toHaveBeenCalledWith(0, true)
  })

  it('is destroyed when it unmounts, and the pointer does nothing to it any more', async () => {
    const { unmount } = renderDs(
      <button type="button">
        <AssistantIcon size={20} />
      </button>
    )
    await playerLoaded()
    drawn()
    const button = screen.getByRole('button')

    unmount()

    expect(animation.destroy).toHaveBeenCalledTimes(1)
    enter(button)
    expect(animation.goToAndPlay).not.toHaveBeenCalled()
  })

  it('leaves nothing running when it unmounts before the player has loaded', async () => {
    const { unmount } = renderDs(<AssistantIcon size={20} />)
    unmount()

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20))
    })

    expect(animation.destroy.mock.calls.length).toBe(
      loadAnimation.mock.calls.length
    )
  })

  it('stays on the still star, with no error, when the player cannot load', async () => {
    isPlayerMissing = true
    renderDs(
      <button type="button">
        <AssistantIcon size={20} />
      </button>
    )

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20))
    })
    enter(screen.getByRole('button'))

    expect(outlinesIn(screen.getByTestId('assistant-icon'))).toEqual(
      outlinesOf(AssistantColor)
    )
    expect(loadAnimation).not.toHaveBeenCalled()
    expect(unhandled).not.toHaveBeenCalled()
  })

  it('stays on the still star, with no error, when the animation cannot start', async () => {
    loadAnimation.mockImplementation(() => {
      throw new Error('The animation is broken')
    })
    renderDs(
      <button type="button">
        <AssistantIcon size={20} />
      </button>
    )

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20))
    })
    enter(screen.getByRole('button'))

    expect(outlinesIn(screen.getByTestId('assistant-icon'))).toEqual(
      outlinesOf(AssistantColor)
    )
    expect(unhandled).not.toHaveBeenCalled()
  })

  it('shows one star before the animation is drawn, and the animation alone after', async () => {
    renderDs(<AssistantIcon size={20} />)
    const box = screen.getByTestId('assistant-icon')
    expect(box.querySelectorAll('svg')).toHaveLength(1)
    await playerLoaded()
    expect(box.querySelectorAll('svg')).toHaveLength(1)

    drawn()

    // The player draws its own svg in the box: the still star is gone
    expect(outlinesIn(box)).toEqual([])
    expect(box.querySelectorAll('svg')).toHaveLength(0)
  })

  it('takes the nearest button, link or menu item for its hover target', async () => {
    renderDs(
      <div role="menuitem">
        <button type="button">
          <AssistantIcon size={20} />
        </button>
      </div>
    )
    await playerLoaded()
    drawn()
    animation.goToAndStop.mockClear()

    enter(screen.getByRole('menuitem'))
    expect(animation.goToAndPlay).not.toHaveBeenCalled()
    leave(screen.getByRole('menuitem'))
    expect(animation.goToAndStop).not.toHaveBeenCalledWith(0, true)

    enter(screen.getByRole('button'))
    expect(animation.goToAndPlay).toHaveBeenCalledWith(0, true)
  })

  it('is its own hover target when no button, link or menu item holds it, and not what surrounds it', async () => {
    renderDs(
      <div data-testid="around">
        <AssistantIcon size={20} />
      </div>
    )
    await playerLoaded()
    drawn()

    enter(screen.getByTestId('around'))
    expect(animation.goToAndPlay).not.toHaveBeenCalled()

    enter(screen.getByTestId('assistant-icon'))
    expect(animation.goToAndPlay).toHaveBeenCalledWith(0, true)
  })

  it('throws nothing and plays nothing when the mouse enters before the player is loaded', async () => {
    renderDs(
      <button type="button">
        <AssistantIcon size={20} />
      </button>
    )

    expect(() => {
      enter(screen.getByRole('button'))
      leave(screen.getByRole('button'))
    }).not.toThrow()
    expect(animation.goToAndPlay).not.toHaveBeenCalled()

    await playerLoaded()
    drawn()
    enter(screen.getByRole('button'))
    expect(animation.goToAndPlay).toHaveBeenCalledTimes(1)
  })

  it('rests the animation on its first frame once drawn', async () => {
    renderDs(<AssistantIcon size={20} />)
    await playerLoaded()
    animation.goToAndStop.mockClear()

    drawn()

    expect(animation.goToAndStop).toHaveBeenCalledWith(0, true)
  })

  it('draws the still star at four fifths of its box, as large as the first frame of the animation, and does not shrink in a row', () => {
    renderDs(<AssistantIcon size={20} />)
    const box = screen.getByTestId('assistant-icon')

    expect(box.querySelector('svg')).toHaveAttribute('width', '16')
    expect(box.querySelector('svg')).toHaveAttribute('height', '16')
    expect(getComputedStyle(box).flexShrink).toBe('0')
  })

  it('is 24 px by default', () => {
    renderDs(<AssistantIcon />)

    expect(getComputedStyle(screen.getByTestId('assistant-icon')).width).toBe(
      '24px'
    )
  })
})
