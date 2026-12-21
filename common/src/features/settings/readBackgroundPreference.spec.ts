import {
  READ_BACKGROUND_PREFERENCE_STORAGE_KEY,
  readBackgroundPreference
} from './readBackgroundPreference'

function makeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    }
  }
}

describe('read background preference', () => {
  it('is off by default, and reads what it stored', () => {
    const storage = makeStorage()
    expect(readBackgroundPreference.read(storage)).toBe(false)

    readBackgroundPreference.write(true, storage)
    expect(storage.getItem(READ_BACKGROUND_PREFERENCE_STORAGE_KEY)).toBe('true')
    expect(readBackgroundPreference.read(storage)).toBe(true)

    readBackgroundPreference.write(false, storage)
    expect(readBackgroundPreference.read(storage)).toBe(false)
  })
})
