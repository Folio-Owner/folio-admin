import { useSyncExternalStore } from 'react'

export type Lang = 'ar' | 'en'
const KEY = 'folio-admin-lang'
const browser = typeof document !== 'undefined'
const listeners = new Set<() => void>()

const stored = (): Lang => {
  try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'ar' } catch { return 'ar' }
}
let lang: Lang = browser ? stored() : 'ar'

const apply = () => {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  document.title = t('إدارة Folio', 'Folio Admin')
}

/** Both languages are written side by side, so a text can't exist in only one of them. */
export const t = (ar: string, en: string) => (lang === 'ar' ? ar : en)
export const getLang = () => lang
export const isRtl = () => lang === 'ar'

export function setLang(next: Lang) {
  lang = next
  try { localStorage.setItem(KEY, next) } catch { /* private window: lasts until the page closes */ }
  apply()
  listeners.forEach((l) => l())
}
export const useLang = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => void listeners.delete(l) }, getLang)

/** "3 أيام" or "3 days", with the right Arabic form for the number. */
export function count(n: number, ar: [one: string, two: string, few: string, many: string], en: [one: string, many: string]) {
  if (lang === 'en') return `${n.toLocaleString('en-US')} ${n === 1 ? en[0] : en[1]}`
  return n === 1 ? ar[0] : n === 2 ? ar[1] : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${ar[2]}` : `${n} ${ar[3]}`
}

if (browser) apply()
