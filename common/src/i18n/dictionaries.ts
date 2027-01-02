import en from '@common/locales/en.json'

import type { SupportedLanguage } from './languages'

export type Dictionary = typeof en

type OtherLanguage = Exclude<SupportedLanguage, 'en'>

// English is the fallback of every key and ships with the app; each other
// language is a chunk of its own, loaded when it is shown
const LOADERS: Record<OtherLanguage, () => Promise<{ default: Dictionary }>> = {
  fr: () => import('@common/locales/fr.json'),
  ru: () => import('@common/locales/ru.json'),
  vi: () => import('@common/locales/vi.json'),
  it: () => import('@common/locales/it.json'),
  de: () => import('@common/locales/de.json'),
  mn: () => import('@common/locales/mn.json'),
  es: () => import('@common/locales/es.json')
}

const loaded = new Map<SupportedLanguage, Dictionary>([['en', en]])
const loading = new Map<SupportedLanguage, Promise<void>>()

/** Whether the texts of `lang` are loaded */
export function hasDictionary(lang: SupportedLanguage): boolean {
  return loaded.has(lang)
}

/** Loads the texts of `lang`, once however many callers ask for them */
export async function loadDictionary(lang: SupportedLanguage): Promise<void> {
  if (lang === 'en' || loaded.has(lang)) return
  let pending = loading.get(lang)
  if (pending === undefined) {
    pending = LOADERS[lang]()
      .then(module => {
        loaded.set(lang, module.default)
      })
      .finally(() => {
        loading.delete(lang)
      })
    loading.set(lang, pending)
  }
  await pending
}

/** The texts of `lang`, English until they are loaded */
export function findDictionary(lang: SupportedLanguage): Dictionary {
  return loaded.get(lang) ?? en
}
