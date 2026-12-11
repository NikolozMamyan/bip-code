import en from './locales/en.json'
import fr from './locales/fr.json'

/**
 * Traductions du front.
 * - Les textes sont dans locales/<langue>.json (clés imbriquées : "game.run").
 * - Paramètres : "Niveau {num}" + { num: '01' }. Un paramètre peut lui-même être un message { key, params }.
 * - Pluriels : clés "<clé>_one" / "<clé>_other", choisies avec le paramètre count.
 * - Langue au démarrage : choix enregistré, sinon langue du navigateur, sinon anglais.
 */

export const LOCALES = ['en', 'fr'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', fr: 'Français' }

type Dict = { [key: string]: string | Dict }
const DICTS: Record<Locale, Dict> = { en, fr }
const STORAGE_KEY = 'bipcode.locale'

export interface Msg {
  key: string
  params?: Params
}
export type Params = Record<string, string | number | Msg>

const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale)

/** Choix enregistré > langues du navigateur (fr-CA → fr) > anglais. */
export function detectLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isLocale(saved)) return saved
  } catch {
    // stockage indisponible : on continue avec le navigateur
  }
  const wanted = navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const tag of wanted) {
    const base = tag?.toLowerCase().split('-')[0]
    if (isLocale(base)) return base
  }
  return DEFAULT_LOCALE
}

let current: Locale = detectLocale()

export const getLocale = () => current

export function setCurrentLocale(locale: Locale) {
  current = locale
  document.documentElement.lang = locale
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    // ignoré
  }
}

function lookup(dict: Dict, key: string): string | undefined {
  let node: string | Dict | undefined = dict
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined
    node = node[part]
  }
  return typeof node === 'string' ? node : undefined
}

function resolve(locale: Locale, key: string, count: unknown): string | undefined {
  if (typeof count === 'number') {
    const form = new Intl.PluralRules(locale).select(count) === 'one' ? 'one' : 'other'
    const plural = lookup(DICTS[locale], `${key}_${form}`)
    if (plural !== undefined) return plural
  }
  return lookup(DICTS[locale], key)
}

export function translate(locale: Locale, key: string, params?: Params): string {
  // Texte déjà traduit (ex. contenu des niveaux renvoyé par l'API dans la bonne langue)
  if (key === 'literal') return String(params?.text ?? '')
  const text = resolve(locale, key, params?.count) ?? resolve(DEFAULT_LOCALE, key, params?.count)
  if (text === undefined) {
    if (import.meta.env.DEV) console.warn(`[i18n] clé manquante : ${key}`)
    return key
  }
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name]
    if (value === undefined) return match
    return typeof value === 'object' ? translate(locale, value.key, value.params) : String(value)
  })
}

/** Pour le code hors React (client HTTP…). */
export const t = (key: string, params?: Params) => translate(current, key, params)

export const msg = (key: string, params?: Params): Msg => ({ key, params })
