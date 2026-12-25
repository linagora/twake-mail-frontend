import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import { resolveConfig, type AppConfig } from '@common/config/config'
import { PlatformProvider } from '@common/features/platform/PlatformProvider'
import {
  makeBodyPart,
  makeFakeJmapServer
} from '@common/testing/fakeJmapServer'
import { makeFakeOidcAuthService } from '@common/testing/makeFakeAuthService'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { TaskCreatorProvider, useTaskCreator } from './TaskCreatorProvider'

jest.mock('cozy-external-bridge', () => ({
  CozyBridge: jest.fn(() => ({ isInIframe: () => false }))
}))

jest.setTimeout(15_000)

const WORKPLACE = 'https://alice.twake.example.com'
const PROJECT = 'https://alice-project.twake.example.com'
const TASK_URL =
  'https://alice-project.twake.example.com/boards/b1?task=MAIL-12'

const EMAIL = {
  id: 'e1',
  subject: 'Product committee prep',
  from: [{ name: 'Camille Bernard', email: 'camille@example.com' }],
  htmlBody: [makeBodyPart({ partId: '1', type: 'text/html' })],
  bodyValues: {
    '1': {
      value: '<p>Could you update the Q1 roadmap slides?</p>',
      isEncodingProblem: false,
      isTruncated: false
    }
  }
}

function makeConfig(isEnabled: boolean): AppConfig {
  const result = resolveConfig(
    {
      SERVER_URL: 'https://jmap.example.com',
      AUTH_MODE: 'basic',
      WORKPLACE_FQDN_FALLBACK: '{localpart}.twake.example.com',
      TWAKE_PROJECT_ENABLED: isEnabled
    },
    'https://mail.example.com'
  )
  if (!result.ok) throw new Error('Invalid configuration')
  return result.value
}

function urlOf(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' }
  })
}

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>()
const originalFetch = global.fetch
/** The intents asked for: `CREATE com.twake.tasks`… */
const intents: string[] = []
let apps = ['home', 'drive', 'project']
let refusesIntents = false

beforeEach(() => {
  intents.length = 0
  apps = ['home', 'drive', 'project']
  refusesIntents = false
  fetchMock.mockReset()
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input)
    if (url === `${WORKPLACE}/auth/token_exchange`) {
      return Promise.resolve(
        json({
          access_token: 'stack-token',
          refresh_token: 'stack-refresh',
          client_id: 'client',
          client_secret: 'secret'
        })
      )
    }
    if (url === `${WORKPLACE}/settings/flags`) {
      return Promise.resolve(json({ data: { attributes: {} } }))
    }
    if (url === `${WORKPLACE}/apps/`) {
      return Promise.resolve(
        json({
          data: apps.map(slug => ({
            id: `io.cozy.apps/${slug}`,
            type: 'io.cozy.apps',
            attributes: { slug, name: slug, state: 'ready' },
            links: { related: `https://alice-${slug}.twake.example.com/` }
          }))
        })
      )
    }
    if (url === `${WORKPLACE}/intents`) {
      const body = JSON.parse(
        typeof init?.body === 'string' ? init.body : 'null'
      ) as { data: { attributes: { action: string; type: string } } }
      const { action, type } = body.data.attributes
      intents.push(`${action} ${type}`)
      if (refusesIntents) {
        return Promise.resolve(new Response('', { status: 403 }))
      }
      return Promise.resolve(
        json({
          data: {
            id: 'i1',
            type: 'io.cozy.intents',
            attributes: {
              action,
              type,
              services: [
                { slug: 'project', href: `${PROJECT}/intents?intent=i1` }
              ]
            }
          }
        })
      )
    }
    return Promise.reject(new Error(`Unexpected ${url}`))
  })
  global.fetch = fetchMock
})

afterEach(() => {
  jest.restoreAllMocks()
})

afterAll(() => {
  global.fetch = originalFetch
})

function CreateTaskButton(): ReactElement {
  const { isAvailable, createTaskFromEmail, createTaskFromSelection } =
    useTaskCreator()
  return isAvailable ? (
    <>
      <button
        type="button"
        onClick={() => {
          createTaskFromEmail(EMAIL)
        }}
      >
        Create a task
      </button>
      <button
        type="button"
        onClick={() => {
          createTaskFromSelection(EMAIL, ' Update the Q1 roadmap slides ')
        }}
      >
        Create a task from the selection
      </button>
    </>
  ) : (
    <p>No Twake Project</p>
  )
}

