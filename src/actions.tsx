// Everything that can be done to a customer, a device or a license, used by all screens alike.
import { useState, type ReactNode } from 'react'
import { AppError, demo, rpc, saveShop, type Main } from './api'
import { cleanDevice, DEVICE_RE, fmtDate, fmtDateTime, matches, planName, waNumber } from './format'
import { count, t } from './i18n'
import { go } from './router'
import { FREE_MOVES, freeMovesUsed, type DeviceState } from './state'
import type { Code, Device, License, Move, Shop, Trial } from './types'
import { Dialog, Field, Icon, Ltr, Notice, Reason, ReasonDialog, useToast, type IconName } from './ui'
import { CodeDialog } from './whatsapp'

export function DeviceInput({ value, onChange, label = t('معرّف الجهاز', 'Device ID'), devices }: { value: string; onChange: (v: string) => void; label?: string; devices?: Device[] }) {
  const bad = value.length >= 12 && !DEVICE_RE.test(value)
  return (
    <Field label={label} hint={bad ? <span className="bad-text">{t('المعرّف غير صحيح. شكله FL-XXXX-XXXX بدون 0 أو 1 أو I أو O.', 'Not a valid ID. It looks like FL-XXXX-XXXX, without 0, 1, I or O.')}</span> : t('الصق المعرّف، أو الصق رسالة الزبون كاملة.', 'Paste the ID, or the customer’s whole message.')}>
      <input
        className="mono" dir="ltr" required autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="FL-XXXX-XXXX"
        value={value} onChange={(e) => onChange(cleanDevice(e.target.value))} aria-invalid={bad} list={devices && 'known-devices'}
      />
      {devices && <datalist id="known-devices">{devices.map((d) => <option key={d.id} value={d.id}>{d.label ?? ''}</option>)}</datalist>}
    </Field>
  )
}

/** Type to narrow, tap to choose: a plain drop-down is unusable with hundreds of shops. */
export function ShopPicker({ shops, value, onChange }: { shops: Shop[]; value: string; onChange: (id: string) => void }) {
  const [text, setText] = useState('')
  const label = t('المطبعة', 'Print shop')
  const chosen = shops.find((s) => s.id === value)
  if (chosen)
    return (
      <div className="field"><span>{label}</span>
        <div className="chosen"><b><bdi>{chosen.name}</bdi></b>{chosen.phone && <Ltr>{chosen.phone}</Ltr>}<button type="button" onClick={() => onChange('')}>{t('تغيير', 'Change')}</button></div>
      </div>
    )
  const found = shops.filter((s) => matches(text, [s.name, s.contact_name, s.city], s.phone))
  return (
    <div className="field">
      <Field label={label}><input type="search" placeholder={t('ابحث بالاسم أو الهاتف', 'Search by name or phone')} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} /></Field>
      <div className="options">
        {found.slice(0, 4).map((s) => (
          <button type="button" key={s.id} onClick={() => onChange(s.id)}><b><bdi>{s.name}</bdi></b> <small><bdi>{[s.contact_name, s.city].filter(Boolean).join(t('، ', ', '))}</bdi></small></button>
        ))}
        {found.length > 4 && <small>{t(`و${found.length - 4} غيرها. اكتب أكثر لتضييق البحث.`, `and ${found.length - 4} more. Type more to narrow the search.`)}</small>}
        {!found.length && <small>{t('لا توجد مطبعة مطابقة.', 'No matching shop.')}</small>}
      </div>
    </div>
  )
}

