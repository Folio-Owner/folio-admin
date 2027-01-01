import { useState } from 'react'
import { MAIN, useTables, type Main } from '../api'
import { AssignDialog, Manage, ShopDialog } from '../actions'
import { ledger, total } from '../finance'
import { baghdadDay, fmtDate, fmtMoney, matches, methodName, planName, timeLeft } from '../format'
import { happenings, Timeline } from '../history'
import { count, t } from '../i18n'
import { go } from '../router'
import { deviceStates, type DeviceState, type Kind } from '../state'
import type { Shop } from '../types'
import { A, Badge, Empty, Icon, Loaded, Ltr, Money, Search, Title, useSort, useToast } from '../ui'
import { ContactDialog } from '../whatsapp'

/** Map.groupBy is missing from phones only a few years old. */
function groupBy<T, K>(rows: T[], key: (row: T) => K) {
  const out = new Map<K, T[]>()
  for (const r of rows) out.set(key(r), [...(out.get(key(r)) ?? []), r])
  return out
}
interface Row { shop: Shop; states: DeviceState[]; paid: number; next: string | null }
/** What works comes first, what is left over last. */
const ORDER: Kind[] = ['active', 'trial', 'suspended', 'expired', 'trial_over', 'none', 'moved']
const customerRows = (d: Main): Row[] => {
  const states = groupBy(deviceStates(d), (x) => x.shop?.id), money = groupBy(ledger(d), (e) => e.payment.shop_id)
  return d.shops.map((shop) => {
    const own = (states.get(shop.id) ?? []).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
    return { shop, states: own, paid: total(money.get(shop.id) ?? []), next: own.filter((x) => x.kind === 'active' && x.expires).map((x) => x.expires!).sort()[0] ?? null }
  })
}
export const Ends = ({ x }: { x: DeviceState }) =>
  x.plan === 'permanent' ? <span>{t('لا ينتهي', 'Never')}</span> : !x.expires ? <>—</> : (
    <span>{fmtDate(x.expires)}<small className={x.soon ? 'soon' : ''}>{new Date(x.expires).getTime() > Date.now() ? t(`باقي ${timeLeft(x.expires)}`, `${timeLeft(x.expires)} left`) : t('انتهت المدة', 'Ended')}</small></span>
  )
export const Status = ({ x }: { x: DeviceState }) => (
  <span className="badges"><Badge tone={x.tone}>{x.label}</Badge>{x.pending.length > 0 && <Badge tone="warn">{t('كود غير مستخدم', 'Unused code')}</Badge>}</span>
)

type Show = 'all' | 'active' | 'soon' | 'trial' | 'expired' | 'suspended' | 'pending' | 'none'
export function Customers() {
  const q = useTables(...MAIN)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <Title sub={q.data && count(q.data.shops.length, ['زبون واحد', 'زبونان', 'زبائن', 'زبوناً'], ['customer', 'customers'])} actions={<button className="primary" onClick={() => setAdding(true)}><Icon name="plus" />{t('زبون جديد', 'New customer')}</button>}>{t('الزبائن', 'Customers')}</Title>
      <Loaded q={q}>{(d) => <List d={d} reload={() => void q.reload()} />}</Loaded>
      {adding && <ShopDialog onClose={() => setAdding(false)} onSaved={(id) => go(`/customers/${id}`)} />}
    </>
  )
}

