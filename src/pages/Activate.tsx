import { useLayoutEffect, useState } from 'react'
import { AppError, codesFor, MAIN, rpc, saveShop, useTables, type Main } from '../api'
import { DeviceInput, PlayCustomer, ShopPicker } from '../actions'
import { baghdadDay, cleanDevice, dayToInstant, DEVICE_RE, fmtDate, fmtMoney, METHODS, methodName, parseAmount, planName, PLAN_PRICE, PLANS, waNumber } from '../format'
import { t } from '../i18n'
import { deviceStates, type DeviceState } from '../state'
import type { Plan, Shop } from '../types'
import { A, Field, Icon, Loaded, Ltr, Money, Notice, Seg, Title, useAction } from '../ui'
import { CodeShare } from '../whatsapp'

interface Order { device: string; shop: Pick<Shop, 'id' | 'name' | 'phone'>; plan: Plan; amount: number; method: string; receipt: string; note: string; day: string }
type Phase = { name: 'form' } | { name: 'done'; code: string; order: Order } | { name: 'unknown'; before: string[]; order: Order }

export function Activate({ device, shop }: { device: string; shop: string }) {
  const q = useTables(...MAIN)
  return (
    <>
      <Title sub={t('سجّل الدفعة، ثم أصدر كوداً يعمل مرة واحدة على جهاز الزبون.', 'Record the payment, then issue a code that works once on the customer’s device.')}>{t('تفعيل جديد', 'New Activation')}</Title>
      <Loaded q={q}>{(d) => <Form d={d} reload={() => void q.reload()} startDevice={cleanDevice(device)} startShop={shop} />}</Loaded>
    </>
  )
}

const issuedSince = async (order: Order, before: string[]) => (await codesFor(order.device)).find((c) => c.status !== 'void' && !before.includes(c.code))?.code

