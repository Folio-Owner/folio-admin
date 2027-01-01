import { useState } from 'react'
import { MAIN, rpc, useTables, type Main } from '../api'
import { PLAN_COLOR, PlanBars } from '../charts'
import { byPlan, ledger, refundedOf, total, type Entry } from '../finance'
import { addDays, baghdadDay, fmtDate, fmtMoney, fmtTime, matches, METHODS, methodName, parseAmount, planName, PLANS, toCsv } from '../format'
import { count, isRtl, t } from '../i18n'
import type { Payment, Plan } from '../types'
import { A, Badge, Dialog, download, Empty, Field, Icon, Loaded, Ltr, Money, More, Notice, Reason, ReasonDialog, Search, Seg, Title, useToast } from '../ui'
import { toXlsx } from '../xlsx'

type Range = 'today' | 'month' | 'year' | 'all' | 'custom'
export function Sales({ params }: { params: URLSearchParams }) {
  const q = useTables(...MAIN)
  const wanted = params.get('range') as Range
  return <Loaded q={q}>{(d) => <Book d={d} start={['today', 'month', 'year'].includes(wanted) ? wanted : 'all'} reload={() => void q.reload()} />}</Loaded>
}

function Book({ d, start, reload }: { d: Main; start: Range; reload: () => void }) {
  const today = baghdadDay()
  const [range, setRange] = useState<Range>(start)
  const [from, setFrom] = useState(addDays(today, -29))
  const [to, setTo] = useState(today)
  const [text, setText] = useState('')
  const [plan, setPlan] = useState<Plan | ''>('')
  const [method, setMethod] = useState('')
  const [kind, setKind] = useState<'' | 'paid' | 'refund' | 'void'>('')
  const [limit, setLimit] = useState(40)
  const [open, setOpen] = useState<{ kind: 'refund' | 'void'; payment: Payment } | null>(null)
  const toast = useToast()

  const all = ledger(d)
  const shops = new Map(d.shops.map((s) => [s.id, s]))
  const within: Record<Range, (day: string) => boolean> = {
    today: (x) => x === today, month: (x) => x.slice(0, 7) === today.slice(0, 7), year: (x) => x.slice(0, 4) === today.slice(0, 4), all: () => true, custom: (x) => (!from || x >= from) && (!to || x <= to),
  }
  const inRange = all.filter((e) => within[range](e.day))
  const plans = byPlan(inRange)
  const kindOf = (e: Entry) => (e.refund ? 'refund' : e.payment.voided_at ? 'void' : 'paid')
  const rows = inRange.filter((e) => {
    const shop = shops.get(e.payment.shop_id ?? '')
    return (!plan || e.payment.plan === plan) && (!method || (e.refund?.method ?? e.payment.method) === method) && (!kind || kindOf(e) === kind) &&
      matches(text, [shop?.name, shop?.contact_name, e.code?.device_id, e.code?.code, e.payment.receipt_ref, e.payment.note], shop?.phone)
  })
  const tile = (r: Range, label: string) => (
    <button className="stat" aria-pressed={range === r} onClick={() => setRange(r)}><span>{label}</span><b><Money>{fmtMoney(total(all.filter((e) => within[r](e.day))))}</Money></b></button>
  )
  const kindName = { paid: t('محسوبة', 'Counted'), refund: t('مبلغ مسترجع', 'Refund'), void: t('ملغاة', 'Voided') }
  const noteOf = (e: Entry) => (e.refund ? e.refund.reason : [e.payment.note, e.payment.void_reason].filter(Boolean).join(t('، ', ', ')))
  const file = `folio-sales-${range === 'all' ? 'all' : range === 'custom' ? `${from}_${to}` : today.slice(0, range === 'today' ? 10 : range === 'month' ? 7 : 4)}`
  const head = [t('التاريخ والوقت', 'Date and time'), t('المطبعة', 'Print shop'), t('الزبون', 'Customer'), t('الجهاز', 'Device ID'), t('الباقة', 'Plan'), t('المبلغ', 'Amount'), t('العملة', 'Currency'), t('المحسوب بالدولار', 'Counted in USD'), t('طريقة الدفع', 'Method'), t('الإيصال', 'Receipt'), t('الحالة', 'Status'), t('ملاحظات', 'Notes')]
  const cells = (e: Entry) => {
    const shop = shops.get(e.payment.shop_id ?? '')
    return [shop?.name, shop?.contact_name, e.code?.device_id, planName(e.payment.plan), e.refund ? -Number(e.refund.amount) : Number(e.payment.amount), e.payment.currency, e.cents / 100, methodName(e.refund?.method ?? e.payment.method), e.payment.receipt_ref, kindName[kindOf(e)], noteOf(e)]
  }
  const exported = () => toast(t(`نُزّل الملف وفيه ${rows.length} سجلاً.`, `Downloaded ${rows.length} records.`))
  const csv = () => { download(`${file}.csv`, [toCsv([head, ...rows.map((e) => [`${e.day} ${new Date(Date.parse(e.at) + 3 * 3600_000).toISOString().slice(11, 16)}`, ...cells(e)])])], 'text/csv;charset=utf-8'); exported() }
  const excel = () => { download(`${file}.xlsx`, toXlsx(t('المبيعات', 'Sales'), [head, ...rows.map((e) => [new Date(e.at), ...cells(e)])], isRtl(), [18, 26, 20, 15, 12, 12, 9, 16, 18, 16, 13, 34]) as BlobPart[], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); exported() }
  const other = all.some((e) => e.payment.currency !== 'USD')
  const planColors: [Plan, string][] = [['permanent', PLAN_COLOR.permanent], ['half_year', PLAN_COLOR.half_year], ['month', PLAN_COLOR.month]]
  return (
    <>
      <Title sub={t('كل المبالغ بالدولار، والأيام حسب توقيت بغداد.', 'All amounts in USD; days follow Baghdad time.')} actions={<>
        <button onClick={csv} disabled={!rows.length}><Icon name="file" size={18} />CSV</button><button onClick={excel} disabled={!rows.length}><Icon name="file" size={18} />Excel</button>
      </>}>{t('المبيعات والمدفوعات', 'Sales and payments')}</Title>
      <section className="stats money-tiles">{tile('all', t('إجمالي الإيرادات', 'Total revenue'))}{tile('today', t('إيراد اليوم', 'Today’s revenue'))}{tile('month', t('إيراد هذا الشهر', 'This month'))}{tile('year', t('إيراد هذه السنة', 'This year'))}</section>
      {other && <Notice>{t('توجد دفعات قديمة بالدينار. تظهر في القائمة ولا تدخل في المجاميع بالدولار.', 'Some older payments are in IQD. They are listed but not included in the USD totals.')}</Notice>}
      <div className="filters">
        <Seg label={t('المدة', 'Period')} value={range} onChange={setRange} options={[['all', t('الكل', 'All')], ['today', t('اليوم', 'Today')], ['month', t('هذا الشهر', 'This month')], ['year', t('هذه السنة', 'This year')], ['custom', t('من – إلى', 'From – to')]]} />
        {range === 'custom' && <span className="dates"><input type="date" aria-label={t('من تاريخ', 'From date')} value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} /><input type="date" aria-label={t('إلى تاريخ', 'To date')} value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></span>}
      </div>
      <section className="card">
        <div className="head"><h2>{t('الإيراد حسب نوع الاشتراك', 'Revenue by subscription type')}</h2><b><Money>{fmtMoney(total(inRange))}</Money></b></div>
        <PlanBars rows={planColors.map(([p, color]) => ({ key: p, label: planName(p), value: plans[p], color, note: count(inRange.filter((e) => e.payment.plan === p && kindOf(e) === 'paid').length, ['دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة'], ['payment', 'payments']) }))} />
      </section>
      <div className="filters">
        <Search value={text} onChange={setText} placeholder={t('ابحث بالزبون أو الجهاز أو الكود أو الإيصال', 'Search customer, device, code or receipt')} />
        <select aria-label={t('الباقة', 'Plan')} value={plan} onChange={(e) => setPlan(e.target.value as Plan)}><option value="">{t('كل الباقات', 'All plans')}</option>{PLANS.map((p) => <option key={p} value={p}>{planName(p)}</option>)}</select>
        <select aria-label={t('طريقة الدفع', 'Payment method')} value={method} onChange={(e) => setMethod(e.target.value)}><option value="">{t('كل طرق الدفع', 'All methods')}</option>{METHODS.map(([m]) => <option key={m} value={m}>{methodName(m)}</option>)}</select>
        <select aria-label={t('النوع', 'Type')} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option value="">{t('كل السجلات', 'All records')}</option><option value="paid">{t('دفعات محسوبة', 'Counted payments')}</option><option value="refund">{t('مبالغ مسترجعة', 'Refunds')}</option><option value="void">{t('دفعات ملغاة', 'Voided payments')}</option></select>
      </div>
      {!rows.length ? <Empty>{t('لا توجد سجلات في هذه المدة.', 'No records in this period.')}</Empty> : (
        <div className="table-wrap"><table>
          <thead><tr><th>{t('الزبون', 'Customer')}</th><th>{t('التاريخ والوقت', 'Date and time')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('طريقة الدفع', 'Method')}</th><th>{t('ملاحظات', 'Notes')}</th><th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
          <tbody>{rows.slice(0, limit).map((e) => {
            const p = e.payment, shop = shops.get(p.shop_id ?? ''), back = refundedOf(d, p.id), k = kindOf(e)
            return (
              <tr key={e.id} className={k}>
                <td className="main"><A to={`/customers/${p.shop_id}`}><bdi>{shop?.name ?? '—'}</bdi></A>{shop?.contact_name && <small><bdi>{shop.contact_name}</bdi></small>}{e.code && <small><A to={`/devices/${e.code.device_id}`}><Ltr>{e.code.device_id}</Ltr></A></small>}</td>
                <td data-label={t('التاريخ والوقت', 'Date and time')}><span>{fmtDate(e.at)}<small>{fmtTime(e.at)}</small></span></td>
                <td data-label={t('الباقة', 'Plan')}>{planName(p.plan)}</td>
                <td data-label={t('المبلغ', 'Amount')}><b className={k === 'void' ? 'struck' : ''}><Money>{fmtMoney(e.refund ? -e.refund.amount : p.amount, p.currency)}</Money></b></td>
                <td data-label={t('طريقة الدفع', 'Method')}><span>{methodName(e.refund?.method ?? p.method)}{p.receipt_ref && !e.refund && <small><bdi>{p.receipt_ref}</bdi></small>}</span></td>
                <td data-label={t('ملاحظات', 'Notes')}>{noteOf(e) ? <small><bdi>{noteOf(e)}</bdi></small> : '—'}</td>
                <td data-label={t('الحالة', 'Status')}><span className="badges">
                  <Badge tone={k === 'paid' ? (back > 0 ? 'warn' : 'good') : k === 'void' ? 'mute' : 'warn'}>{k === 'paid' && back > 0 ? (back >= p.amount ? t('استُرجعت كاملة', 'Fully refunded') : t('استُرجع جزء منها', 'Partly refunded')) : kindName[k]}</Badge>
                  {e.code?.status === 'pending' && !e.refund && <Badge tone="warn">{t('لم يُفعّل', 'Not activated')}</Badge>}
                </span></td>
                <td className="tools">{k === 'paid' && back < p.amount && <><button onClick={() => setOpen({ kind: 'refund', payment: p })}>{t('إرجاع', 'Refund')}</button>{back === 0 && <button className="danger-text" onClick={() => setOpen({ kind: 'void', payment: p })}>{t('إلغاء', 'Void')}</button>}</>}</td>
              </tr>
            )
          })}</tbody>
        </table></div>
      )}
      <More left={rows.length - limit} onClick={() => setLimit(limit + 60)} />
      {open?.kind === 'refund' && <RefundDialog payment={open.payment} d={d} onClose={() => setOpen(null)} onDone={reload} />}
      {open?.kind === 'void' && (
        <ReasonDialog title={t('إلغاء الدفعة', 'Void payment')} action={t('إلغاء الدفعة', 'Void payment')} danger onClose={() => setOpen(null)} onConfirm={async (reason) => {
          await rpc('admin_void_payment', { p_payment: open.payment.id, p_reason: reason }).finally(reload)
          toast(t('أُلغيت الدفعة.', 'Payment voided.'))
        }}>
          <What payment={open.payment} d={d} />
          <p>{t('الإلغاء لدفعة سُجّلت بالخطأ ولم تستلمها. تخرج من كل المجاميع ولا يمكن إرجاعها. إذا أعدت المال للزبون فاستخدم «إرجاع».', 'Void a payment that was recorded by mistake and never received. It leaves every total and can’t be restored. If you gave money back, use Refund.')}</p>
          <CodeNote payment={open.payment} d={d} />
        </ReasonDialog>
      )}
    </>
  )
}

