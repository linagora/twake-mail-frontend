import fs from 'node:fs'
import path from 'node:path'

import { render } from '@testing-library/react'

import { peekPendingLoginReturnTo } from '@common/features/auth/oidcAuth'

const INDEX_HTML = fs
  .readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8')
  .replaceAll('<%= assetPrefix %>', '')

// The boot shell itself: indexHtmlBoot.spec.ts
describe('index.html boot shell', () => {
  it('is replaced by the first render of React', () => {
    const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(INDEX_HTML)?.[1] ?? ''
    document.body.innerHTML = body
    const container = document.getElementById('root')
    if (container === null) throw new Error('#root not found')

    // createRoot, as index.tsx
    render(<p>Inbox</p>, { container })

    expect(document.getElementById('boot-shell')).toBe(null)
    expect(container.textContent).toBe('Inbox')
  })

  it('reads the pending login where @linagora/twake-oidc keeps it', () => {
    const key = /sessionStorage\.getItem\('([^']+)'\)/.exec(INDEX_HTML)?.[1]
    if (key === undefined) throw new Error('index.html reads no login')
    window.sessionStorage.setItem(
      key,
      JSON.stringify({
        code_verifier: 'verifier',
        state: 's',
        returnTo: '/embed/team-mailboxes/team-1'
      })
    )

    expect(peekPendingLoginReturnTo()).toBe('/embed/team-mailboxes/team-1')
    window.sessionStorage.clear()
  })
})