function renderCreator(isEnabled = true): void {
  renderWithProviders(
    <PlatformProvider>
      <TaskCreatorProvider>
        <CreateTaskButton />
      </TaskCreatorProvider>
    </PlatformProvider>,
    {
      jmapServer: makeFakeJmapServer(),
      withJmapSession: true,
      config: makeConfig(isEnabled),
      authService: makeFakeOidcAuthService({
        status: 'authenticated',
        user: {
          email: 'alice@example.com',
          name: 'Alice',
          workplaceFqdn: null
        }
      })
    }
  )
}

async function projectFrame(): Promise<HTMLIFrameElement> {
  return waitFor(() => {
    const frame = document.querySelector<HTMLIFrameElement>(
      `iframe[src="${PROJECT}/intents?intent=i1"]`
    )
    if (frame === null) throw new Error('No frame for the intent')
    return frame
  })
}

function send(frame: HTMLIFrameElement, data: unknown): void {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        origin: PROJECT,
        source: frame.contentWindow
      })
    )
  })
}

/** Says ready, and returns what Mail sends the frame then */
function ready(frame: HTMLIFrameElement): jest.SpyInstance {
  const project = frame.contentWindow
  if (project === null) throw new Error('No window in the frame')
  const postMessage = jest.spyOn(project, 'postMessage')
  send(frame, { type: 'intent-i1:ready' })
  return postMessage
}

describe('TaskCreatorProvider', () => {
  it('opens the new task form of Twake Project with the email, then tells the task is created', async () => {
    const open = jest.spyOn(window, 'open').mockReturnValue(null)
    renderCreator()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Create a task' })
    )

    const frame = await projectFrame()
    expect(intents).toEqual(['CREATE com.twake.tasks'])
    expect(
      screen.getByRole('dialog', { name: 'Create a task in Twake Project' })
    ).toBeVisible()
    expect(ready(frame)).toHaveBeenCalledWith(
      {
        title: 'Product committee prep',
        description:
          '> Could you update the Q1 roadmap slides?\n\n' +
          'Camille Bernard · Product committee prep\n\n' +
          `<${window.location.origin}/email/e1>`
      },
      PROJECT
    )

    send(frame, {
      type: 'intent-i1:done',
      document: {
        id: 't1',
        key: 'MAIL-12',
        title: 'Product committee prep',
        url: TASK_URL
      }
    })

    await waitFor(() => {
      expect(screen.getByTestId('toast')).toHaveTextContent('Task created')
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })

    await userEvent.click(screen.getByRole('button', { name: 'Open task' }))
    expect(open).toHaveBeenCalledWith(TASK_URL, '_blank', 'noopener,noreferrer')
  })

  it('opens the new task form of Twake Project with a passage of the email', async () => {
    renderCreator()

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Create a task from the selection'
      })
    )

    const frame = await projectFrame()
    expect(intents).toEqual(['CREATE com.twake.tasks'])
    expect(ready(frame)).toHaveBeenCalledWith(
      {
        title: 'Update the Q1 roadmap slides',
        description:
          '> Update the Q1 roadmap slides\n\n' +
          'Camille Bernard · Product committee prep\n\n' +
          `<${window.location.origin}/email/e1>`
      },
      PROJECT
    )
  })

  it('closes without a word when the form is cancelled', async () => {
    renderCreator()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Create a task' })
    )
    const frame = await projectFrame()
    ready(frame)
    send(frame, { type: 'intent-i1:cancel' })

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null)
    })
    expect(screen.queryByTestId('toast')).toBe(null)
  })

  it('says it when Twake Project cannot open', async () => {
    refusesIntents = true
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    renderCreator()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Create a task' })
    )

    expect(
      await screen.findByText('Twake Project could not open here.')
    ).toBeVisible()
  })

  it('offers nothing and reads nothing without TWAKE_PROJECT_ENABLED', async () => {
    renderCreator(false)

    expect(await screen.findByText('No Twake Project')).toBeVisible()
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) =>
          urlOf(input).endsWith('/token_exchange')
        )
      ).toBe(true)
    })
    expect(
      fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith('/apps/'))
    ).toBe(false)
  })

  it('offers nothing when the Workplace has no Twake Project', async () => {
    apps = ['home', 'drive']
    renderCreator()

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith('/apps/'))
      ).toBe(true)
    })
    expect(screen.getByText('No Twake Project')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Create a task' })).toBe(null)
  })
})
