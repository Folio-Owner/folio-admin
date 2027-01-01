import { useState } from 'react'
import { demo, whatsappUrl } from './api'
import { fmtDate, planName, waNumber } from './format'
import { t } from './i18n'
import type { DeviceState } from './state'
import type { Code, Plan, Shop } from './types'
import { CopyButton, Dialog, Icon, Ltr, Notice, Seg } from './ui'

type MessageLang = 'ar' | 'en'
const PLAN_AR: Record<Plan, string> = { month: 'شهري', half_year: 'ستة أشهر', permanent: 'دائم' }
const PLAN_EN: Record<Plan, string> = { month: 'Monthly', half_year: 'Six months', permanent: 'Lifetime' }

export const codeMessage = (code: string, device: string, plan: Plan, lang: MessageLang) =>
  lang === 'ar'
    ? `مرحباً، هذا كود تفعيل برنامج Folio:\n${code}\nالباقة: ${PLAN_AR[plan]}\nيعمل الكود مرة واحدة وعلى الجهاز ${device} فقط.\nافتح شاشة التفعيل في البرنامج، الصق الكود ثم اضغط «تفعيل».`
    : `Hello, here is your Folio activation code:\n${code}\nPlan: ${PLAN_EN[plan]}\nThe code works once, only on device ${device}.\nOpen the activation screen in Folio, paste the code and press Activate.`

/** The message as it will be sent, editable, with the button that opens WhatsApp. Sending is always done by hand. */
function Composer({ phone, make }: { phone?: string | null; make: (lang: MessageLang) => string }) {
  const [lang, setLang] = useState<MessageLang>('ar')
  const [edited, setEdited] = useState<string | null>(null)
  const text = edited ?? make(lang)
  return (
    <div className="composer">
      <div className="head">
        <b>{t('رسالة واتساب', 'WhatsApp message')}</b>
        <Seg label={t('لغة الرسالة', 'Message language')} value={lang} options={[['ar', 'العربية'], ['en', 'English']]} onChange={(l) => { setLang(l); setEdited(null) }} />
      </div>
      <textarea className="bubble" dir={lang === 'ar' ? 'rtl' : 'ltr'} rows={6} aria-label={t('نص الرسالة', 'Message text')} value={text} onChange={(e) => setEdited(e.target.value)} />
      <div className="actions">
        <a className="btn whatsapp" href={whatsappUrl(phone, text)} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />{t('فتح واتساب', 'Open WhatsApp')}</a>
        <CopyButton text={text} label={t('نسخ الرسالة', 'Copy message')} />
      </div>
      {demo?.fictional(phone)
        ? <small>{t('رقم الزبون وهمي في المعاينة، لذلك يفتح واتساب دون مستلم.', 'The number is fictional in this preview, so WhatsApp opens without a recipient.')}</small>
        : !waNumber(phone) && <small>{t('لا يوجد رقم واتساب صحيح لهذا الزبون، لذلك ستختار المستلم داخل واتساب.', 'This customer has no valid WhatsApp number, so you choose the recipient inside WhatsApp.')}</small>}
    </div>
  )
}

export const CodeShare = ({ code, device, plan, phone }: { code: string; device: string; plan: Plan; phone?: string | null }) => (
  <>
    <div className="code-box"><output className="code"><Ltr>{code}</Ltr></output><CopyButton className="primary" text={code} label={t('نسخ الكود', 'Copy code')} /></div>
    <Composer phone={phone} make={(l) => codeMessage(code, device, plan, l)} />
  </>
)

export const CodeDialog = ({ code, phone, onClose }: { code: Code; phone?: string | null; onClose: () => void }) => (
  <Dialog title={t('كود التفعيل', 'Activation code')} onClose={onClose}>
    <p>{t('باقة', 'Plan:')} {planName(code.plan)}{t('، للجهاز ', ', device ')}<Ltr>{code.device_id}</Ltr></p>
    <CodeShare code={code.code} device={code.device_id} plan={code.plan} phone={phone} />
  </Dialog>
)

type Topic = 'hello' | 'renew' | 'trial'
/** Opens from any customer: a plain greeting, or a reminder filled in from the customer's own license. */
export function ContactDialog({ shop, states, onClose }: { shop: Shop; states: DeviceState[]; onClose: () => void }) {
  const ending = states.filter((x) => x.expires && x.plan !== 'trial' && x.kind !== 'suspended').sort((a, b) => a.expires!.localeCompare(b.expires!))[0]
  const trial = states.find((x) => x.plan === 'trial')
  const [topic, setTopic] = useState<Topic>(ending && (ending.soon || ending.kind === 'expired') ? 'renew' : trial ? 'trial' : 'hello')
  const who = shop.contact_name || shop.name
  const over = (x?: DeviceState) => x?.kind === 'expired' || x?.kind === 'trial_over'
  const make = (l: MessageLang) => {
    const hi = l === 'ar' ? `مرحباً ${who}،` : `Hello ${who},`
    if (topic === 'renew' && ending)
      return l === 'ar'
        ? `${hi}\n${over(ending) ? 'انتهى' : 'ينتهي'} اشتراك Folio على الجهاز ${ending.device.id} بتاريخ ${fmtDate(ending.expires)}.\nهل ترغب بالتجديد؟\nشهري $30، ستة أشهر $130، دائم $300.`
        : `${hi}\nThe Folio subscription on device ${ending.device.id} ${over(ending) ? 'ended' : 'ends'} on ${fmtDate(ending.expires)}.\nWould you like to renew?\nMonthly $30, six months $130, lifetime $300.`
    if (topic === 'trial' && trial)
      return l === 'ar'
        ? `${hi}\n${over(trial) ? 'انتهت' : 'تنتهي'} تجربة Folio بتاريخ ${fmtDate(trial.expires)}.\nكيف كانت التجربة؟ الباقات: شهري $30، ستة أشهر $130، دائم $300.`
        : `${hi}\nYour Folio trial ${over(trial) ? 'ended' : 'ends'} on ${fmtDate(trial.expires)}.\nHow did it go? Plans: monthly $30, six months $130, lifetime $300.`
    return l === 'ar' ? `${hi}\n` : `${hi}\n`
  }
  const topics: [Topic, string][] = [['hello', t('رسالة عامة', 'General')]]
  if (ending) topics.push(['renew', t('تذكير بالتجديد', 'Renewal reminder')])
  if (trial) topics.push(['trial', t('متابعة التجربة', 'Trial follow-up')])
  return (
    <Dialog title={t('مراسلة الزبون', 'Message the customer')} onClose={onClose}>
      <p><b><bdi>{shop.name}</bdi></b> {shop.phone && <Ltr>{shop.phone}</Ltr>}</p>
      {topics.length > 1 && <Seg label={t('نوع الرسالة', 'Message type')} value={topic} options={topics} onChange={setTopic} />}
      {!shop.phone && <Notice tone="warn">{t('لم يُسجّل رقم هاتف لهذا الزبون.', 'No phone number is saved for this customer.')}</Notice>}
      <Composer key={topic} phone={shop.phone} make={make} />
    </Dialog>
  )
}