function List({ d, reload }: { d: Main; reload: () => void }) {
  const [text, setText] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [plan, setPlan] = useState('')
  const [city, setCity] = useState('')
  const [open, setOpen] = useState<{ row: Row; kind: 'edit' | 'contact' } | null>(null)
  const toast = useToast()
  const fits = (x: DeviceState) =>
    (show === 'all' || (show === 'soon' ? x.soon : show === 'pending' ? x.pending.length > 0 : show === 'expired' ? x.kind === 'expired' || x.kind === 'trial_over' : x.kind === show)) && (!plan || x.plan === plan)
  const found = customerRows(d).filter(({ shop, states }) =>
    matches(text, [shop.name, shop.contact_name, shop.city, shop.notes, ...states.flatMap((x) => [x.device.id, x.device.id.replace(/-/g, '')])], shop.phone) &&
    (!city || shop.city === city) && ((show === 'all' && !plan) || (show === 'none' && !plan && !states.length) || states.some(fits)))
  const { sorted, Th, Select } = useSort(found, {
    name: (r) => r.shop.name, next: (r) => r.next, paid: (r) => r.paid, added: (r) => r.shop.created_at, started: (r) => r.states.map((x) => x.started).filter(Boolean).sort().at(-1),
  }, 'added', true)
  const cities = [...new Set(d.shops.map((s) => s.city).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, 'ar'))
  return (
    <>
      <div className="filters">
        <Search value={text} onChange={setText} placeholder={t('ابحث بالمطبعة أو الزبون أو الهاتف أو معرّف الجهاز', 'Search shop, customer, phone or Device ID')} />
        <select aria-label={t('الحالة', 'Status')} value={show} onChange={(e) => setShow(e.target.value as Show)}>
          {([['all', t('كل الحالات', 'All statuses')], ['active', t('فعّال', 'Active')], ['soon', t('ينتهي قريباً', 'Ending soon')], ['trial', t('تجربة', 'Trial')], ['expired', t('منتهٍ', 'Ended')], ['suspended', t('موقوف', 'Suspended')], ['pending', t('كود غير مستخدم', 'Unused code')], ['none', t('بلا ترخيص', 'No license')]] as [Show, string][]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select aria-label={t('الباقة', 'Plan')} value={plan} onChange={(e) => setPlan(e.target.value)}>
          <option value="">{t('كل الباقات', 'All plans')}</option>
          {(['trial', 'month', 'half_year', 'permanent'] as const).map((p) => <option key={p} value={p}>{planName(p)}</option>)}
        </select>
        <select aria-label={t('المدينة', 'City')} value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">{t('كل المدن', 'All cities')}</option>{cities.map((c) => <option key={c}>{c}</option>)}
        </select>
        {Select([['added', t('الأحدث', 'Date added')], ['name', t('الاسم', 'Name')], ['next', t('الانتهاء', 'End date')], ['paid', t('المدفوع', 'Total paid')]])}
      </div>
      {!sorted.length ? <Empty>{d.shops.length ? t('لا يوجد زبون مطابق.', 'No matching customer.') : t('لا يوجد زبائن بعد. ابدأ بإضافة أول زبون.', 'No customers yet. Start by adding the first one.')}</Empty> : (
        <div className="table-wrap"><table className="customers">
          <thead><tr>{Th('name', t('المطبعة والزبون', 'Shop and customer'))}<th>{t('الجهاز', 'Device')}</th><th>{t('الباقة', 'Plan')}</th>{Th('started', t('التفعيل', 'Activated'))}{Th('next', t('الانتهاء', 'Ends'))}<th>{t('الحالة', 'Status')}</th>{Th('paid', t('المدفوع', 'Total paid'))}<th></th></tr></thead>
          {sorted.map((row) => {
            const { shop, states, paid } = row
            const lines: (DeviceState | null)[] = states.length ? states : [null]
            return (
              <tbody key={shop.id}>
                {lines.map((x, i) => (
                  <tr key={x?.device.id ?? 'none'}>
                    {i === 0 && (
                      <td className="main" rowSpan={lines.length}>
                        <A to={`/customers/${shop.id}`}><bdi>{shop.name}</bdi></A>
                        <small><bdi>{[shop.contact_name, shop.city].filter(Boolean).join(t('، ', ', ')) || '—'}</bdi></small>
                        {shop.phone && <small><Ltr>{shop.phone}</Ltr></small>}
                        {shop.notes && <small className="note-line" title={shop.notes}><Icon name="file" size={14} /><bdi>{shop.notes}</bdi></small>}
                      </td>
                    )}
                    {x ? <>
                      <td data-label={t('الجهاز', 'Device')} className="dev"><span><A to={`/devices/${x.device.id}`}><Ltr>{x.device.id}</Ltr></A>{x.device.label && <small><bdi>{x.device.label}</bdi></small>}</span></td>
                      <td data-label={t('الباقة', 'Plan')}>{x.plan ? planName(x.plan) : '—'}</td>
                      <td data-label={t('التفعيل', 'Activated')}>{fmtDate(x.started)}</td>
                      <td data-label={t('الانتهاء', 'Ends')}><Ends x={x} /></td>
                      <td data-label={t('الحالة', 'Status')}><Status x={x} /></td>
                    </> : <td colSpan={5} className="none">{t('لا يوجد جهاز بعد', 'No device yet')}</td>}
                    {i === 0 && <>
                      <td data-label={t('المدفوع', 'Total paid')} rowSpan={lines.length} className="paid"><b><Money>{fmtMoney(paid)}</Money></b></td>
                      <td rowSpan={lines.length} className="tools">
                        <button className="icon-btn wa" title={t('واتساب', 'WhatsApp')} aria-label={`${t('واتساب', 'WhatsApp')} ${shop.name}`} onClick={() => setOpen({ row, kind: 'contact' })}><Icon name="chat" /></button>
                        <button className="icon-btn" title={t('تعديل', 'Edit')} aria-label={`${t('تعديل', 'Edit')} ${shop.name}`} onClick={() => setOpen({ row, kind: 'edit' })}><Icon name="edit" /></button>
                      </td>
                    </>}
                  </tr>
                ))}
              </tbody>
            )
          })}
        </table></div>
      )}
      {open?.kind === 'contact' && <ContactDialog shop={open.row.shop} states={open.row.states} onClose={() => setOpen(null)} />}
      {open?.kind === 'edit' && <ShopDialog shop={open.row.shop} onClose={() => setOpen(null)} onSaved={() => { toast(t('تم الحفظ.', 'Saved.')); reload() }} />}
    </>
  )
}

const Visit = ({ day }: { day: string | null }) =>
  !day ? <>—</> : day < baghdadDay() ? <Badge tone="warn">{t('فات موعدها:', 'Overdue:')} {fmtDate(day)}</Badge> : day === baghdadDay() ? <Badge tone="info">{t('اليوم', 'Today')}</Badge> : <>{fmtDate(day)}</>

export function CustomerPage({ id }: { id: string }) {
  const q = useTables(...MAIN, 'trial_extensions', 'audit_log')
  const [open, setOpen] = useState<'edit' | 'device' | 'contact' | null>(null)
  const [limit, setLimit] = useState(12)
  const toast = useToast()
  const close = () => setOpen(null)
  const reload = () => void q.reload()
  return (
    <Loaded q={q}>
      {(d) => {
        const row = customerRows(d).find((r) => r.shop.id === id)
        if (!row) return <Empty>{t('هذا الزبون غير موجود.', 'This customer does not exist.')} <A to="/customers">{t('كل الزبائن', 'All customers')}</A></Empty>
        const { shop, states, paid } = row
        const money = ledger(d).filter((e) => e.payment.shop_id === id)
        const story = happenings(d, new Set(states.map((x) => x.device.id)), id)
        return (
          <>
            <p className="crumb"><A to="/customers">{t('الزبائن', 'Customers')}</A></p>
            <Title sub={shop.contact_name && <bdi>{shop.contact_name}</bdi>} actions={<>
              <button className="whatsapp" onClick={() => setOpen('contact')}><Icon name="chat" size={18} />{t('واتساب', 'WhatsApp')}</button>
              <button onClick={() => setOpen('edit')}><Icon name="edit" size={18} />{t('تعديل', 'Edit')}</button>
              <A className="btn primary" to={`/activate?shop=${shop.id}`}><Icon name="plus" size={18} />{t('تفعيل جديد', 'New Activation')}</A>
            </>}><bdi>{shop.name}</bdi></Title>
            <dl className="card facts">
              <div><dt>{t('واتساب', 'WhatsApp')}</dt><dd>{shop.phone ? <Ltr>{shop.phone}</Ltr> : '—'}</dd></div>
              <div><dt>{t('المدينة', 'City')}</dt><dd>{shop.city || '—'}</dd></div>
              <div><dt>{t('إجمالي المدفوع', 'Total paid')}</dt><dd><Money>{fmtMoney(paid)}</Money></dd></div>
              <div><dt>{t('الزيارة التالية', 'Next visit')}</dt><dd><Visit day={shop.next_visit} /></dd></div>
              <div><dt>{t('زبون منذ', 'Customer since')}</dt><dd>{fmtDate(shop.created_at)}</dd></div>
              {shop.notes && <div className="full"><dt>{t('ملاحظات إدارية', 'Administrative notes')}</dt><dd className="pre"><bdi>{shop.notes}</bdi></dd></div>}
            </dl>
            <div className="head"><h2>{t('الأجهزة والتراخيص', 'Devices and licenses')}</h2><button onClick={() => setOpen('device')}><Icon name="plus" size={18} />{t('إضافة جهاز', 'Add device')}</button></div>
            {!states.length && <Empty>{t('لا توجد أجهزة لهذا الزبون بعد.', 'This customer has no devices yet.')}</Empty>}
            <div className="device-cards">
              {states.map((x) => (
                <article className="card device" key={x.device.id}>
                  <div><A to={`/devices/${x.device.id}`}><Ltr className="id">{x.device.id}</Ltr></A>{x.device.label && <small><bdi>{x.device.label}</bdi></small>}</div>
                  <Status x={x} />
                  <p>{x.detail}{x.soon && <small className="soon">{t(`باقي ${timeLeft(x.expires!)}`, `${timeLeft(x.expires!)} left`)}</small>}</p>
                  <Manage x={x} d={d} reload={reload} />
                </article>
              ))}
            </div>
            <div className="split even">
              <section className="card">
                <h2>{t('سجل الزبون الكامل', 'Complete history')}</h2>
                <Timeline rows={story} showDevice={states.length > 1} limit={limit} />
                {story.length > limit && <button onClick={() => setLimit(Infinity)}>{t(`عرض السجل كاملاً (${story.length})`, `Show everything (${story.length})`)}</button>}
              </section>
              <section className="card">
                <h2>{t('المدفوعات', 'Payments')}</h2>
                {!money.length ? <Empty>{t('لا توجد دفعات.', 'No payments.')}</Empty> : (
                  <ul className="rows plain">
                    {money.map((e) => (
                      <li key={e.id}><div>
                        <span><b>{e.refund ? t('مبلغ مسترجع', 'Refund') : planName(e.payment.plan)}</b><small>{fmtDate(e.at)}{t('، ', ', ')}{methodName(e.refund ? e.refund.method : e.payment.method)}</small></span>
                        <span className="end"><b className={e.payment.voided_at ? 'struck' : ''}><Money>{fmtMoney(e.refund ? -e.refund.amount : e.payment.amount, e.payment.currency)}</Money></b>{e.payment.voided_at && <small>{t('ملغاة', 'Voided')}</small>}</span>
                      </div></li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
            {open === 'contact' && <ContactDialog shop={shop} states={states} onClose={close} />}
            {open === 'edit' && <ShopDialog shop={shop} onClose={close} onSaved={() => { toast(t('تم الحفظ.', 'Saved.')); reload() }} />}
            {open === 'device' && <AssignDialog shops={d.shops} devices={d.devices} shopId={shop.id} onClose={close} onDone={reload} />}
          </>
        )
      }}
    </Loaded>
  )
}
