import { useCallback, useEffect, useRef, useState } from 'react'
import { Login, onSignedOut, problem, resumed, signOut } from '#backend'
import { clearCache, demo } from './api'
import { setLang, t, useLang } from './i18n'
import { Activate } from './pages/Activate'
import { CustomerPage, Customers } from './pages/Customers'
import { DevicePage, Devices } from './pages/Devices'
import { Licenses } from './pages/Licenses'
import { Log } from './pages/Log'
import { Overview } from './pages/Overview'
import { Sales } from './pages/Sales'
import { Updates } from './pages/Updates'
import { usePath } from './router'
import { A, Icon, Logo, ToastContext, type IconName } from './ui'

const nav = (): [path: string, name: string, icon: IconName][] => [
  ['/', t('نظرة عامة', 'Overview'), 'home'],
  ['/customers', t('الزبائن', 'Customers'), 'people'],
  ['/licenses', t('التراخيص والأكواد', 'Licenses and codes'), 'key'],
  ['/sales', t('المبيعات', 'Sales'), 'money'],
  ['/devices', t('الأجهزة', 'Devices'), 'device'],
  ['/updates', t('التحديثات', 'Updates'), 'update'],
  ['/log', t('سجل النشاط', 'Activity log'), 'log'],
]

function Screen({ path }: { path: string }) {
  const u = new URL(path, 'https://folio.invalid')
  const [, section = '', rest = ''] = u.pathname.split('/')
  const p = u.searchParams
  let id = rest
  try { id = decodeURIComponent(rest) } catch { /* a broken address: no such page below */ }
  if (section === '') return <Overview />
  if (section === 'customers') return id ? <CustomerPage id={id} key={id} /> : <Customers />
  if (section === 'devices') return id ? <DevicePage id={id} key={id} /> : <Devices />
  if (section === 'licenses') return <Licenses params={p} key={path} />
  if (section === 'activate') return <Activate device={p.get('device') ?? ''} shop={p.get('shop') ?? ''} key={path} />
  if (section === 'sales') return <Sales params={p} key={path} />
  if (section === 'updates') return <Updates />
  if (section === 'log') return <Log />
  return <p className="empty">{t('هذه الصفحة غير موجودة.', 'This page does not exist.')} <A to="/">{t('إلى نظرة عامة', 'Go to overview')}</A></p>
}

const IDLE = 30 * 60_000

export const LangButton = () => (
  <button className="lang" lang={t('en', 'ar')} onClick={() => setLang(t('en', 'ar') as 'ar' | 'en')}><Icon name="globe" size={18} />{t('English', 'العربية')}</button>
)

export function App() {
  const lang = useLang()
  const path = usePath()
  const [userId, setUserId] = useState<string | null>(() => (resumed() ? 'demo' : null))
  const [menu, setMenu] = useState(false)
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null)
  const n = useRef(0)
  const showToast = useCallback((text: string) => setToast({ text, n: ++n.current }), [])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => onSignedOut(() => { clearCache(); setUserId(null) }), [])
  useEffect(() => setMenu(false), [path])
  // A computer left alone must not stay signed in. The server itself ends every session after 12 hours.
  useEffect(() => {
    if (!userId || demo) return
    let last = Date.now()
    const active = () => { if (Date.now() - last < IDLE) last = Date.now() }
    const check = () => { if (Date.now() - last >= IDLE) signOut() }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, active, { passive: true }))
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 15_000)
    return () => { events.forEach((e) => window.removeEventListener(e, active)); document.removeEventListener('visibilitychange', check); clearInterval(timer) }
  }, [userId])
  useEffect(() => {
    if (!menu) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [menu])

  if (problem)
    return (
      <main className="gate"><Logo />
        <div className="card" role="alert"><h1>{t('الموقع غير مكتمل الإعداد', 'The site is not set up yet')}</h1>
          <p>{t('تنقص هذه القيم وقت بناء الموقع:', 'These values were missing when the site was built:')}</p><p><bdi className="mono">{problem}</bdi></p></div>
      </main>
    )
  if (!userId) return <div key={lang}><div className="gate-lang"><LangButton /></div><Login onReady={setUserId} /></div>

  const section = '/' + (path.split(/[/?]/)[1] ?? '')
  const links = nav()
  const link = ([to, name, icon]: (typeof links)[number]) => <A key={to} to={to} current={section === to} onClick={() => setMenu(false)}><Icon name={icon} /><span>{name}</span></A>
  // Screens are drawn afresh when the language changes, so no text of the old one can stay behind.
  return (
    <ToastContext.Provider value={showToast}>
      {demo && <demo.Bar />}
      <div className={menu ? 'shell open' : 'shell'} key={lang}>
        <aside className="side" id="side">
          <A to="/" className="brand" onClick={() => setMenu(false)}><Logo /></A>
          <A to="/activate" className="btn new" current={section === '/activate'} onClick={() => setMenu(false)}><Icon name="plus" />{t('تفعيل جديد', 'New Activation')}</A>
          <nav aria-label={t('الأقسام', 'Sections')}>{links.map(link)}</nav>
          <div className="who"><i><Icon name="user" /></i><span><b>{t('المدير', 'Administrator')}</b><small>{demo ? t('جلسة تجريبية', 'Mock session') : t('تحقق بخطوتين', 'Two-step sign-in')}</small></span>
            <button className="icon-btn" title={t('خروج', 'Sign out')} aria-label={t('خروج', 'Sign out')} onClick={signOut}><Icon name="out" /></button></div>
        </aside>
        <div className="scrim" onClick={() => setMenu(false)} />
        <header className="top">
          <button className="icon-btn burger" aria-label={t('القائمة', 'Menu')} aria-expanded={menu} aria-controls="side" onClick={() => setMenu(!menu)}><Icon name="menu" size={24} /></button>
          <A to="/" className="top-logo"><Logo /></A>
          <LangButton />
        </header>
        <main className="page"><Screen path={path} /></main>
        <nav className="tabs" aria-label={t('أقسام سريعة', 'Quick sections')}>
          {link(['/', t('الرئيسية', 'Home'), 'home'])}{link(['/customers', t('الزبائن', 'Customers'), 'people'])}
          <A to="/activate" className="tab-new" current={section === '/activate'}><i><Icon name="plus" size={24} /></i><span>{t('تفعيل', 'Activate')}</span></A>
          {link(['/licenses', t('التراخيص', 'Licenses'), 'key'])}{link(['/sales', t('المبيعات', 'Sales'), 'money'])}
        </nav>
      </div>
      <div className="toast" role="status">{toast && <span key={toast.n}>{toast.text}</span>}</div>
    </ToastContext.Provider>
  )
}
