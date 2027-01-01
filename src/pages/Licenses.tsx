import { useState } from 'react'
import { MAIN, useTables, type Main } from '../api'
import { Manage, PlayCustomer, VoidCodeDialog } from '../actions'
import { fmtDate, fmtDateTime, fmtMoney, matches, planName, timeAgo } from '../format'
import { happenings, Timeline } from '../history'
import { t } from '../i18n'
import { deviceStates, type DeviceState } from '../state'
import type { AuditRow, Code, TrialExtension } from '../types'
import { A, Badge, CopyButton, Empty, Icon, Loaded, Ltr, Money, More, Search, Seg, Title, useSort } from '../ui'
import { CodeDialog } from '../whatsapp'
import { Ends, Status } from './Customers'

const TABS = ['licenses', 'pending', 'used', 'void', 'history'] as const
type Tab = (typeof TABS)[number]
type Data = Main & { trial_extensions: TrialExtension[]; audit_log: AuditRow[] }

export function Licenses({ params }: { params: URLSearchParams }) {
  const q = useTables(...MAIN, 'trial_extensions', 'audit_log')
  const wanted = params.get('tab') as Tab
  const [tab, setTab] = useState<Tab>(TABS.includes(wanted) ? wanted : 'licenses')
  const [text, setText] = useState('')
  return (
    <>
      <Title actions={<A to="/activate" className="btn primary"><Icon name="plus" />{t('تفعيل جديد', 'New Activation')}</A>}>{t('التراخيص والأكواد', 'Licenses and codes')}</Title>
      <Loaded q={q}>{(d) => {
        const codes = (s: Code['status']) => d.codes.filter((c) => c.status === s)
        return (
          <>
            <Seg label={t('القسم', 'Section')} value={tab} onChange={setTab} options={[
              ['licenses', t('التراخيص', 'Licenses')], ['pending', t('أكواد غير مستخدمة', 'Unused codes'), codes('pending').length], ['used', t('أكواد مُفعّلة', 'Activated codes'), codes('used').length],
              ['void', t('أكواد ملغاة', 'Canceled codes'), codes('void').length], ['history', t('سجل التفعيل', 'Activation history')],
            ]} />
            {tab === 'licenses' ? <List d={d} start={params.get('show') ?? 'all'} reload={() => void q.reload()} />
              : tab === 'history' ? <History d={d} />
              : <><Search value={text} onChange={setText} placeholder={t('ابحث بالكود أو الجهاز أو الزبون', 'Search code, device or customer')} /><Codes key={tab} d={d} status={tab} text={text} reload={() => void q.reload()} /></>}
          </>
        )
      }}</Loaded>
    </>
  )
}

