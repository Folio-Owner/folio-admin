import { useState } from 'react'
import { rpc, useTables } from '../api'
import { fmtDateTime, matches } from '../format'
import { count, t } from '../i18n'
import type { Device, Release, ReleaseStatus, Shop } from '../types'
import { Badge, CopyButton, Dialog, Empty, Field, Icon, Loaded, Ltr, Notice, Search, Title, useToast } from '../ui'

export const releaseStatus = (s: ReleaseStatus): [text: string, tone: 'mute' | 'info' | 'good' | 'bad'] =>
  ({ draft: [t('مسودة', 'Draft'), 'mute'], pilot: [t('تجريبي', 'Pilot'), 'info'], public: [t('منشور للجميع', 'Public'), 'good'], stopped: [t('متوقف', 'Stopped'), 'bad'] } as const)[s] as never

/** The update tool writes both files as base64 text. Pasting the wrong one here would give the signing key away. */
export function isPrivateKey(text: string) {
  let plain = text
  try { plain += atob(text.replace(/\s/g, '')) } catch { /* not base64 */ }
  return /encrypted secret key|PRIVATE KEY/i.test(plain)
}

function ReleaseDialog({ release, onClose, onDone }: { release?: Release; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ version: release?.version ?? '', url: release?.url ?? '', signature: release?.signature ?? '', ar: release?.notes_ar ?? '', en: release?.notes_en ?? '' })
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const locked = Boolean(release && release.status !== 'draft')
  const secret = isPrivateKey(v.signature)
  const toast = useToast()
  return (
    <Dialog title={release ? t(`تعديل الإصدار ${release.version}`, `Edit release ${release.version}`) : t('إضافة إصدار', 'Add release')} action={t('حفظ', 'Save')} disabled={!v.version.trim() || !v.url.trim() || !v.signature.trim() || secret} onClose={onClose} onConfirm={async () => {
      await rpc('admin_save_release', { p_version: v.version.trim(), p_url: v.url.trim(), p_signature: v.signature.trim(), p_notes_ar: v.ar.trim(), p_notes_en: v.en.trim() }).finally(onDone)
      toast(release ? t('تم حفظ التعديل.', 'Changes saved.') : t('حُفظ الإصدار كمسودة. لا يصل إلى أحد حتى تنشره.', 'Saved as a draft. Nobody receives it until you publish it.'))
    }}>
      {!release && <Field label={t('رقم الإصدار', 'Version number')}><input className="mono" dir="ltr" value={v.version} onChange={set('version')} required placeholder="1.0.1" pattern="\d+\.\d+\.\d+" title="1.0.1" /></Field>}
      {locked
        ? <Notice>{t('وصل هذا الإصدار إلى أجهزة، لذلك يمكن تعديل الملاحظات فقط.', 'Devices already received this release, so only its notes can change.')}</Notice>
        : <>
            <Field label={t('رابط ملف التثبيت', 'Installer download URL')} hint={t('يبدأ بـ https://', 'Starts with https://')}><input className="mono" dir="ltr" type="url" value={v.url} onChange={set('url')} required pattern="https://.+" /></Field>
            <Field label={t('توقيع التحديث', 'Update signature')} hint={secret ? undefined : t('محتوى الملف المنتهي بـ .sig كاملاً. لا تلصق هنا أي مفتاح سري.', 'The whole content of the .sig file. Never paste a private key here.')}><textarea className="mono" dir="ltr" rows={3} value={v.signature} onChange={set('signature')} required /></Field>
            {secret && <Notice tone="bad">{t('هذا مفتاح التوقيع السري وليس التوقيع. امسحه من هنا، والصق محتوى ملف ‎.sig.', 'This is the private signing key, not the signature. Clear it and paste the .sig file instead.')}</Notice>}
          </>}
      <Field label={t('ملاحظات الإصدار بالعربية', 'Release notes in Arabic')}><textarea dir="rtl" rows={3} value={v.ar} onChange={set('ar')} maxLength={8000} /></Field>
      <Field label={t('ملاحظات الإصدار بالإنكليزية', 'Release notes in English')}><textarea dir="ltr" rows={3} value={v.en} onChange={set('en')} maxLength={8000} /></Field>
    </Dialog>
  )
}

