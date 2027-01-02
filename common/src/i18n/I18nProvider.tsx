import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import { I18n } from 'twake-i18n'

import { hasDateFormats, loadDateFormats } from './dateFormats'
import { findDictionary, hasDictionary, loadDictionary } from './dictionaries'
import {
  DEFAULT_LANGUAGE,
  storeLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage
} from './languages'

/** Whether `lang` can be shown: its texts and its dates are loaded */
function isLoaded(lang: SupportedLanguage): boolean {
  return hasDictionary(lang) && hasDateFormats(lang)
}

async function loadLanguage(lang: SupportedLanguage): Promise<void> {
  await Promise.all([loadDictionary(lang), loadDateFormats(lang)])
}

export interface I18nProviderProps {
  /** The language to start with; the user may change it */
  lang: SupportedLanguage
  /** The languages the deployment offers (`ALLOWED_LANGUAGES`) */
  allowedLanguages?: readonly SupportedLanguage[]
  children: ReactNode
}

export interface LanguageApi {
  lang: SupportedLanguage
  /** Shows the app in `lang` and remembers it in this browser */
  setLanguage: (lang: SupportedLanguage) => void
  /** The languages the user may pick, in the order of the picker */
  allowedLanguages: readonly SupportedLanguage[]
}

const LanguageContext = createContext<LanguageApi | null>(null)

/**
 * Provides the translations of the language of the app (`lang` at first,
 * then the one the user picks, see `useLanguage`), falling back to English
 * for the keys a dictionary lacks, and keeps `<html lang>` in sync. A
 * language is shown once its texts (English excepted, a chunk per language)
 * and, when the browser cannot write its dates, their data are loaded
 * (nothing at first, the previous language on a change). The texts of
 * the deployment (`i18n-overrides.js`, `window.I18N_OVERRIDES`) replace the
 * ones of the dictionaries of their language.
 */
export function I18nProvider({
  lang: initialLang,
  allowedLanguages = SUPPORTED_LANGUAGES,
  children
}: I18nProviderProps): ReactElement | null {
  const [lang, setLang] = useState(initialLang)
  const [givenLang, setGivenLang] = useState(initialLang)
  if (givenLang !== initialLang) {
    setGivenLang(initialLang)
    setLang(initialLang)
  }
  const [shownLang, setShownLang] = useState<SupportedLanguage | null>(() =>
    isLoaded(initialLang) ? initialLang : null
  )
  if (shownLang !== lang && isLoaded(lang)) setShownLang(lang)

  useEffect(() => {
    if (isLoaded(lang)) return
    let current = true
    loadLanguage(lang).then(
      () => {
        if (current) setShownLang(lang)
      },
      (error: unknown) => {
        console.warn('[i18n] Cannot load the language', lang, error)
        // English texts or dates rather than no app at all
        if (current) setShownLang(lang)
      }
    )
    return () => {
      current = false
    }
  }, [lang])

  useEffect(() => {
    if (shownLang !== null) document.documentElement.lang = shownLang
  }, [shownLang])

  const api = useMemo(
    (): LanguageApi => ({
      lang: shownLang ?? lang,
      setLanguage: next => {
        storeLanguage(next)
        setLang(next)
      },
      allowedLanguages
    }),
    [lang, shownLang, allowedLanguages]
  )

  if (shownLang === null) return null
  return (
    <LanguageContext.Provider value={api}>
      <I18n
        lang={shownLang}
        defaultLang={DEFAULT_LANGUAGE}
        dictRequire={findDictionary}
        polyglot={null}
        context={null}
        overrides={window.I18N_OVERRIDES}
      >
        {children}
      </I18n>
    </LanguageContext.Provider>
  )
}

/** The language of the app and how to change it */
export function useLanguage(): LanguageApi {
  const api = useContext(LanguageContext)
  if (!api) throw new Error('useLanguage needs an I18nProvider')
  return api
}
