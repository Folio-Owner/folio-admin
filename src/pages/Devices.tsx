import { useState } from 'react'
import { MAIN, useTables, type Main } from '../api'
import { AssignDialog, Manage, PlayCustomer } from '../actions'
import { cleanDevice, fmtDate, fmtDateTime, matches, planName, timeAgo, timeLeft } from '../format'
import { happenings, Timeline } from '../history'
import { count, t } from '../i18n'
import { go } from '../router'
import { contact, deviceStates, FREE_MOVES, freeMovesUsed, type DeviceState } from '../state'
import { A, Badge, Empty, Icon, Loaded, Ltr, More, Notice, Search, Title, useSort } from '../ui'
import { CodeShare } from '../whatsapp'
import { Ends, Status } from './Customers'

const Contact = ({ x }: { x: DeviceState }) => {
  const c = contact(x)
  return <span title={fmtDateTime(x.device.last_seen)}>{c.text || timeAgo(x.device.last_seen!)}{c.quiet && <small className="quiet">{t('لم يتصل منذ أكثر من 7 أيام', 'No connection for over 7 days')}</small>}{!c.text && !c.quiet && x.license?.plan === 'permanent' && <small>{t('الدائم لا يحتاج إنترنت', 'Lifetime needs no internet')}</small>}</span>
}
const trialText = (x: DeviceState) => (!x.trial ? t('لم تبدأ', 'Not started') : new Date(x.trial.expires_at).getTime() > Date.now() ? t(`جارية، باقي ${timeLeft(x.trial.expires_at)}`, `Running, ${timeLeft(x.trial.expires_at)} left`) : t(`انتهت ${fmtDate(x.trial.expires_at)}`, `Ended ${fmtDate(x.trial.expires_at)}`))

const TESTS: Record<string, (x: DeviceState) => boolean> = {
  all: () => true, active: (x) => x.kind === 'active', trial: (x) => x.kind === 'trial', ended: (x) => x.kind === 'expired' || x.kind === 'trial_over', suspended: (x) => x.kind === 'suspended',
  quiet: (x) => contact(x).quiet, never: (x) => !x.device.last_seen, nobody: (x) => !x.shop,
}

export function Devices() {
  const q = useTables(...MAIN)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <Title sub={q.data && count(q.data.devices.length, ['جهاز واحد', 'جهازان', 'أجهزة', 'جهازاً'], ['device', 'devices'])} actions={<button onClick={() => setAdding(true)}><Icon name="plus" />{t('إضافة جهاز', 'Add device')}</button>}>{t('الأجهزة', 'Devices')}</Title>
      <Loaded q={q}>{(d) => <><List d={d} reload={() => void q.reload()} />{adding && <AssignDialog shops={d.shops} devices={d.devices} onClose={() => setAdding(false)} onDone={(id) => go(`/devices/${id}`)} />}</>}</Loaded>
    </>
  )
}

