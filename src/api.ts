import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { demo, fetchPage, stillAdmin } from '#backend'
import { errorText } from './errors'
import { waLink } from './format'
import type { Tables } from './types'

export { codesFor, demo, rpc, saveShop } from '#backend'
export { AppError, errorText, UserError } from './errors'

/** The preview's customers are invented, so WhatsApp opens without a number instead of writing to a stranger. */
export const whatsappUrl = (phone: string | null | undefined, text: string) => waLink(demo?.fictional(phone) ? null : phone, text)

// One owner with a few hundred shops: loading whole tables keeps search instant and forgiving about spelling.
const PAGE = 1000
async function fetchAll<K extends keyof Tables>(table: K) {
  const rows: Tables[K][] = []
  for (;;) {
    const page = await fetchPage(table, rows.length, PAGE)
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

let cache: { [K in keyof Tables]?: Tables[K][] } = {}
let generation = 0
const latest: Partial<Record<keyof Tables, number>> = {}
const listeners = new Set<() => void>()
const setCache = (next: typeof cache) => {
  cache = next
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const clearCache = () => {
  generation++ // answers still on the way belong to the old session
  setCache({})
}

let ticket = 0
async function loadTables(names: (keyof Tables)[]) {
  const mine = ++ticket
  const born = generation
  names.forEach((n) => (latest[n] = mine))
  await stillAdmin()
  const results = await Promise.all(names.map((n) => fetchAll(n)))
  if (born !== generation) return
  const next = { ...cache }
  names.forEach((n, i) => {
    if (latest[n] === mine) Object.assign(next, { [n]: results[i] })
  })
  setCache(next)
}

/** The tables a screen needs. Shows what is already known at once, then refreshes it. */
export function useTables<K extends keyof Tables>(...names: K[]) {
  const all = useSyncExternalStore(subscribe, () => cache)
  const [error, setError] = useState<string | null>(null)
  const id = names.join()
  const reload = useCallback(async () => {
    try {
      await loadTables(id.split(',') as K[])
      setError(null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [id])
  useEffect(() => void reload(), [reload])
  const data = names.every((n) => all[n]) ? (all as { [P in K]: Tables[P][] }) : null
  return { data, error, reload }
}

/** Everything the screens show about customers, devices and money. */
export const MAIN = ['devices', 'shops', 'licenses', 'trials', 'codes', 'moves', 'payments', 'refunds'] as const
export type Main = { [K in (typeof MAIN)[number]]: Tables[K][] }