export function ShopDialog({ shop, onClose, onSaved }: { shop?: Shop; onClose: () => void; onSaved: (id: string) => void }) {
  const [v, setV] = useState({
    name: shop?.name ?? '', contact_name: shop?.contact_name ?? '', phone: shop?.phone ?? '', city: shop?.city ?? '', next_visit: shop?.next_visit ?? '', notes: shop?.notes ?? '',
  })
  const [id] = useState(() => shop?.id ?? crypto.randomUUID())
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  return (
    <Dialog
      title={shop ? t('تعديل بيانات الزبون', 'Edit customer') : t('زبون جديد', 'New customer')}
      action={t('حفظ', 'Save')}
      disabled={!v.name.trim()}
      onClose={onClose}
      onConfirm={async () => {
        const text = (s: string) => s.trim() || null
        await saveShop(id, !shop, {
          name: v.name.trim(), contact_name: text(v.contact_name), phone: text(v.phone), city: text(v.city), notes: text(v.notes), next_visit: v.next_visit || null,
        })
        onSaved(id)
      }}
    >
      <Field label={t('اسم المطبعة', 'Print shop name')}><input value={v.name} onChange={set('name')} required maxLength={200} /></Field>
      <Field label={t('اسم الزبون', 'Customer name')}><input value={v.contact_name} onChange={set('contact_name')} maxLength={200} /></Field>
      <Field label={t('رقم الواتساب', 'WhatsApp number')} hint={v.phone.trim() && !waNumber(v.phone) ? <span className="bad-text">{t('هذا الرقم لا يصلح لواتساب. مثال صحيح: 07701234567', 'Not a valid WhatsApp number. Example: 07701234567')}</span> : undefined}>
        <input value={v.phone} onChange={set('phone')} type="tel" dir="ltr" maxLength={40} placeholder="07701234567" />
      </Field>
      <div className="two">
        <Field label={t('المدينة', 'City')}><input value={v.city} onChange={set('city')} maxLength={100} /></Field>
        <Field label={t('الزيارة التالية', 'Next visit')}><input value={v.next_visit} onChange={set('next_visit')} type="date" /></Field>
      </div>
      <Field label={t('ملاحظات إدارية', 'Administrative notes')}><textarea value={v.notes} onChange={set('notes')} rows={3} maxLength={2000} /></Field>
    </Dialog>
  )
}

export function AssignDialog({ shops, devices, device, shopId = '', onClose, onDone }: {
  shops: Shop[]; devices: Device[]; device?: Device; shopId?: string; onClose: () => void; onDone: (id: string) => void
}) {
  const [id, setId] = useState(device?.id ?? '')
  const [shop, setShop] = useState(device?.shop_id ?? shopId)
  const known = devices.find((d) => d.id === id)
  const [label, setLabel] = useState(device?.label ?? '')
  const otherShop = known?.shop_id && known.shop_id !== shop ? shops.find((s) => s.id === known.shop_id) : undefined
  const toast = useToast()
  return (
    <Dialog
      title={device ? t('الزبون واسم الجهاز', 'Customer and device name') : t('إضافة جهاز', 'Add device')}
      action={t('حفظ', 'Save')}
      disabled={!DEVICE_RE.test(id) || !shop}
      onClose={onClose}
      onConfirm={async () => {
        await rpc('admin_assign_device', { p_device: id, p_shop: shop, p_label: label.trim() || (device ? '' : null) })
        toast(t('تم حفظ الجهاز.', 'Device saved.'))
        onDone(id)
      }}
    >
      {device ? <p>{t('الجهاز', 'Device')} <Ltr>{id}</Ltr></p> : <DeviceInput value={id} onChange={setId} />}
      <ShopPicker shops={shops} value={shop} onChange={setShop} />
      {otherShop && shop && <Notice tone="warn">{t('هذا الجهاز مسجل الآن باسم', 'This device is now registered to')} «<bdi>{otherShop.name}</bdi>». {t('الحفظ ينقله إلى المطبعة المختارة.', 'Saving moves it to the chosen shop.')}</Notice>}
      <Field label={t('اسم للجهاز (اختياري)', 'Device name (optional)')}><input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} placeholder={t('مثال: كمبيوتر المصمم', 'Example: design PC')} /></Field>
    </Dialog>
  )
}