const codeOf = (d: Main, p: Payment) => d.codes.find((c) => c.payment_id === p.id)
const What = ({ payment: p, d }: { payment: Payment; d: Main }) => (
  <dl className="facts summary">
    <div><dt>{t('الزبون', 'Customer')}</dt><dd><bdi>{d.shops.find((s) => s.id === p.shop_id)?.name}</bdi></dd></div>
    <div><dt>{t('المبلغ', 'Amount')}</dt><dd><Money>{fmtMoney(p.amount, p.currency)}</Money></dd></div>
    <div><dt>{t('الباقة', 'Plan')}</dt><dd>{planName(p.plan)}</dd></div>
    <div><dt>{t('التاريخ', 'Date')}</dt><dd>{fmtDate(p.paid_at)}</dd></div>
  </dl>
)
const CodeNote = ({ payment, d }: { payment: Payment; d: Main }) => {
  const c = codeOf(d, payment)
  return c?.status === 'pending' ? <Notice tone="warn">{t('يُلغى معها الكود الذي لم يستخدمه الزبون بعد.', 'Its code, not used yet, is canceled too.')}</Notice>
    : c?.status === 'used' ? <Notice tone="warn">{t('الزبون فعّل الكود، وترخيصه يبقى يعمل. لإيقافه أوقف الترخيص من', 'The customer activated the code, so the license keeps working. To stop it, suspend the license on')} <A to={`/devices/${c.device_id}`}>{t('صفحة الجهاز', 'the device page')}</A>.</Notice> : null
}