function PilotsDialog({ release, chosen, devices, shops, onClose, onDone }: { release: Release; chosen: string[]; devices: Device[]; shops: Shop[]; onClose: () => void; onDone: () => void }) {
  const [ids, setIds] = useState(chosen)
  const [text, setText] = useState('')
  const toast = useToast()
  const names = new Map(shops.map((s) => [s.id, s.name]))
  const found = devices
    .filter((d) => matches(text, [d.id, d.label, names.get(d.shop_id ?? '')]))
    .sort((a, b) => Number(chosen.includes(b.id)) - Number(chosen.includes(a.id)))
  return (
    <Dialog title={t(`الأجهزة التجريبية للإصدار ${release.version}`, `Pilot devices for ${release.version}`)} action={t('حفظ الأجهزة', 'Save devices')} onClose={onClose} onConfirm={async () => {
      await rpc('admin_set_pilots', { p_release: release.id, p_devices: ids }).finally(onDone)
      toast(t('تم حفظ الأجهزة التجريبية.', 'Pilot devices saved.'))
    }}>
      <p>{t('تستلم هذه الأجهزة وحدها الإصدار عندما تكون حالته «تجريبي». المختار الآن:', 'Only these devices receive the release while its status is Pilot. Chosen now:')} {ids.length}</p>
      <Search value={text} onChange={setText} placeholder={t('معرّف الجهاز أو المطبعة', 'Device ID or shop')} />
      <div className="picklist">
        {found.slice(0, 50).map((d) => (
          <label className="check" key={d.id}>
            <input type="checkbox" checked={ids.includes(d.id)} onChange={(e) => setIds(e.target.checked ? [...ids, d.id] : ids.filter((x) => x !== d.id))} />
            <span><Ltr>{d.id}</Ltr> <small><bdi>{[names.get(d.shop_id ?? ''), d.label].filter(Boolean).join(t('، ', ', '))}</bdi></small></span>
          </label>
        ))}
        {!found.length && <small>{t('لا يوجد جهاز مطابق.', 'No matching device.')}</small>}
        {found.length > 50 && <small>{t('اكتب في البحث لإظهار بقية الأجهزة.', 'Search to see the other devices.')}</small>}
      </div>
    </Dialog>
  )
}

type Open = { kind: 'new' } | { kind: 'edit' | 'pilots' | Exclude<ReleaseStatus, 'draft'>; release: Release }

