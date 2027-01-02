import en from '@common/locales/en.json'
import fr from '@common/locales/fr.json'

import { findDictionary, hasDictionary, loadDictionary } from './dictionaries'

describe('dictionaries', () => {
  it('has English from the start', () => {
    expect(hasDictionary('en')).toBe(true)
    expect(findDictionary('en')).toBe(en)
  })

  it('gives English for a language until its texts are loaded', async () => {
    expect(hasDictionary('fr')).toBe(false)
    expect(findDictionary('fr')).toBe(en)

    await Promise.all([loadDictionary('fr'), loadDictionary('fr')])

    expect(hasDictionary('fr')).toBe(true)
    expect(findDictionary('fr')).toEqual(fr)
  })
})
