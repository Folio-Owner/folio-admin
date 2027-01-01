import { useState, type ReactNode } from 'react'
import { MAIN, useTables, type Main } from '../api'
import { BarChart, Donut, PLAN_COLOR, type Bar } from '../charts'
import { ledger, total, type Entry } from '../finance'
import { addDays, baghdadDay, fmtDate, fmtDateTime, fmtDayShort, fmtMoney, fmtMonth, planName, timeAgo, timeLeft } from '../format'
import { count, t } from '../i18n'
import { go } from '../router'
import { deviceStates, type Tone } from '../state'
import { A, Badge, Empty, Icon, Loaded, Ltr, Money, Seg, Title, type IconName } from '../ui'

type Period = 'day' | 'month' | 'year'

export function revenueBars(rows: Entry[], period: Period, today = baghdadDay()): Bar[] {
  const size = period === 'day' ? 10 : period === 'month' ? 7 : 4
  const sums = new Map<string, number>()
  for (const e of rows) sums.set(e.day.slice(0, size), (sums.get(e.day.slice(0, size)) ?? 0) + e.cents)
  let keys: string[]
  if (period === 'day') keys = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29))
  else if (period === 'month') keys = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 12 + i, 1)).toISOString().slice(0, 7))
  else {
    const last = Number(today.slice(0, 4)), first = Math.min(last, ...[...sums.keys()].map(Number))
    keys = Array.from({ length: last - first + 1 }, (_, i) => String(first + i))
  }
  return keys.map((key) => ({
    key, value: (sums.get(key) ?? 0) / 100,
    label: period === 'day' ? fmtDayShort(key) : period === 'month' ? fmtMonth(key, true).replace(/\s*\d{4}/, '') : key,
    full: period === 'day' ? fmtDate(key) : period === 'month' ? fmtMonth(key) : key,
  }))
}

const Stat = ({ to, icon, tone, label, children, hint }: { to: string; icon: IconName; tone: Tone; label: string; children: ReactNode; hint?: ReactNode }) => (
  <A to={to} className="stat"><i className={`dot ${tone}`}><Icon name={icon} /></i><span>{label}</span><b>{children}</b>{hint && <small>{hint}</small>}</A>
)

export function Overview() {
  const q = useTables(...MAIN)
  const [period, setPeriod] = useState<Period>('month')
  return (
    <>
      <Title sub={fmtDate(new Date().toISOString())} actions={<A to="/activate" className="btn primary"><Icon name="plus" />{t('تفعيل جديد', 'New Activation')}</A>}>{t('نظرة عامة', 'Overview')}</Title>
      <Loaded q={q}>{(d) => <Board d={d} period={period} setPeriod={setPeriod} />}</Loaded>
    </>
  )
}

