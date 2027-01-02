import * as twakeOidc from '@linagora/twake-oidc'
import type * as client from 'openid-client'

import type { OidcConfig } from '@common/config/config'

import { createOidcAuthService, relaySilentLoginAnswer } from './oidcAuth'

jest.mock('@linagora/twake-oidc', () => ({
  ...jest.requireActual<typeof twakeOidc>('@linagora/twake-oidc'),
  configureAuth: jest.fn(),
  startLogin: jest.fn(),
  signInSilently: jest.fn(),
  relayCallback: jest.fn()
}))

const mockedOidc = jest.mocked(twakeOidc)

const CONFIG: OidcConfig = {
  issuerUrl: 'https://sso.example.com',
  clientId: 'twake-mail',
  scope: 'openid email offline_access',
  redirectUri: 'https://mail.example.com/callback',
  postLogoutRedirectUri: 'https://mail.example.com/'
}

const INTENTS_CALLBACK = 'https://mail.example.com/intents/callback'

function makeService(): ReturnType<typeof createOidcAuthService> {
  return createOidcAuthService(
    CONFIG,
    {
      apiUrl: 'https://jmap.example.com/jmap/session',
      framed: true,
      redirectUri: INTENTS_CALLBACK
    },
    { now: () => Date.now() }
  )
}

function makeTokenSet(accessToken: string): twakeOidc.TokenSet {
  const response: client.TokenEndpointResponse = {
    access_token: accessToken,
    refresh_token: `refresh-of-${accessToken}`,
    id_token: `id-of-${accessToken}`,
    token_type: 'bearer',
    expires_in: 300
  }
  const helpers: client.TokenEndpointResponseHelpers = {
    expiresIn: () => 300,
    claims: () => ({
      iss: CONFIG.issuerUrl,
      sub: 'alice',
      aud: CONFIG.clientId,
      iat: 0,
      exp: 0,
      email: 'alice@example.com'
    })
  }
  return Object.assign(response, helpers)
}

/** What the browser fires when the policy of the page refuses a frame */
function refuseFrame(blockedURI: string): void {
  const violation = new Event('securitypolicyviolation')
  Object.assign(violation, { effectiveDirective: 'frame-src', blockedURI })
  document.dispatchEvent(violation)
}

describe('the silent login of a framed page', () => {
  afterEach(() => {
    twakeOidc.clearTokenSet()
    jest.restoreAllMocks()
  })

  describe('signInSilently', () => {
    it('signs in from the hidden frame, the page staying', async () => {
      const service = makeService()
      mockedOidc.signInSilently.mockResolvedValueOnce({
        tokenSet: makeTokenSet('access-1'),
        userinfo: { sub: 'alice', name: 'Alice Martin' }
      })

      expect(await service.signInSilently()).toEqual({ ok: true })
      expect(service.getState()).toEqual({
        status: 'authenticated',
        user: {
          email: 'alice@example.com',
          name: 'Alice Martin',
          workplaceFqdn: null
        }
      })
      expect(await service.getAuthorizationHeader()).toBe('Bearer access-1')
      expect(service.getIdToken()).toBe('id-of-access-1')
      expect(mockedOidc.startLogin).not.toHaveBeenCalled()
    })

    it('says when the SSO needs the user', async () => {
      const service = makeService()
      mockedOidc.signInSilently.mockRejectedValueOnce(
        new twakeOidc.LoginRequiredError('/intents?intent=intent-1')
      )

      expect(await service.signInSilently()).toEqual({
        ok: false,
        error: 'login-required'
      })
      expect(service.getState().status).toBe('anonymous')
    })

    it('fails when the frame gives no answer', async () => {
      const service = makeService()
      mockedOidc.signInSilently.mockRejectedValueOnce(
        new Error('no answer from the SSO')
      )

      expect(await service.signInSilently()).toEqual({
        ok: false,
        error: 'failed',
        detail: 'no answer from the SSO'
      })
    })

    it('fails at once when the policy of the page refuses to frame the SSO', async () => {
      const service = makeService()
      mockedOidc.signInSilently.mockReturnValueOnce(
        new Promise(() => undefined)
      )

      const result = service.signInSilently()
      refuseFrame('https://sso.example.com/authorize')

      expect(await result).toEqual({
        ok: false,
        error: 'failed',
        detail: 'frame-src refused https://sso.example.com/authorize'
      })
    })
  })

  describe('relaySilentLoginAnswer', () => {
    it('hands the answer of the SSO to the page of the hidden frame', () => {
      jest.spyOn(window, 'parent', 'get').mockReturnValue({} as Window)
      mockedOidc.relayCallback.mockReturnValueOnce(true)

      expect(relaySilentLoginAnswer(CONFIG, INTENTS_CALLBACK)).toBe(true)
      expect(mockedOidc.configureAuth).toHaveBeenLastCalledWith(
        expect.objectContaining({
          clientId: CONFIG.clientId,
          redirectUri: INTENTS_CALLBACK
        })
      )
    })

    it('lets a page that is no frame boot', () => {
      mockedOidc.relayCallback.mockClear()

      expect(relaySilentLoginAnswer(CONFIG, INTENTS_CALLBACK)).toBe(false)
      expect(mockedOidc.relayCallback).not.toHaveBeenCalled()
    })
  })
})
