import { useState } from 'react'
import { useTables } from '../api'
import { baghdadDay, fmtDate, fmtDateTime, fmtMoney, matches, planName } from '../format'
import { t } from '../i18n'
import type { Tone } from '../state'
import type { AuditRow, Currency, Plan, ReleaseStatus } from '../types'
import { A, Empty, Icon, Loaded, Ltr, Money, More, Search, Title, type IconName } from '../ui'
import { releaseStatus } from './Updates'

type Group = 'codes' | 'renewals' | 'licenses' | 'trials' | 'money' | 'releases' | 'records'
const ACTION = (): Record<string, [name: string, group: Group, icon: IconName, tone: Tone]> => ({
  issue_code: [t('دفعة وإصدار كود', 'Payment and code issued'), 'codes', 'key', 'good'],
  renewal: [t('تجديد: دفعة وإصدار كود', 'Renewal: payment and code issued'), 'renewals', 'key', 'good'],
  void_code: [t('إلغاء كود', 'Code canceled'), 'codes', 'ban', 'bad'],
  suspend: [t('إيقاف ترخيص', 'License suspended'), 'licenses', 'pause', 'bad'],
  resume: [t('إعادة تشغيل ترخيص', 'License reactivated'), 'licenses', 'play', 'good'],
  move: [t('نقل ترخيص', 'License transferred'), 'licenses', 'move', 'info'],
  extend_trial: [t('تمديد تجربة', 'Trial extended'), 'trials', 'clock', 'info'],
  void_payment: [t('إلغاء دفعة', 'Payment voided'), 'money', 'ban', 'bad'],
  refund_payment: [t('إرجاع مبلغ', 'Refund recorded'), 'money', 'refund', 'warn'],
  save_release: [t('حفظ إصدار', 'Release saved'), 'releases', 'update', 'info'],
  set_release_status: [t('تغيير حالة إصدار', 'Release status changed'), 'releases', 'rocket', 'info'],
  set_pilots: [t('تحديد الأجهزة التجريبية', 'Pilot devices chosen'), 'releases', 'device', 'mute'],
  add_shop: [t('إضافة زبون', 'Customer added'), 'records', 'store', 'mute'],
  edit_shop: [t('تعديل زبون', 'Customer edited'), 'records', 'edit', 'mute'],
  assign_device: [t('ربط جهاز بزبون', 'Device linked to customer'), 'records', 'device', 'mute'],
})
const KEY = (): Record<string, string> => ({
  device: t('الجهاز', 'Device'), devices: t('الأجهزة', 'Devices'), shop: t('المطبعة', 'Shop'), old_shop: t('المطبعة السابقة', 'Previous shop'), label: t('اسم الجهاز', 'Device name'), plan: t('الباقة', 'Plan'), amount: t('المبلغ', 'Amount'),
  code_end: t('آخر الكود', 'Code ends with'), hours: t('الساعات', 'Hours'), old_expires: t('كان ينتهي', 'Ended'), new_expires: t('ينتهي الآن', 'Now ends'),
  from: t('من', 'From'), to: t('إلى', 'To'), free: t('مجاني', 'Free'), version: t('الإصدار', 'Version'), old: t('كان', 'Was'), new: t('أصبح', 'Now'), reason: t('السبب', 'Reason'),
})