const TESTS: Record<string, (x: DeviceState) => boolean> = {
  all: (x) => x.plan != null, paid: (x) => x.kind === 'active' && x.plan !== 'permanent', month: (x) => x.kind === 'active' && x.plan === 'month', half_year: (x) => x.kind === 'active' && x.plan === 'half_year',
  permanent: (x) => x.kind === 'active' && x.plan === 'permanent', trial: (x) => x.kind === 'trial', soon: (x) => x.soon, expired: (x) => x.kind === 'expired', trial_over: (x) => x.kind === 'trial_over', suspended: (x) => x.kind === 'suspended',
}
function List({ d, start, reload }: { d: Main; start: string; reload: () => void }) {
  const [show, setShow] = useState(start in TESTS ? start : 'all')
  const [text, setText] = useState('')
  const states = deviceStates(d)
  const names: [string, string][] = [
    ['all', t('كل التراخيص', 'All licenses')], ['paid', t('اشتراكات فعّالة', 'Active subscriptions')], ['month', t('شهري فعّال', 'Active monthly')], ['half_year', t('ستة أشهر فعّال', 'Active six months')], ['permanent', t('دائم', 'Lifetime')],
    ['trial', t('تجارب جارية', 'Running trials')], ['soon', t('تنتهي قريباً', 'Ending soon')], ['expired', t('اشتراكات منتهية', 'Expired subscriptions')], ['trial_over', t('تجارب منتهية', 'Ended trials')], ['suspended', t('موقوفة', 'Suspended')],
  ]
  const found = states.filter((x) => TESTS[show]!(x) && matches(text, [x.device.id, x.device.id.replace(/-/g, ''), x.device.label, x.shop?.name, x.shop?.contact_name], x.shop?.phone))
  const { sorted, Th, Select } = useSort(found, { shop: (x) => x.shop?.name, plan: (x) => x.plan, started: (x) => x.started, expires: (x) => x.expires, seen: (x) => x.device.last_verified }, show === 'all' ? 'started' : 'expires', show === 'all')
  const [limit, setLimit] = useState(50)
  return (
    <>
      <div className="filters">
        <Search value={text} onChange={setText} placeholder={t('ابحث بالجهاز أو الزبون', 'Search device or customer')} />
        <select aria-label={t('تصفية', 'Filter')} value={show} onChange={(e) => setShow(e.target.value)}>{names.map(([k, l]) => <option key={k} value={k}>{l} ({states.filter(TESTS[k]!).length})</option>)}</select>
        {Select([['started', t('بداية الترخيص', 'Start date')], ['expires', t('تاريخ الانتهاء', 'End date')], ['seen', t('آخر تحقق', 'Last verification')], ['shop', t('الزبون', 'Customer')]])}
      </div>
      {!sorted.length ? <Empty>{t('لا يوجد ترخيص مطابق.', 'No matching license.')}</Empty> : (
        <div className="table-wrap"><table>
          <thead><tr><th>{t('الجهاز', 'Device')}</th>{Th('shop', t('الزبون', 'Customer'))}{Th('plan', t('الباقة', 'Plan'))}{Th('started', t('البداية', 'Started'))}{Th('expires', t('الانتهاء', 'Ends'))}{Th('seen', t('آخر تحقق ناجح', 'Last verification'))}<th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
          <tbody>{sorted.slice(0, limit).map((x) => (
            <tr key={x.device.id}>
              <td className="main"><A to={`/devices/${x.device.id}`}><Ltr>{x.device.id}</Ltr></A></td>
              <td data-label={t('الزبون', 'Customer')}>{x.shop ? <A to={`/customers/${x.shop.id}`}><bdi>{x.shop.name}</bdi></A> : '—'}</td>
              <td data-label={t('الباقة', 'Plan')}>{planName(x.plan!)}</td>
              <td data-label={t('البداية', 'Started')}>{fmtDate(x.started)}</td>
              <td data-label={t('الانتهاء', 'Ends')}><Ends x={x} /></td>
              <td data-label={t('آخر تحقق ناجح', 'Last verification')} title={fmtDateTime(x.device.last_verified)}>{x.device.last_verified ? timeAgo(x.device.last_verified) : '—'}</td>
              <td data-label={t('الحالة', 'Status')}><Status x={x} /></td>
              <td className="tools"><Manage x={x} d={d} reload={reload} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <More left={sorted.length - limit} onClick={() => setLimit(limit + 50)} />
    </>
  )
}

function Codes({ d, status, text, reload }: { d: Main; status: Code['status']; text: string; reload: () => void }) {
  const [limit, setLimit] = useState(30)
  const [open, setOpen] = useState<{ code: Code; kind: 'share' | 'void' } | null>(null)
  const shops = new Map(d.shops.map((s) => [s.id, s])), payments = new Map(d.payments.map((p) => [p.id, p]))
  const when = (c: Code) => c.used_at ?? c.created_at
  const rows = d.codes.filter((c) => c.status === status && matches(text, [c.code, c.device_id, shops.get(c.shop_id ?? '')?.name])).sort((a, b) => when(b).localeCompare(when(a)))
  if (!rows.length) return <Empty>{status === 'pending' ? t('لا توجد أكواد بانتظار التفعيل.', 'No codes are waiting.') : t('لا توجد أكواد هنا.', 'No codes here.')}</Empty>
  return (
    <>
      <div className="table-wrap"><table>
        <thead><tr><th>{t('الكود', 'Code')}</th><th>{t('الزبون', 'Customer')}</th><th>{t('الجهاز', 'Device')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('صدر في', 'Issued')}</th>{status === 'used' && <th>{t('فُعّل في', 'Activated')}</th>}<th></th></tr></thead>
        <tbody>{rows.slice(0, limit).map((c) => {
          const p = payments.get(c.payment_id ?? ''), shop = shops.get(c.shop_id ?? '')
          return (
            <tr key={c.code}>
              <td className="main"><Ltr className={status === 'void' ? 'struck' : ''}>{c.code}</Ltr></td>
              <td data-label={t('الزبون', 'Customer')}><A to={`/customers/${c.shop_id}`}><bdi>{shop?.name ?? '—'}</bdi></A></td>
              <td data-label={t('الجهاز', 'Device')}><A to={`/devices/${c.device_id}`}><Ltr>{c.device_id}</Ltr></A></td>
              <td data-label={t('الباقة', 'Plan')}>{planName(c.plan)}</td>
              <td data-label={t('المبلغ', 'Amount')}>{p ? <span><Money>{fmtMoney(p.amount, p.currency)}</Money>{p.voided_at && <Badge tone="bad">{t('ملغاة', 'Voided')}</Badge>}</span> : '—'}</td>
              <td data-label={t('صدر في', 'Issued')}>{fmtDateTime(c.created_at)}</td>
              {status === 'used' && <td data-label={t('فُعّل في', 'Activated')}>{fmtDateTime(c.used_at)}</td>}
              <td className="tools">{status === 'pending' && <><CopyButton text={c.code} /><button onClick={() => setOpen({ code: c, kind: 'share' })}>{t('إرسال', 'Send')}</button><button className="danger-text" onClick={() => setOpen({ code: c, kind: 'void' })}>{t('إلغاء', 'Cancel')}</button></>}</td>
            </tr>
          )
        })}</tbody>
      </table></div>
      <More left={rows.length - limit} onClick={() => setLimit(limit + 50)} />
      {status === 'pending' && <PlayCustomer code={rows[0]!} reload={reload}>{t('للمعاينة فقط: تصرّف كأن الزبون أدخل أول كود في القائمة.', 'Preview only: act as if the customer typed in the first code of the list.')}</PlayCustomer>}
      {open?.kind === 'share' && <CodeDialog code={open.code} phone={shops.get(open.code.shop_id ?? '')?.phone} onClose={() => setOpen(null)} />}
      {open?.kind === 'void' && <VoidCodeDialog code={open.code} onClose={() => setOpen(null)} onDone={reload} />}
    </>
  )
}

function History({ d }: { d: Data }) {
  const [limit, setLimit] = useState(30)
  // Money has its own page; here only what changed a license.
  const rows = happenings(d).filter((h) => !/^[pvr]/.test(h.key))
  return <section className="card"><Timeline rows={rows} showDevice limit={limit} /><More left={rows.length - limit} onClick={() => setLimit(limit + 50)} /></section>
}
