import type { ReactNode } from 'react'
import type { Main } from './api'
import { fmtDate, fmtDateTime, fmtMoney, methodName, planName } from './format'
import { t } from './i18n'
import type { Tone } from './state'
import type { AuditRow, TrialExtension } from './types'
import { A, Empty, Icon, Ltr, type IconName } from './ui'

export interface Happening { key: string; at: string; icon: IconName; tone: Tone; title: string; device?: string | null; body?: ReactNode }
type Source = Main & { trial_extensions?: TrialExtension[]; audit_log?: AuditRow[] }

/** One story made of all tables, newest first. */
export function happenings(d: Source, devices?: Set<string>, shop?: string): Happening[] {
  const mine = (id: string | null | undefined, s?: string | null) => !devices || (id != null && devices.has(id)) || (shop != null && s === shop)
  const out: Happening[] = []
  const codeOf = new Map(d.codes.map((c) => [c.payment_id, c]))
  const why = (r: unknown) => (r ? <>{t('السبب:', 'Reason:')} <bdi>{String(r)}</bdi></> : undefined)
  for (const x of d.trials) if (mine(x.device_id)) out.push({ key: `t${x.device_id}`, at: x.started_at, icon: 'clock', tone: 'info', title: t('بدأت التجربة المجانية', 'Free trial started'), device: x.device_id })
  for (const x of d.trial_extensions ?? []) if (mine(x.device_id)) out.push({ key: `x${x.id}`, at: x.at, icon: 'clock', tone: 'info', title: t(`مُدّدت التجربة حتى ${fmtDate(x.new_expires)}`, `Trial extended to ${fmtDate(x.new_expires)}`), device: x.device_id, body: why(x.reason) })
  for (const p of d.payments) {
    const c = codeOf.get(p.id)
    if (!mine(c?.device_id, p.shop_id)) continue
    out.push({ key: `p${p.id}`, at: p.created_at, icon: 'money', tone: 'good', title: t(`دفعة ${fmtMoney(p.amount, p.currency)} وإصدار كود، ${planName(p.plan)}`, `Payment of ${fmtMoney(p.amount, p.currency)} and code issued, ${planName(p.plan)}`), device: c?.device_id, body: <bdi>{[methodName(p.method), p.receipt_ref, p.note].filter(Boolean).join(t('، ', ', '))}</bdi> })
    if (p.voided_at) out.push({ key: `v${p.id}`, at: p.voided_at, icon: 'ban', tone: 'bad', title: t(`أُلغيت دفعة ${fmtMoney(p.amount, p.currency)}`, `Payment of ${fmtMoney(p.amount, p.currency)} voided`), device: c?.device_id, body: why(p.void_reason) })
    for (const r of d.refunds.filter((r) => r.payment_id === p.id)) out.push({ key: `r${r.id}`, at: r.at, icon: 'refund', tone: 'warn', title: t(`أُرجع ${fmtMoney(r.amount, p.currency)}`, `${fmtMoney(r.amount, p.currency)} refunded`), device: c?.device_id, body: why(r.reason) })
  }
  for (const c of d.codes) if (c.used_at && mine(c.device_id, c.shop_id)) out.push({ key: `c${c.code}`, at: c.used_at, icon: 'check', tone: 'good', title: t(`فعّل الزبون الكود، ${planName(c.plan)}`, `Customer activated the code, ${planName(c.plan)}`), device: c.device_id, body: <Ltr>{c.code}</Ltr> })
  for (const m of d.moves) if (mine(m.from_device) || mine(m.to_device)) out.push({ key: `m${m.id}`, at: m.at, icon: 'move', tone: 'info', title: m.free ? t('نقل مجاني إلى جهاز آخر', 'Free transfer to another device') : t('نقل إضافي إلى جهاز آخر', 'Extra transfer to another device'), device: m.to_device, body: <><Ltr>{m.from_device}</Ltr> {t('←', '→')} <Ltr>{m.to_device}</Ltr>{m.reason && <> · <bdi>{m.reason}</bdi></>}</> })
  for (const a of d.audit_log ?? []) {
    const id = a.details?.device as string | undefined
    if ((a.action === 'suspend' || a.action === 'resume' || a.action === 'void_code') && mine(id))
      out.push({ key: `a${a.id}`, at: a.at, icon: a.action === 'suspend' ? 'pause' : a.action === 'resume' ? 'play' : 'ban', tone: a.action === 'resume' ? 'good' : 'bad', title: a.action === 'suspend' ? t('أُوقف الترخيص', 'License suspended') : a.action === 'resume' ? t('أُعيد تشغيل الترخيص', 'License reactivated') : t('أُلغي كود غير مستخدم', 'Unused code canceled'), device: id, body: why(a.details?.reason) })
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}

export const Timeline = ({ rows, showDevice, limit = Infinity, empty }: { rows: Happening[]; showDevice?: boolean; limit?: number; empty?: string }) =>
  !rows.length ? <Empty>{empty ?? t('لا يوجد شيء بعد.', 'Nothing yet.')}</Empty> : (
    <ol className="timeline">
      {rows.slice(0, limit).map((h) => (
        <li key={h.key}>
          <i className={`dot ${h.tone}`}><Icon name={h.icon} size={16} /></i>
          <div><b>{h.title}</b>{h.body && <p>{h.body}</p>}<small>{fmtDateTime(h.at)}{showDevice && h.device && <> · <A to={`/devices/${h.device}`}><Ltr>{h.device}</Ltr></A></>}</small></div>
        </li>
      ))}
    </ol>
  )
