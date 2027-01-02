import { requestVersionCheck } from '@linagora/twake-react-new-version'

import { loadScreen } from './loadScreen'

jest.mock('@linagora/twake-react-new-version', () => ({
  requestVersionCheck: jest.fn()
}))

describe('loadScreen', () => {
  it('gives the screen of a chunk that loaded', async () => {
    expect(await loadScreen(() => Promise.resolve('screen'))).toEqual({
      ok: true,
      value: 'screen'
    })
    expect(requestVersionCheck).not.toHaveBeenCalled()
  })

  it('checks the version when a chunk does not load, and gives its error', async () => {
    const error = new Error('Loading chunk 5 failed')

    expect(await loadScreen(() => Promise.reject(error))).toEqual({
      ok: false,
      error
    })
    expect(requestVersionCheck).toHaveBeenCalledTimes(1)
  })
})