export function Log() {
  const q = useTables('audit_log', 'shops')
  const [group, setGroup] = useState<Group | ''>('')
  const [text, setText] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [limit, setLimit] = useState(40)
  const actions = ACTION(), keys = KEY(), today = baghdadDay()
  return (
    <>
      <Title sub={t('كل ما فعله المدير، ولا يمكن تعديله أو حذفه. الأوقات بتوقيت بغداد.', 'Everything the administrator did. It can’t be edited or deleted. Baghdad time.')}>{t('سجل النشاط', 'Activity log')}</Title>
      <div className="filters">
        <Search value={text} onChange={setText} placeholder={t('ابحث بالزبون أو الجهاز أو السبب', 'Search customer, device or reason')} />
        <select aria-label={t('نوع العملية', 'Action type')} value={group} onChange={(e) => setGroup(e.target.value as Group)}>
          {([['', t('كل العمليات', 'All actions')], ['codes', t('أكواد التفعيل الجديدة', 'New activation codes')], ['renewals', t('تجديد الاشتراكات', 'Subscription renewals')], ['licenses', t('الإيقاف والنقل', 'Suspensions and transfers')], ['trials', t('تمديد التجارب', 'Trial extensions')], ['money', t('الدفعات والإرجاع', 'Payments and refunds')], ['releases', t('إصدارات البرنامج', 'Application releases')], ['records', t('بيانات الزبائن', 'Customer records')]] as [string, string][]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <span className="dates"><input type="date" aria-label={t('من تاريخ', 'From date')} max={to || today} value={from} onChange={(e) => setFrom(e.target.value)} /><input type="date" aria-label={t('إلى تاريخ', 'To date')} min={from} max={today} value={to} onChange={(e) => setTo(e.target.value)} /></span>
      </div>
      <Loaded q={q}>
        {(d) => {
          const names = new Map(d.shops.map((s) => [s.id, s.name]))
          const bits = (r: AuditRow) => Object.values(r.details ?? {}).flatMap((v) => (typeof v === 'object' ? [] : [String(v), names.get(String(v))]))
          // The server writes "issue_code" for every sale; a later one for the same device is a renewal.
          const sold = new Set<unknown>(), renewals = new Set<unknown>()
          for (const r of [...d.audit_log].reverse()) if (r.action === 'issue_code') {
            if (sold.has(r.details?.device)) renewals.add(r.id)
            sold.add(r.details?.device)
          }
          const kind = (r: AuditRow) => (renewals.has(r.id) ? 'renewal' : r.action)
          const inGroup = (r: AuditRow) => actions[kind(r)]?.[1] === group || (group === 'money' && r.action === 'issue_code')
          const rows = d.audit_log.filter((r) => r.action !== 'dashboard' && (!group || inGroup(r)) && (!from || baghdadDay(r.at) >= from) && (!to || baghdadDay(r.at) <= to) && matches(text, [actions[kind(r)]?.[0], ...bits(r)]))
          const show = (r: AuditRow, k: string, v: unknown) => {
            if (k === 'device' || k === 'from' || k === 'to') return <A to={`/devices/${String(v)}`}><Ltr>{String(v)}</Ltr></A>
            if (k === 'shop' || k === 'old_shop') return <A to={`/customers/${String(v)}`}><bdi>{names.get(String(v)) ?? '—'}</bdi></A>
            if (k === 'amount') return <Money>{fmtMoney(Number(v), (r.details?.currency as Currency) ?? 'USD')}</Money>
            if (k === 'plan') return planName(v as Plan)
            if (Array.isArray(v)) return v.length ? v.map((x) => <Ltr key={String(x)} className="tag">{String(x)}</Ltr>) : '—'
            if (typeof v === 'boolean') return v ? t('نعم', 'Yes') : t('لا', 'No')
            if (k.endsWith('expires')) return fmtDate(String(v))
            if (r.action === 'set_release_status' && (k === 'old' || k === 'new')) return releaseStatus(v as ReleaseStatus)[0]
            return <bdi>{String(v)}</bdi>
          }
          if (!rows.length) return <Empty>{t('لا توجد عمليات مطابقة.', 'No matching actions.')}</Empty>
          return (
            <section className="card">
              <ol className="timeline log">
                {rows.slice(0, limit).map((r) => {
                  const [name, , icon, tone] = actions[kind(r)] ?? [r.action, '', 'log' as IconName, 'mute' as Tone]
                  return (
                    <li key={r.id}>
                      <i className={`dot ${tone}`}><Icon name={icon} size={16} /></i>
                      <div>
                        <div className="log-head"><b>{name}</b><small>{fmtDateTime(r.at)} · {t('المدير', 'Administrator')}</small></div>
                        <p>{Object.entries(r.details ?? {}).filter(([k, v]) => keys[k] && !(k === 'old_shop' && v === r.details?.shop) && v !== '' && typeof v !== 'undefined' && (Array.isArray(v) || typeof v !== 'object')).map(([k, v]) => <span key={k}><em>{keys[k]}:</em> {show(r, k, v)}</span>)}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
              <More left={rows.length - limit} onClick={() => setLimit(limit + 60)} />
            </section>
          )
        }}
      </Loaded>
    </>
  )
}