function List({ d, reload }: { d: Main; reload: () => void }) {
  const [text, setText] = useState('')
  const [show, setShow] = useState('all')
  const [limit, setLimit] = useState(50)
  const states = deviceStates(d)
  const names: [string, string][] = [
    ['all', t('كل الأجهزة', 'All devices')], ['active', t('ترخيص فعّال', 'Active license')], ['trial', t('في التجربة', 'On trial')], ['ended', t('ترخيص منتهٍ', 'License ended')], ['suspended', t('موقوف', 'Suspended')],
    ['quiet', t('لم يتصل مؤخراً', 'Not connected recently')], ['never', t('لم يتصل أبداً', 'Never connected')], ['nobody', t('بلا زبون', 'Without a customer')],
  ]
  const found = states.filter((x) => TESTS[show]!(x) && matches(text, [x.device.id, x.device.id.replace(/-/g, ''), x.device.label, x.device.app_version, x.shop?.name], x.shop?.phone))
  const { sorted, Th, Select } = useSort(found, { shop: (x) => x.shop?.name, first: (x) => x.device.first_seen, version: (x) => x.device.app_version, seen: (x) => x.device.last_seen, expires: (x) => x.expires }, 'seen', true)
  return (
    <>
      <div className="filters">
        <Search value={text} onChange={setText} placeholder={t('ابحث بالجهاز أو الزبون أو الإصدار', 'Search device, customer or version')} />
        <select aria-label={t('تصفية', 'Filter')} value={show} onChange={(e) => setShow(e.target.value)}>{names.map(([k, l]) => <option key={k} value={k}>{l} ({states.filter(TESTS[k]!).length})</option>)}</select>
        {Select([['seen', t('آخر اتصال', 'Last connection')], ['first', t('تاريخ التسجيل', 'Registered')], ['expires', t('تاريخ الانتهاء', 'End date')], ['shop', t('الزبون', 'Customer')]])}
      </div>
      <p className="legend"><Icon name="clock" size={16} /> {t('«آخر اتصال» هو آخر مرة وصل فيها البرنامج إلى السيرفر، ولا يعني أن الجهاز متصل الآن. جهاز لم يتصل مؤخراً قد يكون ترخيصه سليماً.', '“Last connection” is the last time the program reached the server. It does not mean the device is online now. A device that has been quiet may still have a good license.')}</p>
      {!sorted.length ? <Empty>{t('لا يوجد جهاز مطابق.', 'No matching device.')}</Empty> : (
        <div className="table-wrap"><table>
          <thead><tr><th>{t('الجهاز', 'Device')}</th>{Th('shop', t('الزبون', 'Customer'))}{Th('first', t('التسجيل', 'Registered'))}{Th('version', t('الإصدار', 'Version'))}{Th('seen', t('آخر اتصال', 'Last connection'))}<th>{t('الترخيص', 'License')}</th><th>{t('التجربة', 'Trial')}</th>{Th('expires', t('الانتهاء', 'Ends'))}<th></th></tr></thead>
          <tbody>{sorted.slice(0, limit).map((x) => (
            <tr key={x.device.id}>
              <td className="main"><A to={`/devices/${x.device.id}`}><Ltr>{x.device.id}</Ltr></A>{x.device.label && <small><bdi>{x.device.label}</bdi></small>}</td>
              <td data-label={t('الزبون', 'Customer')}>{x.shop ? <A to={`/customers/${x.shop.id}`}><bdi>{x.shop.name}</bdi></A> : <Badge tone="mute">{t('بلا زبون', 'No customer')}</Badge>}</td>
              <td data-label={t('التسجيل', 'Registered')}>{fmtDate(x.device.first_seen)}</td>
              <td data-label={t('الإصدار', 'Version')}>{x.device.app_version ? <Ltr>{x.device.app_version}</Ltr> : '—'}</td>
              <td data-label={t('آخر اتصال', 'Last connection')}><Contact x={x} /></td>
              <td data-label={t('الترخيص', 'License')}><Status x={x} /></td>
              <td data-label={t('التجربة', 'Trial')} title={trialText(x)}>{!x.trial ? '—' : new Date(x.trial.expires_at).getTime() > Date.now() ? t('جارية', 'Running') : t('انتهت', 'Ended')}</td>
              <td data-label={t('الانتهاء', 'Ends')}><Ends x={x} /></td>
              <td className="tools"><Manage x={x} d={d} reload={reload} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <More left={sorted.length - limit} onClick={() => setLimit(limit + 50)} />
    </>
  )
}

export function DevicePage({ id: raw }: { id: string }) {
  const id = cleanDevice(raw)
  const q = useTables(...MAIN, 'trial_extensions', 'audit_log')
  const reload = () => void q.reload()
  return (
    <Loaded q={q}>
      {(d) => {
        const x = deviceStates(d).find((s) => s.device.id === id)
        if (!x) return <Empty>{t('هذا الجهاز غير موجود.', 'This device does not exist.')} <A to="/devices">{t('كل الأجهزة', 'All devices')}</A></Empty>
        const { device, shop, license } = x
        return (
          <>
            <p className="crumb"><A to="/devices">{t('الأجهزة', 'Devices')}</A></p>
            <Title sub={device.label && <bdi>{device.label}</bdi>}><Ltr>{id}</Ltr></Title>
            <section className="card">
              <div className="big-state"><Status x={x} /><span>{x.detail}</span>{x.soon && <span className="soon">{t(`باقي ${timeLeft(x.expires!)}`, `${timeLeft(x.expires!)} left`)}</span>}</div>
              <dl className="facts">
                <div><dt>{t('الزبون', 'Customer')}</dt><dd>{shop ? <A to={`/customers/${shop.id}`}><bdi>{shop.name}</bdi></A> : t('غير مربوط', 'Not linked')}</dd></div>
                <div><dt>{t('الباقة', 'Plan')}</dt><dd>{x.plan ? planName(x.plan) : '—'}</dd></div>
                <div><dt>{t('تاريخ التسجيل', 'Registered')}</dt><dd>{fmtDate(device.first_seen)}</dd></div>
                <div><dt>{t('إصدار البرنامج', 'Program version')}</dt><dd>{device.app_version ? <Ltr>{device.app_version}</Ltr> : '—'}</dd></div>
                <div><dt>{t('آخر اتصال', 'Last connection')}</dt><dd>{device.last_seen ? fmtDateTime(device.last_seen) : t('لم يتصل بعد', 'Never connected')}</dd></div>
                <div><dt>{t('آخر تحقق ناجح', 'Last successful verification')}</dt><dd>{device.last_verified ? fmtDateTime(device.last_verified) : '—'}</dd></div>
                <div><dt>{t('التجربة', 'Trial')}</dt><dd>{trialText(x)}</dd></div>
                {license && <div><dt>{t('بدأ الترخيص', 'License started')}</dt><dd>{fmtDate(license.starts_at)}</dd></div>}
                {license && <div><dt>{t('نقلات مجانية مستخدمة', 'Free transfers used')}</dt><dd>{t(`${freeMovesUsed(d.moves, license.id)} من ${FREE_MOVES} خلال سنة`, `${freeMovesUsed(d.moves, license.id)} of ${FREE_MOVES} this year`)}</dd></div>}
              </dl>
              {contact(x).quiet && <Notice>{t('لم يتصل هذا الجهاز بالسيرفر منذ أكثر من 7 أيام. هذا عن الاتصال فقط، وحالة الترخيص مكتوبة أعلاه.', 'This device has not reached the server for over 7 days. That is only about the connection; the license status is shown above.')}</Notice>}
              <Manage x={x} d={d} reload={reload} inline />
            </section>
            {x.pending.map((c) => (
              <section className="card" key={c.code}>
                <h2>{t('كود بانتظار التفعيل', 'Code waiting for activation')}</h2>
                <p>{planName(c.plan)}{t('، صدر', ', issued')} {fmtDateTime(c.created_at)}.</p>
                <CodeShare code={c.code} device={id} plan={c.plan} phone={shop?.phone} />
                <PlayCustomer code={c} reload={reload} />
              </section>
            ))}
            <section className="card"><h2>{t('سجل الجهاز', 'Device history')}</h2><Timeline rows={happenings(d, new Set([id]))} /></section>
          </>
        )
      }}
    </Loaded>
  )
}
