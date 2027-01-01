// The real backend. The preview build replaces this file with src/demo/backend.tsx and contains none of it.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { AppError } from '../errors'
import type { Tables } from '../types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const configured = Boolean(url && key)

/** Without a limit a dead connection would keep the buttons disabled forever. */
const fetchWithTimeout: typeof fetch = (input, init) =>
  fetch(input, init?.signal ? init : { ...init, signal: AbortSignal.timeout(30_000) })

export const supabase: SupabaseClient = configured
  ? createClient(url!, key!, {
      // sessionStorage: closing the tab signs out, so a borrowed computer keeps nothing.
      auth: { storage: window.sessionStorage, detectSessionInUrl: false, storageKey: 'folio-admin' },
      global: { fetch: fetchWithTimeout },
    })
  : (undefined as never)

type Reply = { error: { message: string; code?: string } | null; status: number }

/** `writes`: a lost reply to a write may still have been carried out, so it must not read as a plain failure. */
function check(r: Reply, writes: boolean) {
  if (!r.error) return
  if (r.status === 0 || r.status >= 502) throw new AppError(writes ? 'unknown_outcome' : 'offline')
  if (r.status === 401) throw new AppError('session')
  if (r.error.code === '42501') throw new AppError('not_admin')
  if (r.status >= 500) throw new AppError('server_error')
  throw new AppError(r.error.message)
}

export async function rpc<T = unknown>(name: string, args: Record<string, unknown> = {}, writes = true): Promise<T> {
  const r = await supabase.rpc(name, args)
  check(r, writes)
  return r.data as T
}

/** A session that was ended elsewhere, or is over 12 hours old, reads empty tables without an error. This asks first. */
export async function stillAdmin() {
  if (await rpc<boolean>('is_admin', {}, false)) return
  signOut()
  throw new AppError('session')
}

/** The id of a new shop is made here, so saving again after a lost reply can't create it twice. */
export async function saveShop(id: string, isNew: boolean, values: Partial<Tables['shops']>) {
  if (isNew) {
    const r = await supabase.from('shops').insert({ id, ...values })
    if (!r.error) return
    if (r.error.code !== '23505') return check(r, true)
  }
  // Asking for the row back turns "no row was allowed to change" into an error instead of silence.
  const r = await supabase.from('shops').update(values).eq('id', id).select('id')
  check(r, true)
  if (!r.data?.length) throw new AppError('not_admin')
}

/** Codes issued for one device, fresh from the server. */
export async function codesFor(device: string) {
  const r = await supabase.from('codes').select('*').eq('device_id', device)
  check(r, false)
  return r.data as Tables['codes'][]
}

const ORDER: Record<keyof Tables, [column: string, ascending: boolean][]> = {
  shops: [['created_at', false], ['id', true]],
  devices: [['id', true]],
  trials: [['device_id', true]],
  trial_extensions: [['at', false], ['id', true]],
  licenses: [['id', true]],
  payments: [['paid_at', false], ['id', true]],
  refunds: [['at', false], ['id', true]],
  codes: [['created_at', false], ['code', true]],
  moves: [['at', false], ['id', true]],
  releases: [['created_at', false], ['id', true]],
  release_pilots: [['release_id', true], ['device_id', true]],
  audit_log: [['at', false], ['id', false]],
}

export async function fetchPage<K extends keyof Tables>(table: K, from: number, size: number): Promise<Tables[K][]> {
  let q = supabase.from(table).select('*')
  // Older versions logged every opening of the home page, which would bury everything else.
  if (table === 'audit_log') q = q.neq('action', 'dashboard')
  for (const [column, ascending] of ORDER[table]) q = q.order(column, { ascending })
  const r = await q.range(from, from + size - 1)
  check(r, false)
  return r.data as Tables[K][]
}


export { Login } from './Login'
export const signOut = () => void supabase.auth.signOut({ scope: 'local' })
export function onSignedOut(act: () => void) {
  if (!configured) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') act() })
  return () => data.subscription.unsubscribe()
}
export const problem = configured ? null : 'VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY'
/** Only the preview has this. */
export const demo = null as null | {
  Bar: () => React.ReactNode
  activate: (device: string, code: string) => Promise<void>
  fictional: (phone: string | null | undefined) => boolean
}
/** True when a session can be continued without asking. The real login page decides that itself. */
export const resumed = () => false