function RefundDialog({ payment, d, onClose, onDone }: { payment: Payment; d: Main; onClose: () => void; onDone: () => void }) {
  const left = Math.round((Number(payment.amount) - refundedOf(d, payment.id)) * 100) / 100
  const [text, setText] = useState(String(left))
  const [method, setMethod] = useState(payment.method ?? METHODS[0]![0])
  const [reason, setReason] = useState('')
  const [stop, setStop] = useState(false)
  // A second try after a failed suspension must not pay the refund twice.
  const [refunded, setRefunded] = useState(false)
  const [id] = useState(() => crypto.randomUUID())
  const recorded = refunded || d.refunds.some((r) => r.id === id) // the answer may be lost although it worked
  const toast = useToast()
  const amount = parseAmount(text)
  const ok = amount != null && amount > 0 && (recorded || amount <= left)
  const license = d.licenses.find((l) => l.id === payment.license_id && l.status === 'active')
  return (
    <Dialog title={t('إرجاع مبلغ للزبون', 'Refund payment')} action={ok ? t(`تسجيل إرجاع ${fmtMoney(amount)}`, `Record refund of ${fmtMoney(amount)}`) : t('تسجيل الإرجاع', 'Record refund')} danger disabled={!ok || !reason.trim()} onClose={onClose} onConfirm={async () => {
      try {
        if (!recorded) await rpc('admin_refund_payment', { p_payment: payment.id, p_amount: amount, p_method: method, p_reason: reason.trim(), p_id: id })
        setRefunded(true)
        if (stop && license) await rpc('admin_suspend', { p_license: license.id, p_reason: reason.trim() })
      } finally { onDone() }
      toast(t('سُجّل الإرجاع.', 'Refund recorded.'))
    }}>
      <What payment={payment} d={d} />
      <p>{t('أعد المال للزبون بنفسك، ثم سجّله هنا. يُطرح من إيراد اليوم، وتبقى الدفعة الأصلية في السجل.', 'Give the money back yourself, then record it here. It is taken off today’s revenue, and the original payment stays on record.')}</p>
      <div className="two">
        <Field label={t('المبلغ المسترجع (دولار)', 'Refund amount (USD)')} hint={text && !ok ? <span className="bad-text">{t(`اكتب مبلغاً لا يزيد على ${fmtMoney(left)}`, `Enter at most ${fmtMoney(left)}`)}</span> : undefined}><input dir="ltr" inputMode="decimal" required value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!ok} /></Field>
        <Field label={t('طريقة الإرجاع', 'Refund method')}><select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([m]) => <option key={m} value={m}>{methodName(m)}</option>)}</select></Field>
      </div>
      <Reason value={reason} onChange={setReason} />
      {license ? <label className="check"><input type="checkbox" checked={stop} onChange={(e) => setStop(e.target.checked)} /> {t('أوقف ترخيص الزبون أيضاً', 'Also suspend the customer’s license')}</label> : ok && amount >= left && <CodeNote payment={payment} d={d} />}
    </Dialog>
  )
}