export function Updates() {
  const q = useTables('releases', 'release_pilots', 'devices', 'shops')
  const [open, setOpen] = useState<Open | null>(null)
  const toast = useToast()
  const close = () => setOpen(null)
  const reload = () => void q.reload()
  return (
    <>
      <Title sub={t('الإصدار الجديد يبدأ مسودة، ثم تجريبياً على أجهزة تختارها، ثم للجميع.', 'A new release starts as a draft, then goes to devices you choose, then to everyone.')} actions={<button className="primary" onClick={() => setOpen({ kind: 'new' })}><Icon name="plus" />{t('إضافة إصدار', 'Add release')}</button>}>{t('تحديثات البرنامج', 'Application updates')}</Title>
      <Loaded q={q}>
        {(d) => {
          const pilots = (r: Release) => d.release_pilots.filter((p) => p.release_id === r.id).map((p) => p.device_id)
          const versions = [...d.releases].sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))
          const latest = versions.find((r) => r.status === 'public')
          return (
            <>
              {!versions.length && <Empty>{t('لا توجد إصدارات بعد.', 'No releases yet.')}</Empty>}
              {latest && <p className="strip"><Icon name="rocket" /><span>{t('الإصدار الذي يستلمه الزبائن الآن:', 'Customers receive this version now:')} <b><Ltr>{latest.version}</Ltr></b></span><small>{t(`على ${d.devices.filter((x) => x.app_version === latest.version).length} من ${d.devices.filter((x) => x.app_version).length} جهازاً`, `on ${d.devices.filter((x) => x.app_version === latest.version).length} of ${d.devices.filter((x) => x.app_version).length} devices`)}</small></p>}
              <div className="stack">
                {versions.map((r) => {
                  const [name, tone] = releaseStatus(r.status), mine = pilots(r)
                  return (
                    <article className="card release" key={r.id}>
                      <div className="head"><h2><Ltr>{r.version}</Ltr> <Badge tone={tone}>{name}</Badge></h2><small>{r.published_at ? t(`صدر ${fmtDateTime(r.published_at)}`, `Released ${fmtDateTime(r.published_at)}`) : t(`أُضيف ${fmtDateTime(r.created_at)}`, `Added ${fmtDateTime(r.created_at)}`)}</small></div>
                      <div className="two notes">
                        <div dir="rtl"><small>العربية</small><p className="pre">{r.notes_ar || '—'}</p></div>
                        <div dir="ltr"><small>English</small><p className="pre">{r.notes_en || '—'}</p></div>
                      </div>
                      <details><summary>{t('الرابط والتوقيع والأجهزة التجريبية', 'Link, signature and pilot devices')}</summary>
                        <dl className="facts one">
                          <div><dt>{t('رابط ملف التثبيت', 'Installer download URL')}</dt><dd className="long"><Ltr>{r.url}</Ltr></dd></div>
                          <div><dt>{t('توقيع التحديث', 'Update signature')}</dt><dd className="long"><Ltr>{r.signature.slice(0, 44)}…</Ltr> <CopyButton text={r.signature} /></dd></div>
                          <div><dt>{t('الأجهزة التجريبية', 'Pilot devices')}</dt><dd>{mine.length ? mine.map((id) => <Ltr key={id} className="tag">{id}</Ltr>) : t('لم تُحدد', 'None chosen')}</dd></div>
                        </dl>
                      </details>
                      <div className="actions">
                        {r.status !== 'public' && <button className="primary" onClick={() => setOpen({ kind: 'public', release: r })}>{t('نشر للجميع', 'Publish to everyone')}</button>}
                        {r.status !== 'pilot' && r.status !== 'public' && <button onClick={() => setOpen({ kind: 'pilot', release: r })}>{t('نشر تجريبي', 'Publish as pilot')}</button>}
                        {(r.status === 'pilot' || r.status === 'draft') && <button onClick={() => setOpen({ kind: 'pilots', release: r })}>{t('الأجهزة التجريبية', 'Pilot devices')} ({mine.length})</button>}
                        <button onClick={() => setOpen({ kind: 'edit', release: r })}>{t('تعديل', 'Edit')}</button>
                        {(r.status === 'public' || r.status === 'pilot') && <button className="danger-text" onClick={() => setOpen({ kind: 'stopped', release: r })}>{t('إيقاف التوزيع', 'Stop distribution')}</button>}
                      </div>
                    </article>
                  )
                })}
              </div>
              {open?.kind === 'new' && <ReleaseDialog onClose={close} onDone={reload} />}
              {open?.kind === 'edit' && <ReleaseDialog release={open.release} onClose={close} onDone={reload} />}
              {open?.kind === 'pilots' && <PilotsDialog release={open.release} chosen={pilots(open.release)} devices={d.devices} shops={d.shops} onClose={close} onDone={reload} />}
              {(open?.kind === 'pilot' || open?.kind === 'public' || open?.kind === 'stopped') && (
                <Dialog
                  title={{ pilot: t('نشر تجريبي', 'Publish as pilot'), public: t('نشر للجميع', 'Publish to everyone'), stopped: t('إيقاف التوزيع', 'Stop distribution') }[open.kind]}
                  action={{ pilot: t('نشر تجريبي', 'Publish as pilot'), public: t('نشر للجميع', 'Publish to everyone'), stopped: t('إيقاف التوزيع', 'Stop distribution') }[open.kind]}
                  danger={open.kind === 'stopped'}
                  onClose={close}
                  onConfirm={async () => {
                    await rpc('admin_set_release_status', { p_release: open.release.id, p_status: open.kind }).finally(reload)
                    toast(open.kind === 'stopped' ? t('توقف توزيع الإصدار.', 'Distribution stopped.') : t('تم النشر.', 'Published.'))
                  }}
                >
                  <p>{t('الإصدار', 'Release')} <Ltr>{open.release.version}</Ltr></p>
                  {open.kind === 'pilot' && (pilots(open.release).length
                    ? <p>{t(`يصل الآن إلى ${count(pilots(open.release).length, ['جهاز واحد مختار', 'جهازين مختارين', 'أجهزة مختارة', 'جهازاً مختاراً'], ['', ''])} فقط.`, `It goes only to ${count(pilots(open.release).length, ['', '', '', ''], ['chosen device', 'chosen devices'])}.`)}</p>
                    : <Notice tone="warn">{t('لم تختر أي جهاز تجريبي، فلن يصل الإصدار إلى أحد حتى تختار.', 'No pilot device is chosen, so nobody receives it until you choose.')}</Notice>)}
                  {open.kind === 'public' && <>
                    <p>{t('يصل هذا الإصدار إلى كل جهاز لديه تجربة جارية أو ترخيص فعّال يشمله.', 'This release goes to every device with a running trial or an active license that covers it.')}</p>
                    <p>{t('هذا التحديث مطلوب: عند فتح Folio في المرة القادمة لن يعمل البرنامج حتى يُثبَّت التحديث. العمل المفتوح الآن لا يتأثر.', 'This update is required: the next time Folio opens, it will not work until the update is installed. Work that is open now is not affected.')}</p>
                    {open.release.status === 'draft' && <Notice tone="warn">{t('لم يُجرَّب هذا الإصدار على الأجهزة التجريبية بعد.', 'This release has not been tried on pilot devices yet.')}</Notice>}
                    {open.release.status === 'stopped' && <Notice tone="warn">{t('أوقفت هذا الإصدار سابقاً. تأكد أن سبب الإيقاف زال.', 'You stopped this release before. Make sure the reason is gone.')}</Notice>}
                    {(!open.release.notes_ar || !open.release.notes_en) && <Notice tone="warn">{t('ملاحظات التحديث ناقصة بإحدى اللغتين.', 'The release notes are missing in one language.')}</Notice>}
                  </>}
                  {open.kind === 'stopped' && <>
                    <p>{t('لن تستلمه أجهزة جديدة. الأجهزة التي ثبّتته يبقى عليها حتى تنشر إصداراً أعلى.', 'No new device receives it. Devices that installed it keep it until you publish a higher version.')}</p>
                    <p>{t('الأجهزة التي تنتظر هذا التحديث تفتح Folio من جديد بدونه.', 'Devices waiting for this update can open Folio again without it.')}</p>
                  </>}
                </Dialog>
              )}
            </>
          )
        }}
      </Loaded>
    </>
  )
}