export function ExtendDialog({ trial, onClose, onDone }: { trial: Trial; onClose: () => void; onDone: () => void }) {
  const [hours, setHours] = useState(24)
  const toast = useToast()
  const over = new Date(trial.expires_at).getTime() <= Date.now()
  const next = new Date(Math.max(Date.now(), new Date(trial.expires_at).getTime()) + hours * 3600_000).toISOString()
  return (
    <ReasonDialog
      title={t('تمديد التجربة', 'Extend trial')}
      action={t('تمديد', 'Extend')}
      onClose={onClose}
      onConfirm={async (reason) => {
        await rpc('admin_extend_trial', { p_device: trial.device_id, p_hours: hours, p_reason: reason }).finally(onDone)
        toast(t('تم تمديد التجربة.', 'Trial extended.'))
      }}
    >
      <p>{t('الجهاز', 'Device')} <Ltr>{trial.device_id}</Ltr>{t('، ', ', ')}{over ? t('انتهت تجربته', 'trial ended') : t('تنتهي تجربته', 'trial ends')} {fmtDateTime(trial.expires_at)}.</p>
      <Field label={t('مدة التمديد', 'Extend by')}>
        <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {[1, 2, 4, 7].map((n) => <option key={n} value={n * 24}>{count(n, ['يوم واحد', 'يومان', 'أيام', 'يوماً'], ['day', 'days'])}</option>)}
        </select>
      </Field>
      <p>{t('تنتهي بعد التمديد:', 'New end:')} <b>{fmtDateTime(next)}</b></p>
    </ReasonDialog>
  )
}

function MoveDialog({ license, moves, devices, shops, onClose, onDone }: { license: License; moves: Move[]; devices: Device[]; shops: Shop[]; onClose: () => void; onDone: (to: string) => void }) {
  const used = freeMovesUsed(moves, license.id)
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  // The server may know of moves this screen has not loaded yet.
  const [refused, setRefused] = useState(false)
  const [extra, setExtra] = useState(false)
  const toast = useToast()
  const needsExtra = used >= FREE_MOVES || refused
  const target = devices.find((d) => d.id === to)
  const targetShop = target?.shop_id && target.shop_id !== license.shop_id ? shops.find((s) => s.id === target.shop_id) : undefined
  const same = to === license.device_id
  return (
    <Dialog
      title={t('نقل الترخيص إلى جهاز آخر', 'Transfer license to another device')}
      action={t('نقل الترخيص', 'Transfer license')}
      danger
      disabled={!DEVICE_RE.test(to) || same || !reason.trim() || (needsExtra && !extra) || Boolean(targetShop)}
      onClose={onClose}
      onConfirm={async () => {
        try {
          await rpc('admin_move', { p_license: license.id, p_new_device: to, p_reason: reason.trim(), p_allow_extra: needsExtra && extra })
        } catch (e) {
          if (e instanceof AppError && e.code === 'no_free_moves') setRefused(true)
          throw e
        }
        toast(t('تم نقل الترخيص. يعمل على الجهاز الجديد عند اتصاله بالإنترنت، بدون كود.', 'License transferred. It works on the new device once it is online, without a code.'))
        onDone(to)
      }}
    >
      <p>{t('من الجهاز', 'From device')} <Ltr>{license.device_id}</Ltr>. {t('يتوقف الجهاز القديم عند أول اتصال له بالإنترنت.', 'The old device stops the next time it goes online.')}</p>
      {license.plan === 'permanent' && <Notice tone="warn">{t('الترخيص دائم ويعمل بلا إنترنت، فالجهاز القديم يبقى يعمل إذا لم يتصل أبداً. تأكد أن الزبون حذف البرنامج منه.', 'A lifetime license works without internet, so the old device keeps working if it never goes online. Make sure the customer removed the program from it.')}</Notice>}
      <p><b>{t(`النقلات المستخدمة خلال آخر 365 يوماً: ${used} من ${FREE_MOVES} مجانية.`, `Free transfers used in the last 365 days: ${used} of ${FREE_MOVES}.`)}</b></p>
      <DeviceInput label={t('معرّف الجهاز الجديد', 'New Device ID')} value={to} onChange={setTo} />
      {same && <Notice tone="warn">{t('هذا هو الجهاز الحالي نفسه.', 'This is the current device.')}</Notice>}
      {targetShop && <Notice tone="warn">{t('الجهاز الجديد مسجل باسم مطبعة أخرى:', 'The new device is registered to another shop:')} «<bdi>{targetShop.name}</bdi>». {t('غيّر مطبعته من صفحته أولاً.', 'Change its shop on its page first.')}</Notice>}
      <Reason value={reason} onChange={setReason} />
      {needsExtra && (
        <label className="check"><input type="checkbox" checked={extra} onChange={(e) => setExtra(e.target.checked)} /> {t('انتهت النقلات المجانية، وأوافق على نقل إضافي.', 'The free transfers are used up, and I approve an extra one.')}</label>
      )}
    </Dialog>
  )
}

