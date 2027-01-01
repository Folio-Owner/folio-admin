import type { Main } from './api'
import { baghdadDay } from './format'
import type { Code, Payment, Plan, Refund } from './types'

/** One line of the money book. A refund is its own line on the day it was paid out; a voided payment counts as zero. */
export interface Entry {
  id: string
  at: string
  day: string
  payment: Payment
  refund?: Refund
  code?: Code
  /** USD cents that count toward revenue. Cents, because adding fractions drifts. */
  cents: number
}

export function ledger(d: Pick<Main, 'payments' | 'refunds' | 'codes'>): Entry[] {
  const codes = new Map(d.codes.map((c) => [c.payment_id, c]))
  const payments = new Map(d.payments.map((p) => [p.id, p]))
  const cents = (p: Payment, amount: number) => (p.voided_at || p.currency !== 'USD' ? 0 : Math.round(Number(amount) * 100))
  const rows: Entry[] = d.payments.map((p) => ({ id: p.id, at: p.paid_at, day: baghdadDay(p.paid_at), payment: p, code: codes.get(p.id), cents: cents(p, p.amount) }))
  for (const r of d.refunds) {
    const p = payments.get(r.payment_id)
    if (p) rows.push({ id: r.id, at: r.at, day: baghdadDay(r.at), payment: p, refund: r, code: codes.get(p.id), cents: -cents(p, r.amount) })
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at))
}

export const total = (rows: Entry[]) => rows.reduce((n, e) => n + e.cents, 0) / 100
export const byPlan = (rows: Entry[]) =>
  Object.fromEntries((['month', 'half_year', 'permanent'] as Plan[]).map((p) => [p, total(rows.filter((e) => e.payment.plan === p))])) as Record<Plan, number>
export const refundedOf = (d: Pick<Main, 'refunds'>, payment: string) =>
  d.refunds.filter((r) => r.payment_id === payment).reduce((n, r) => n + Math.round(Number(r.amount) * 100), 0) / 100