function Board({ d, period, setPeriod }: { d: Main; period: Period; setPeriod: (p: Period) => void }) {
  const rows = ledger(d), today = baghdadDay(), month = today.slice(0, 7)
  const states = deviceStates(d)
  const n = (test: (x: (typeof states)[number]) => boolean) => states.filter(test).length
  const active = (p: string) => n((x) => x.kind === 'active' && x.plan === p)
  const monthSales = rows.filter((e) => e.day.startsWith(month) && !e.refund && !e.payment.voided_at).length
  const upcoming = states.filter((x) => x.kind === 'active' && x.expires).sort((a, b) => a.expires!.localeCompare(b.expires!))
  const trials = states.filter((x) => x.kind === 'trial').sort((a, b) => a.expires!.localeCompare(b.expires!))
  const activations = d.codes.filter((c) => c.used_at).sort((a, b) => b.used_at!.localeCompare(a.used_at!)).slice(0, 5)
  const shops = new Map(d.shops.map((s) => [s.id, s.name]))
  const unused = d.codes.filter((c) => c.status === 'pending').length
  const periods: [Period, string][] = [['day', t('يومي', 'Daily')], ['month', t('شهري', 'Monthly')], ['year', t('سنوي', 'Yearly')]]
  const title = { day: t('الإيراد في آخر 30 يوماً', 'Revenue, last 30 days'), month: t('الإيراد في آخر 12 شهراً', 'Revenue, last 12 months'), year: t('الإيراد حسب السنة', 'Revenue by year') }[period]
  return (
    <>
      <section className="stats big">
        <Stat to="/sales?range=all" icon="money" tone="info" label={t('إجمالي الإيرادات', 'Total revenue')} hint={t('بعد طرح المبالغ المسترجعة', 'After refunds')}><Money>{fmtMoney(total(rows))}</Money></Stat>
        <Stat to="/sales?range=month" icon="money" tone="good" label={t(`إيراد ${fmtMonth(month)}`, `Revenue in ${fmtMonth(month)}`)} hint={count(monthSales, ['دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة'], ['payment', 'payments'])}><Money>{fmtMoney(total(rows.filter((e) => e.day.startsWith(month))))}</Money></Stat>
        <Stat to="/devices" icon="device" tone="mute" label={t('الأجهزة المسجلة', 'Registered devices')} hint={t(`لدى ${count(d.shops.length, ['زبون واحد', 'زبونين', 'زبائن', 'زبوناً'], ['', ''])}`, `${d.shops.length} customers`)}>{d.devices.length}</Stat>
      </section>
      <section className="stats">
        <Stat to="/licenses?show=paid" icon="check" tone="good" label={t('اشتراكات مدفوعة فعّالة', 'Active paid subscriptions')}>{active('month') + active('half_year')}</Stat>
        <Stat to="/licenses?show=permanent" icon="key" tone="info" label={t('تراخيص دائمة', 'Lifetime licenses')}>{active('permanent')}</Stat>
        <Stat to="/licenses?show=trial" icon="flask" tone="info" label={t('تجارب جارية', 'Active free trials')}>{trials.length}</Stat>
        <Stat to="/licenses?show=soon" icon="clock" tone="warn" label={t('تنتهي خلال 7 أيام', 'Expiring within 7 days')}>{n((x) => x.kind === 'active' && x.soon)}</Stat>
        <Stat to="/licenses?show=expired" icon="ban" tone="bad" label={t('اشتراكات منتهية', 'Expired subscriptions')}>{n((x) => x.kind === 'expired')}</Stat>
        <Stat to="/licenses?show=suspended" icon="pause" tone="bad" label={t('تراخيص موقوفة', 'Suspended licenses')}>{n((x) => x.kind === 'suspended')}</Stat>
      </section>
      {unused > 0 && <A to="/licenses?tab=pending" className="strip"><Icon name="key" /><span>{t(`${count(unused, ['كود واحد مدفوع', 'كودان مدفوعان', 'أكواد مدفوعة', 'كوداً مدفوعاً'], ['', ''])} بانتظار أن يفعّله الزبون`, `${count(unused, ['', '', '', ''], ['paid code is', 'paid codes are'])} waiting for the customer to activate`)}</span><Icon name="next" size={18} /></A>}
      <div className="split">
        <section className="card">
          <div className="head"><h2>{title}</h2><Seg label={t('المدة', 'Period')} value={period} options={periods} onChange={setPeriod} /></div>
          <BarChart key={period} bars={revenueBars(rows, period)} title={title} />
        </section>
        <section className="card">
          <h2>{t('توزيع التراخيص العاملة', 'Working licenses by plan')}</h2>
          <Donut caption={t('جهاز يعمل', 'working')} parts={[
            { key: 'permanent', label: planName('permanent'), value: active('permanent'), color: PLAN_COLOR.permanent, onClick: () => go('/licenses?show=permanent') },
            { key: 'half_year', label: planName('half_year'), value: active('half_year'), color: PLAN_COLOR.half_year, onClick: () => go('/licenses?show=half_year') },
            { key: 'trial', label: planName('trial'), value: trials.length, color: PLAN_COLOR.trial, onClick: () => go('/licenses?show=trial') },
            { key: 'month', label: planName('month'), value: active('month'), color: PLAN_COLOR.month, onClick: () => go('/licenses?show=month') },
          ]} />
        </section>
      </div>
      <div className="thirds">
        <section className="card">
          <div className="head"><h2>{t('تنتهي قريباً', 'Ending next')}</h2><A to="/licenses?show=soon">{t('الكل', 'All')}</A></div>
          {!upcoming.length && !trials.length && <Empty>{t('لا يوجد شيء ينتهي قريباً.', 'Nothing ends soon.')}</Empty>}
          <ul className="rows">
            {[...trials.filter((x) => x.soon), ...upcoming].slice(0, 5).map((x) => (
              <li key={x.device.id}><A to={`/devices/${x.device.id}`}>
                <span><b><bdi>{x.shop?.name ?? t('جهاز بلا زبون', 'Device without a customer')}</bdi></b><small>{planName(x.plan!)}</small></span>
                <span className="end"><Badge tone={x.soon ? 'warn' : 'mute'}>{timeLeft(x.expires!)}</Badge><small>{fmtDate(x.expires)}</small></span>
              </A></li>
            ))}
          </ul>
        </section>
        <section className="card">
          <div className="head"><h2>{t('آخر الدفعات', 'Recent payments')}</h2><A to="/sales">{t('الكل', 'All')}</A></div>
          <ul className="rows">
            {rows.slice(0, 5).map((e) => (
              <li key={e.id}><A to={`/customers/${e.payment.shop_id}`}>
                <span><b><bdi>{shops.get(e.payment.shop_id ?? '') ?? '—'}</bdi></b><small>{e.refund ? t('مبلغ مسترجع', 'Refund') : planName(e.payment.plan)}</small></span>
                <span className="end"><b className={e.payment.voided_at ? 'struck' : ''}><Money>{fmtMoney(e.refund ? -e.refund.amount : e.payment.amount, e.payment.currency)}</Money></b><small>{fmtDate(e.at)}</small></span>
              </A></li>
            ))}
          </ul>
        </section>
        <section className="card">
          <div className="head"><h2>{t('آخر التفعيلات', 'Recent activations')}</h2><A to="/licenses?tab=history">{t('الكل', 'All')}</A></div>
          <ul className="rows">
            {activations.map((c) => (
              <li key={c.code}><A to={`/devices/${c.device_id}`}>
                <span><b><bdi>{shops.get(c.shop_id ?? '') ?? '—'}</bdi></b><Ltr>{c.device_id}</Ltr></span>
                <span className="end"><b>{planName(c.plan)}</b><small title={fmtDateTime(c.used_at)}>{timeAgo(c.used_at!)}</small></span>
              </A></li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