export function VoidCodeDialog({ code, onClose, onDone }: { code: Code; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  return (
    <ReasonDialog title={t('إلغاء الكود', 'Cancel code')} action={t('إلغاء الكود', 'Cancel code')} danger onClose={onClose} onConfirm={async (reason) => {
      await rpc('admin_void_code', { p_code: code.code, p_reason: reason }).finally(onDone)
      toast(t('تم إلغاء الكود.', 'Code canceled.'))
    }}>
      <p><Ltr>{code.code}</Ltr></p>
      <Notice tone="warn">{t('لن يعمل هذا الكود بعد الآن. تبقى الدفعة مسجلة في المبيعات، ولإرجاع المال سجّل إرجاعاً من صفحة المبيعات.', 'This code will stop working. Its payment stays in Sales; to give the money back, record a refund there.')}</Notice>
    </ReasonDialog>
  )
}

type Open = 'menu' | 'assign' | 'extend' | 'move' | 'suspend' | 'resume' | 'code' | 'void' | null

/** The one place that decides what can be done with a device now. `inline` shows buttons, otherwise one "Manage" button opens the list. */
export function Manage({ x, d, reload, inline }: { x: DeviceState; d: Main; reload: () => void; inline?: boolean }) {
  const [open, setOpen] = useState<Open>(null)
  const toast = useToast()
  const { device, license, trial, shop } = x
  const code = x.pending[0]
  const close = () => setOpen(null)
  const sell = () => go(`/activate?device=${device.id}`)
  const live = license?.status === 'active'
  const list: [show: boolean, icon: IconName, name: string, hint: string, act: () => void, danger?: boolean][] = [
    [Boolean(code), 'key', t('إظهار الكود غير المستخدم', 'Show the unused code'), t('نسخه أو إرساله مرة أخرى', 'Copy it or send it again'), () => setOpen('code')],
    [live && license.plan !== 'permanent', 'refund', t('تجديد أو ترقية', 'Renew or upgrade'), t('المدة الجديدة تبدأ من نهاية الحالية', 'New time is added to the end of the current one'), sell],
    [!license, 'plus', t('تفعيل باقة مدفوعة', 'Activate a paid plan'), t('إصدار كود لهذا الجهاز', 'Issue a code for this device'), sell],
    [Boolean(trial && !license), 'clock', t('تمديد التجربة', 'Extend trial'), t('إضافة أيام مجانية', 'Add free days'), () => setOpen('extend')],
    [Boolean(license), 'move', t('نقل إلى جهاز آخر', 'Transfer to another device'), t('نقلتان مجانيتان في السنة', 'Two free transfers a year'), () => setOpen('move')],
    [true, 'user', shop ? t('تغيير الزبون أو اسم الجهاز', 'Change customer or device name') : t('ربط بزبون', 'Link to a customer'), t('لا يغيّر الترخيص', 'Does not change the license'), () => setOpen('assign')],
    [license?.status === 'suspended', 'play', t('إعادة تشغيل الترخيص', 'Reactivate license'), t('يعمل من جديد عند أول اتصال', 'Works again at the next connection'), () => setOpen('resume')],
    [Boolean(code), 'ban', t('إلغاء الكود غير المستخدم', 'Cancel the unused code'), t('لا يمكن إرجاعه بعد الإلغاء', 'This can’t be undone'), () => setOpen('void'), true],
    [Boolean(live), 'pause', t('إيقاف الترخيص', 'Suspend license'), t('يتوقف البرنامج عند أول اتصال', 'The program stops at its next connection'), () => setOpen('suspend'), true],
  ]
  const shown = list.filter(([show]) => show)
  return (
    <>
      {inline
        ? <div className="actions">{shown.map(([, icon, name, hint, act, danger]) => <button key={name} title={hint} className={danger ? 'danger-text' : ''} onClick={act}><Icon name={icon} size={18} />{name}</button>)}</div>
        : <button onClick={() => setOpen('menu')}>{t('إدارة', 'Manage')}</button>}
      {open === 'menu' && (
        <Dialog title={t('إدارة الجهاز', 'Manage device')} onClose={close}>
          <p><Ltr className="id">{device.id}</Ltr> {shop && <bdi>{shop.name}</bdi>}<br /><small>{x.label}{t('، ', ', ')}{x.detail}</small></p>
          <div className="menu">
            {shown.map(([, icon, name, hint, act, danger]) => <button type="button" key={name} className={danger ? 'danger-text' : ''} onClick={act}><Icon name={icon} /><span><b>{name}</b><small>{hint}</small></span></button>)}
            <button type="button" onClick={() => go(`/devices/${device.id}`)}><Icon name="device" /><span><b>{t('صفحة الجهاز', 'Device page')}</b><small>{t('كل التفاصيل والسجل', 'All details and history')}</small></span></button>
          </div>
        </Dialog>
      )}
      {open === 'code' && code && <CodeDialog code={code} phone={shop?.phone} onClose={close} />}
      {open === 'void' && code && <VoidCodeDialog code={code} onClose={close} onDone={reload} />}
      {open === 'assign' && <AssignDialog device={device} shops={d.shops} devices={d.devices} onClose={close} onDone={reload} />}
      {open === 'extend' && trial && <ExtendDialog trial={trial} onClose={close} onDone={reload} />}
      {open === 'move' && license && <MoveDialog license={license} moves={d.moves} devices={d.devices} shops={d.shops} onClose={close} onDone={(to) => go(`/devices/${to}`)} />}
      {(open === 'suspend' || open === 'resume') && license && (
        <ReasonDialog
          title={open === 'suspend' ? t('إيقاف الترخيص', 'Suspend license') : t('إعادة تشغيل الترخيص', 'Reactivate license')}
          action={open === 'suspend' ? t('إيقاف الترخيص', 'Suspend license') : t('إعادة التشغيل', 'Reactivate')}
          danger={open === 'suspend'}
          onClose={close}
          onConfirm={async (reason) => {
            await rpc(open === 'suspend' ? 'admin_suspend' : 'admin_resume', { p_license: license.id, p_reason: reason }).finally(reload)
            toast(open === 'suspend' ? t('تم إيقاف الترخيص.', 'License suspended.') : t('عاد الترخيص للعمل.', 'License reactivated.'))
          }}
        >
          <p>{t('الجهاز', 'Device')} <Ltr>{device.id}</Ltr>{shop && <>{t('، ', ', ')}<bdi>{shop.name}</bdi></>}</p>
          {open === 'suspend' && license.plan === 'permanent' && <Notice tone="warn">{t('الترخيص دائم ويعمل بلا إنترنت، فلا يصله الإيقاف إلا إذا اتصل الجهاز.', 'A lifetime license works without internet, so the suspension reaches it only if the device goes online.')}</Notice>}
          {open === 'suspend' && license.expires_at && <p>{t('تاريخ الانتهاء لا يتغير أثناء الإيقاف:', 'The end date does not move while suspended:')} {fmtDate(license.expires_at)}</p>}
        </ReasonDialog>
      )}
    </>
  )
}

/** Preview only: plays the customer's part, so the whole activation can be tried without a second computer. */
export function PlayCustomer({ code, reload, children }: { code: Code; reload: () => void; children?: ReactNode }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const play = demo?.activate
  if (!play) return null
  return (
    <div className="play">
      <span><Icon name="flask" size={18} /> {children ?? t('للمعاينة فقط: تصرّف كأن الزبون أدخل الكود في برنامجه.', 'Preview only: act as if the customer typed the code into the program.')}</span>
      <button type="button" disabled={busy} onClick={() => {
        setBusy(true)
        void play(code.device_id, code.code).then(
          () => { toast(t(`فُعّلت باقة ${planName(code.plan)}.`, `${planName(code.plan)} plan activated.`)); reload() },
          (e: Error) => toast(e.message),
        ).finally(() => setBusy(false))
      }}>{t('محاكاة التفعيل', 'Simulate activation')}</button>
    </div>
  )
}
