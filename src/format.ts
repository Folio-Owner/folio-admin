import { count, getLang, t } from './i18n.ts'
import type { Currency, Plan } from './types'

const TZ = 'Asia/Baghdad'
const made = new Map<string, Intl.DateTimeFormat>()
const fmt = (name: string, options: Intl.DateTimeFormatOptions) => {
  const key = getLang() + name
  let f = made.get(key)
  if (!f) made.set(key, (f = new Intl.DateTimeFormat(getLang() === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB', { timeZone: TZ, ...options })))
  return f
}
const dateFmt = () => fmt('date', { year: 'numeric', month: getLang() === 'ar' ? 'long' : 'short', day: 'numeric' })
const timeFmt = () => fmt('time', { hour: 'numeric', minute: '2-digit', hour12: true })
const isoFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
// A plain date (next_visit) is a calendar day, not a moment.
const moment = (v: string) => new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T12:00:00+03:00` : v)

export const fmtDate = (v: string | null | undefined) => (v ? dateFmt().format(moment(v)) : '—')
export const fmtTime = (v: string) => timeFmt().format(new Date(v))
export const fmtDateTime = (v: string | null | undefined) => (v ? `${fmtDate(v)}${t('،', ',')} ${fmtTime(v)}` : '—')
export const fmtDayShort = (day: string) => fmt('dm', { day: 'numeric', month: 'short' }).format(moment(day))
export const fmtMonth = (ym: string, short = false) =>
  fmt(short ? 'mon' : 'month', { year: 'numeric', month: short ? 'short' : 'long' }).format(moment(`${ym}-01`))

/** YYYY-MM-DD in Baghdad. */
export const baghdadDay = (v: string | number | Date = new Date()) => isoFmt.format(new Date(v))
/** The day n days before or after a YYYY-MM-DD day. */
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10)

/** A payment day chosen in the form becomes a moment: now for today, otherwise noon in Baghdad. */
export const dayToInstant = (day: string) =>
  day === baghdadDay() ? new Date().toISOString() : new Date(`${day}T12:00:00+03:00`).toISOString()

const DAY = 86400_000
const days = (n: number) => count(n, ['يوم واحد', 'يومان', 'أيام', 'يوماً'], ['day', 'days'])
const hours = (n: number) => count(n, ['ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة'], ['hour', 'hours'])

export function timeLeft(iso: string, now = Date.now()) {
  const ms = new Date(iso).getTime() - now
  if (ms <= 0) return t('انتهت المدة', 'Ended')
  const h = Math.floor(ms / 3600_000)
  if (h < 1) return t('أقل من ساعة', 'Under an hour')
  return h < 48 ? hours(h) : days(Math.floor(h / 24))
}
export function timeAgo(iso: string, now = Date.now()) {
  const ms = Math.max(0, now - new Date(iso).getTime())
  if (ms < 3600_000) return t('قبل أقل من ساعة', 'Under an hour ago')
  const text = ms < 2 * DAY ? hours(Math.floor(ms / 3600_000)) : days(Math.floor(ms / DAY))
  return t(`قبل ${text}`, `${text} ago`)
}

export const PLANS: Plan[] = ['month', 'half_year', 'permanent']
export const PLAN_PRICE: Record<Plan, number> = { month: 30, half_year: 130, permanent: 300 }
export const planName = (p: Plan | 'trial') =>
  ({ trial: t('تجربة مجانية', 'Free trial'), month: t('شهري', 'Monthly'), half_year: t('ستة أشهر', 'Six months'), permanent: t('دائم', 'Lifetime') })[p]

/** Stored in Arabic by the first version of this site, so the Arabic text stays the stored value. */
export const METHODS: [stored: string, en: string][] = [
  ['نقداً', 'Cash'], ['زين كاش', 'Zain Cash'], ['ماستركارد / كي كارد', 'Mastercard / Qi Card'], ['حوالة', 'Money transfer'], ['أخرى', 'Other'],
]
export const methodName = (m: string | null) => (m ? t(m, METHODS.find(([ar]) => ar === m)?.[1] ?? m) : '—')

export const fmtMoney = (amount: number | string, currency: Currency = 'USD') => {
  const n = Number(amount)
  const text = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 })
  return currency === 'USD' ? `${n < 0 ? '-' : ''}$${text}` : `${n < 0 ? '-' : ''}${text} IQD`
}

/** Arabic and Persian digits to 0-9. */
export const latinDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))

/** Returns null when the text is not a clear amount the database can hold. */
export function parseAmount(text: string, currency: Currency = 'USD'): number | null {
  const s = latinDigits(text).trim().replace(/٫/g, '.').replace(/٬/g, ',')
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return null
  const plain = s.replace(/,/g, '')
  if ((plain.split('.')[1] ?? '').length > (currency === 'IQD' ? 0 : 2)) return null
  const n = Number(plain)
  return n < 1e10 ? n : null
}

export const DEVICE_RE = /^FL-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/
/** Accepts what people paste: lower case, spaces and invisible direction marks. */
export const cleanDevice = (s: string) => {
  const text = latinDigits(s).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').toUpperCase()
  // Customers send the ID inside a message: pasting the whole message is fine.
  return text.match(/(?<![A-Z0-9])FL-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}(?![A-Z0-9])/)?.[0] ?? text.replace(/\s/g, '')
}

/** International digits for wa.me, or null when the number can't be a WhatsApp number. */
export function waNumber(phone: string | null | undefined): string | null {
  let s = latinDigits(phone ?? '').replace(/[^\d+]/g, '')
  const international = s.startsWith('+') || s.startsWith('00')
  s = s.replace(/\D/g, '').replace(/^00/, '')
  if (s.startsWith('964')) s = '964' + s.slice(3).replace(/^0/, '')
  else if (/^07\d{9}$/.test(s)) s = '964' + s.slice(1)
  else if (/^7\d{9}$/.test(s) && !international) s = '964' + s
  else if (!international) return null
  if (s.startsWith('964')) return /^9647\d{9}$/.test(s) ? s : null
  return /^[1-9]\d{7,14}$/.test(s) ? s : null
}

export const waLink = (phone: string | null | undefined, text: string) =>
  `https://wa.me/${waNumber(phone) ?? ''}?text=${encodeURIComponent(text)}`

/** Search text without the spelling differences people type: hamza, taa marbuta, diacritics, digits, case. */
export const fold = (s: string | null | undefined) =>
  latinDigits(s ?? '')
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim()

/** Matches a name, or a phone typed in any form (0770…, +964770…, with spaces). */
export function matches(query: string, texts: (string | null | undefined)[], phone?: string | null) {
  const q = fold(query)
  if (!q) return true
  if (texts.some((t) => fold(t).includes(q))) return true
  if (!phone || !/^[\d\s+()-]+$/.test(q)) return false
  const strip = (s: string) => latinDigits(s).replace(/\D/g, '').replace(/^(00964|964)?0?/, '')
  const digits = strip(q)
  return digits.length > 1 && strip(phone).includes(digits)
}

/** One CSV cell. A leading ' stops Excel from running text such as =HYPERLINK(...) as a formula. */
export function csvCell(v: string | number | null | undefined) {
  let s = v == null ? '' : String(v)
  if (typeof v === 'string' && /^[\s\u200e\u200f\ufeff]*[=+\-@\t\r|＝＋－＠]/.test(s)) s = `'${s}`
  return /[",;\r\n\t]/.test(s) || s.startsWith("'") ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (rows: (string | number | null | undefined)[][]) =>
  '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