function Form({ d, reload, startDevice, startShop }: { d: Main; reload: () => void; startDevice: string; startShop: string }) {
  const states = deviceStates(d)
  const [device, setDevice] = useState(startDevice)
  const [who, setWho] = useState<'old' | 'new'>('old')
  const [pickedShop, setPickedShop] = useState(startShop)
  const [fresh, setFresh] = useState({ name: '', contact_name: '', phone: '', city: '' })
  // Made once, so pressing the button again after a lost answer can't add the same customer twice.
  const [freshId] = useState(() => crypto.randomUUID())
  const [plan, setPlan] = useState<Plan>('month')
  const [amountText, setAmountText] = useState(String(PLAN_PRICE.month))
  const [method, setMethod] = useState(METHODS[0]![0])
  const [receipt, setReceipt] = useState('')
  const [note, setNote] = useState('')
  const [day, setDay] = useState(baghdadDay())
  const [paid, setPaid] = useState(false)
  const [phase, setPhase] = useState<Phase>({ name: 'form' })
  const action = useAction()

  const state: DeviceState | undefined = states.find((x) => x.device.id === device)
  // The device's registered shop always wins: the server refuses any other.
  const ownShop = state?.device.shop_id ? d.shops.find((s) => s.id === state.device.shop_id) : undefined
  const shop: Order['shop'] | undefined = ownShop ?? (who === 'new' ? (fresh.name.trim() ? { id: freshId, name: fresh.name.trim(), phone: fresh.phone.trim() || null } : undefined) : d.shops.find((s) => s.id === pickedShop))
  const amount = parseAmount(amountText), today = baghdadDay()
  const license = state?.license
  const suspended = license?.status === 'suspended', permanent = license?.plan === 'permanent'
  const problem = !DEVICE_RE.test(device) ? t('أدخل معرّف الجهاز.', 'Enter the Device ID.')
    : suspended ? t('الترخيص موقوف.', 'The license is suspended.')
    : permanent ? t('الجهاز لديه ترخيص دائم.', 'The device has a lifetime license.')
    : !shop ? t('اختر الزبون أو أضفه.', 'Choose or add the customer.')
    : amount == null ? t('أدخل المبلغ.', 'Enter the amount.')
    : !day || day > today ? t('تاريخ الدفع غير صحيح.', 'The payment date is not valid.')
    : !paid ? t('أكّد استلام المبلغ.', 'Confirm the payment was received.') : null

  const issue = () => action.run(async () => {
    if (problem || !shop || amount == null) return
    const order: Order = { device, shop, plan, amount, method, receipt: receipt.trim(), note: note.trim(), day }
    if (!ownShop && who === 'new') {
      const text = (s: string) => s.trim() || null
      await saveShop(freshId, !d.shops.some((s) => s.id === freshId), { name: fresh.name.trim(), contact_name: text(fresh.contact_name), phone: text(fresh.phone), city: text(fresh.city) })
    }
    const before = (await codesFor(device)).map((c) => c.code)
    try {
      const code = await rpc<string>('admin_issue_code', {
        p_device: device, p_shop: shop.id, p_plan: plan, p_amount: amount, p_currency: 'USD',
        p_method: method, p_receipt: order.receipt || null, p_note: order.note || null, p_paid_at: dayToInstant(day),
      })
      setPhase({ name: 'done', code, order })
    } catch (e) {
      if (!(e instanceof AppError && e.code === 'unknown_outcome')) throw e
      // The payment may already be recorded. Look for its code before letting anyone try again.
      setPhase({ name: 'unknown', before, order })
    } finally {
      reload()
    }
  })

  // On a phone the button is far down the page; the code must be the first thing seen.
  useLayoutEffect(() => { if (phase.name !== 'form') window.scrollTo(0, 0) }, [phase.name])

  if (phase.name === 'done') {
    const { order, code } = phase
    const row = d.codes.find((c) => c.code === code)
    return (
      <section className="card form done" aria-live="polite">
        <div className="done-head"><i className="dot good"><Icon name="check" /></i><div><h2>{t('الكود جاهز', 'The code is ready')}</h2>
          <p>{t('سُجّلت دفعة', 'Recorded')} <Money>{fmtMoney(order.amount)}</Money> {t('من', 'from')} <b><bdi>{order.shop.name}</bdi></b>{t('، باقة', ', plan:')} {planName(order.plan)}{t('، للجهاز', ', device')} <Ltr>{order.device}</Ltr>.</p></div></div>
        <CodeShare code={code} device={order.device} plan={order.plan} phone={order.shop.phone} />
        {row?.status === 'pending' && <PlayCustomer code={row} reload={reload} />}
        {row?.status === 'used'
          ? <Notice>{t('فعّل الزبون هذا الكود.', 'The customer activated this code.')}</Notice>
          : <p><small>{t('يبقى الكود ضمن «أكواد غير مستخدمة» حتى يُدخله الزبون في البرنامج.', 'The code stays under “Unused codes” until the customer types it into the program.')}</small></p>}
        <div className="actions"><A className="btn" to={`/devices/${order.device}`}>{t('صفحة الجهاز', 'Device page')}</A><A className="btn" to={`/customers/${order.shop.id}`}>{t('صفحة الزبون', 'Customer page')}</A><A className="btn" to={`/activate?n=${code.slice(-4)}`}>{t('تفعيل آخر', 'Another activation')}</A></div>
      </section>
    )
  }

  if (phase.name === 'unknown')
    return (
      <section className="card form">
        <h2>{t('انقطع الاتصال أثناء إصدار الكود', 'The connection dropped while issuing the code')}</h2>
        <Notice tone="warn">{t('ربما سُجّلت الدفعة وصدر الكود. لا تبدأ عملية جديدة قبل التحقق.', 'The payment may be recorded and the code issued. Check before starting again.')}</Notice>
        {action.error && <Notice tone="bad">{action.error}</Notice>}
        <div className="actions">
          <button className="primary" disabled={action.busy} onClick={() => void action.run(async () => {
            const code = await issuedSince(phase.order, phase.before)
            if (code) return setPhase({ name: 'done', code, order: phase.order })
            setPhase({ name: 'form' })
            setPaid(false)
            action.setError(t('لم تُسجّل الدفعة ولم يصدر كود. يمكنك المحاولة من جديد.', 'No payment was recorded and no code was issued. You can try again.'))
          })}>{action.busy ? t('جارٍ التحقق…', 'Checking…') : t('تحقق الآن', 'Check now')}</button>
        </div>
      </section>
    )

  const setF = (k: keyof typeof fresh) => (e: { target: { value: string } }) => setFresh({ ...fresh, [k]: e.target.value })
  const waiting = states.filter((x) => (startShop ? x.shop?.id === startShop : !x.shop && x.kind === 'trial') && !x.license)
  const step = (n: number, title: string) => <h2 className="step"><i>{n}</i>{title}</h2>
  return (
    <form className="activate" onSubmit={(e) => { e.preventDefault(); void issue() }}>
      <div className="stack">
        <section className="card">
          {step(1, t('جهاز الزبون', 'Customer’s device'))}
          <DeviceInput value={device} onChange={(v) => { setDevice(v); setPaid(false) }} devices={d.devices} />
          {!device && waiting.length > 0 && (
            <div className="options row">
              <small>{startShop ? t('أجهزة هذا الزبون:', 'This customer’s devices:') : t('أجهزة بدأت التجربة وليس لها زبون:', 'On trial, without a customer:')}</small>
              {waiting.slice(0, 4).map((x) => <button type="button" key={x.device.id} onClick={() => setDevice(x.device.id)}><Ltr>{x.device.id}</Ltr></button>)}
            </div>
          )}
          {state && <p><small>{t('حالة الجهاز الآن:', 'Device status now:')} <b>{x(state)}</b></small></p>}
          {state && state.pending.length > 0 && <Notice tone="warn">{t('لهذا الجهاز كود مدفوع لم يُستخدم بعد:', 'This device has a paid code that is not used yet:')} <Ltr>{state.pending[0]!.code}</Ltr>. {t('إذا ضاع من الزبون فأرسله مرة أخرى من', 'If the customer lost it, send it again from')} <A to={`/devices/${device}`}>{t('صفحة الجهاز', 'the device page')}</A> {t('بدل إصدار كود جديد.', 'instead of issuing a new one.')}</Notice>}
          {suspended && <Notice tone="bad">{t('ترخيص هذا الجهاز موقوف. أعد تشغيله من', 'This device’s license is suspended. Reactivate it from')} <A to={`/devices/${device}`}>{t('صفحة الجهاز', 'the device page')}</A> {t('أولاً.', 'first.')}</Notice>}
          {permanent && !suspended && <Notice tone="warn">{t('هذا الجهاز لديه ترخيص دائم ولا يحتاج إلى تفعيل جديد.', 'This device has a lifetime license and needs no new activation.')}</Notice>}
          {license?.expires_at && state?.kind === 'active' && <Notice>{t('الاشتراك الحالي مستمر حتى', 'The current subscription runs until')} {fmtDate(license.expires_at)}. {plan === 'permanent' ? t('يصبح الترخيص دائماً عند إدخال الكود.', 'It becomes lifetime when the code is entered.') : t('تُضاف المدة الجديدة إلى نهايته.', 'The new time is added to its end.')}</Notice>}
        </section>

        <section className="card">
          {step(2, t('الزبون والمطبعة', 'Customer and print shop'))}
          {ownShop
            ? <div className="field"><div className="chosen"><b><bdi>{ownShop.name}</bdi></b><bdi>{ownShop.contact_name}</bdi>{ownShop.phone && <Ltr>{ownShop.phone}</Ltr>}</div><small>{t('الجهاز مسجل باسم هذه المطبعة.', 'The device is registered to this shop.')} <A to={`/devices/${device}`}>{t('تغييرها من صفحة الجهاز', 'Change it on the device page')}</A></small></div>
            : <>
                <Seg label={t('الزبون', 'Customer')} value={who} options={[['old', t('زبون موجود', 'Existing customer')], ['new', t('زبون جديد', 'New customer')]]} onChange={setWho} />
                {who === 'old' ? <ShopPicker shops={d.shops} value={pickedShop} onChange={setPickedShop} /> : (
                  <div className="two">
                    <Field label={t('اسم المطبعة', 'Print shop name')}><input value={fresh.name} onChange={setF('name')} required maxLength={200} /></Field>
                    <Field label={t('اسم الزبون', 'Customer name')}><input value={fresh.contact_name} onChange={setF('contact_name')} maxLength={200} /></Field>
                    <Field label={t('رقم الواتساب', 'WhatsApp number')} hint={fresh.phone.trim() && !waNumber(fresh.phone) ? <span className="bad-text">{t('مثال صحيح: 07701234567', 'Example: 07701234567')}</span> : undefined}><input type="tel" dir="ltr" value={fresh.phone} onChange={setF('phone')} maxLength={40} placeholder="07701234567" /></Field>
                    <Field label={t('المدينة', 'City')}><input value={fresh.city} onChange={setF('city')} maxLength={100} /></Field>
                  </div>
                )}
              </>}
        </section>

        <section className="card">
          {step(3, t('الباقة', 'Plan'))}
          <fieldset className="plans" aria-label={t('الباقة', 'Plan')}>
            {PLANS.map((p) => (
              <label key={p} className={plan === p ? 'on' : ''}>
                <input type="radio" name="plan" checked={plan === p} onChange={() => { setPlan(p); setAmountText(String(PLAN_PRICE[p])); setPaid(false) }} />
                <span>{planName(p)}</span><b>${PLAN_PRICE[p]}</b>
              </label>
            ))}
          </fieldset>
        </section>

        <section className="card">
          {step(4, t('الدفعة', 'Payment'))}
          <div className="two">
            <Field label={t('المبلغ المستلم (دولار)', 'Amount received (USD)')} hint={amount == null ? <span className="bad-text">{t('اكتب رقماً صحيحاً، مثل 30 أو 30.5.', 'Enter a number, such as 30 or 30.5.')}</span> : amount !== PLAN_PRICE[plan] ? t(`سعر الباقة ${fmtMoney(PLAN_PRICE[plan])}`, `The plan costs ${fmtMoney(PLAN_PRICE[plan])}`) : undefined}>
              <input dir="ltr" inputMode="decimal" required value={amountText} onChange={(e) => { setAmountText(e.target.value); setPaid(false) }} aria-invalid={amount == null} />
            </Field>
            <Field label={t('طريقة الدفع', 'Payment method')}><select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([m]) => <option key={m} value={m}>{methodName(m)}</option>)}</select></Field>
            <Field label={t('تاريخ الدفع', 'Payment date')}><input type="date" required max={today} value={day} onChange={(e) => setDay(e.target.value)} /></Field>
            <Field label={t('رقم الإيصال أو الحوالة (اختياري)', 'Receipt or transfer number (optional)')}><input value={receipt} onChange={(e) => setReceipt(e.target.value)} maxLength={200} /></Field>
          </div>
          <Field label={t('ملاحظة على الدفعة (اختياري)', 'Payment note (optional)')}><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
        </section>
      </div>

      <aside className="card summary-card">
        <h2>{t('المراجعة', 'Review')}</h2>
        <div className="price"><span>{planName(plan)}</span><b><Money>{amount == null ? '—' : fmtMoney(amount)}</Money></b></div>
        <dl className="facts one">
          <div><dt>{t('الجهاز', 'Device')}</dt><dd>{DEVICE_RE.test(device) ? <Ltr>{device}</Ltr> : '—'}</dd></div>
          <div><dt>{t('الزبون', 'Customer')}</dt><dd><bdi>{shop?.name ?? '—'}</bdi></dd></div>
          <div><dt>{t('طريقة الدفع', 'Payment method')}</dt><dd>{methodName(method)}</dd></div>
          <div><dt>{t('التاريخ', 'Date')}</dt><dd>{fmtDate(day)}</dd></div>
        </dl>
        <label className="check paid-check"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> {t('استلمت هذا المبلغ من الزبون.', 'I have received this money from the customer.')}</label>
        {action.error && <Notice tone="bad">{action.error}</Notice>}
        <button className="primary big" disabled={Boolean(problem) || action.busy}><Icon name="key" />{action.busy ? t('جارٍ الإصدار…', 'Issuing…') : t('إصدار كود التفعيل', 'Generate activation code')}</button>
        {problem && <small role="status">{problem}</small>}
      </aside>
    </form>
  )
}
const x = (s: DeviceState) => `${s.label}${t('، ', ', ')}${s.detail}`
