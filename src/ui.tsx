import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import logo from './assets/logo.svg'
import { errorText } from './errors'
import { isRtl, t } from './i18n'
import { go, href } from './router'
import type { Tone } from './state'

export const ToastContext = createContext<(text: string) => void>(() => {})
export const useToast = () => useContext(ToastContext)

/** Runs one request at a time. The ref (not the state) is the lock: two clicks can land before React redraws. */
export function useAction() {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (work: () => Promise<void>) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (e) {
      setError(errorText(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { busy, error, run, setError }
}

const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.2.8 3.5 2.8 3.5 5.5',
  key: 'M7.5 20a4 4 0 1 0 0-8 4 4 0 0 0 0 8M10.5 13.2L19.5 4.2M15.5 8.2l3 3M18 5.7l2 2',
  money: 'M3 6h18v12H3zM12 14.500a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6.5 12h0M17.5 12h0',
  device: 'M3 5h18v11H3zM8 20h8M12 16v4',
  update: 'M12 4v11M7.5 10.5L12 15l4.5-4.500M4 20h16',
  log: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18',
  plus: 'M12 5v14M5 12h14',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  chat: 'M4 20l1.3-4A8 8 0 1 1 8.3 19zM9 10.5c.5 2.5 2 4 4.5 4.5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M5 12.500l4.5 4.500L19 7.5',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  pause: 'M9 5v14M15 5v14',
  play: 'M8 5l11 7-11 7z',
  move: 'M4 8h14l-4-4M20 16H6l4 4',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18',
  refund: 'M4 10h11a5 5 0 0 1 0 10h-4M4 10l4.5-4.500M4 10l4.5 4.5',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M5.7 5.7l12.6 12.6',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  flask: 'M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.400a1.5 1.5 0 0 0 1.3-2L14 9V3M7.5 15h9',
  out: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9',
  rocket: 'M12 3c4 2.5 5 6.5 5 10l-2 3H9l-2-3c0-3.5 1-7.5 5-10M12 11h0M9 19v2M15 19v2M12 18v3',
  store: 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.500c0-4 3.3-6.5 7.5-6.500s7.5 2.5 7.5 6.5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  next: 'M9 5l7 7-7 7',
} as const
export type IconName = keyof typeof ICONS
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={name === 'next' || name === 'out' ? 'icon flip' : 'icon'} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
)

export const Logo = () => (
  <span className="logo" dir="ltr"><img src={logo} alt="" width="27" height="34" /><b>Folio</b><small>Admin</small></span>
)

/** Link inside the site. */
export const A = ({ to, className, current, children, onClick }: { to: string; className?: string; current?: boolean; children: ReactNode; onClick?: () => void }) => (
  <a
    href={href(to)}
    className={className}
    aria-current={current ? 'page' : undefined}
    onClick={(e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      onClick?.()
      go(to)
    }}
  >
    {children}
  </a>
)

/** Device IDs, codes, phones and money read left to right inside Arabic text. */
export const Ltr = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <bdi dir="ltr" className={`mono ${className}`}>{children}</bdi>
)
export const Money = ({ children }: { children: string }) => <bdi dir="ltr" className="money">{children}</bdi>

export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={`badge ${tone}`}>{children}</span>

export const Notice = ({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'bad'; children: ReactNode }) => (
  <div className={`notice ${tone}`} role={tone === 'bad' ? 'alert' : undefined}>{children}</div>
)

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="field">
      <label><span>{label}</span>{children}</label>
      {hint && <small>{hint}</small>}
    </div>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>

export const Title = ({ children, sub, actions }: { children: ReactNode; sub?: ReactNode; actions?: ReactNode }) => (
  <div className="head"><div><h1>{children}</h1>{sub && <p className="sub">{sub}</p>}</div>{actions && <div className="actions">{actions}</div>}</div>
)

export const Search = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
  <input className="search" type="search" aria-label={t('بحث', 'Search')} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
)

/** One choice out of a few, always visible. */
export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string, number?][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([k, name, n]) => (
        <button type="button" key={k} aria-pressed={value === k} onClick={() => onChange(k)}>{name}{n != null && <em>{n}</em>}</button>
      ))}
    </div>
  )
}

/** Sorting by a click on a column title. Empty values always go last. */
export function useSort<T, K extends string>(rows: T[], keys: Record<K, (row: T) => string | number | null | undefined>, first: NoInfer<K>, down = false) {
  const [by, setBy] = useState<{ key: K; down: boolean }>({ key: first, down })
  const sorted = useMemo(() => {
    const get = keys[by.key]
    const order = new Intl.Collator(isRtl() ? 'ar' : 'en', { numeric: true })
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b)
      if (x == null || y == null) return Number(x == null) - Number(y == null)
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : order.compare(String(x), String(y))
      return by.down ? -c : c
    })
    // `keys` is rebuilt on every draw but always means the same.
  }, [rows, by])
  const Th = (k: K, label: string) => (
    <th key={k} aria-sort={by.key === k ? (by.down ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => setBy({ key: k, down: by.key === k && !by.down })}>{label}<i>{by.key === k ? (by.down ? '▼' : '▲') : '↕'}</i></button>
    </th>
  )
  const Select = (options: [K, string][]) => (
    <select className="sort-select" aria-label={t('الترتيب', 'Sort')} value={`${by.key}${by.down ? '-' : '+'}`} onChange={(e) => setBy({ key: e.target.value.slice(0, -1) as K, down: e.target.value.endsWith('-') })}>
      {options.flatMap(([k, label]) => [<option key={`${k}+`} value={`${k}+`}>{label} ▲</option>, <option key={`${k}-`} value={`${k}-`}>{label} ▼</option>])}
    </select>
  )
  return { sorted, Th, Select }
}

/** Loading and error states shared by every screen. */
export function Loaded<T>({ q, children }: { q: { data: T | null; error: string | null; reload: () => Promise<void> }; children: (data: T) => ReactNode }) {
  return (
    <>
      {q.error && (
        <Notice tone="bad">
          {q.error} <button className="link" onClick={() => void q.reload()}>{t('إعادة المحاولة', 'Try again')}</button>
        </Notice>
      )}
      {q.data ? children(q.data) : !q.error && <p className="empty" role="status">{t('جارٍ التحميل…', 'Loading…')}</p>}
    </>
  )
}

/**
 * Every change goes through this window: it is the confirmation, it locks while the request runs,
 * and it keeps the text typed when the server refuses.
 */
export function Dialog({ title, action, danger, disabled, onClose, onConfirm, children }: {
  title: string
  /** Leave out for a window that only shows something. */
  action?: string
  danger?: boolean
  disabled?: boolean
  onClose: () => void
  /** Closes the window when it finishes, unless it returns false. */
  onConfirm?: () => Promise<void | false>
  children?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const { busy, error, run } = useAction()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (disabled || !onConfirm) return
          void run(async () => {
            if ((await onConfirm()) !== false) onClose()
          })
        }}
      >
        <div className="dialog-head"><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label={t('إغلاق', 'Close')} disabled={busy} onClick={onClose}><Icon name="close" /></button></div>
        <fieldset disabled={busy}>{children}</fieldset>
        {error && <Notice tone="bad">{error}</Notice>}
        {action && (
          <div className="actions">
            <button type="submit" className={danger ? 'danger' : 'primary'} disabled={busy || disabled}>
              {busy ? t('جارٍ التنفيذ…', 'Working…') : action}
            </button>
            <button type="button" disabled={busy} onClick={onClose}>{t('رجوع', 'Back')}</button>
          </div>
        )}
      </form>
    </dialog>
  )
}

export const Reason = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <Field label={t('السبب', 'Reason')} hint={t('يُحفظ في سجل النشاط.', 'Saved in the activity log.')}>
    <input value={value} onChange={(e) => onChange(e.target.value)} required maxLength={300} />
  </Field>
)

/** The common case: explain, ask for a reason, do it. */
export function ReasonDialog({ title, action, danger, onClose, onConfirm, children }: {
  title: string
  action: string
  danger?: boolean
  onClose: () => void
  onConfirm: (reason: string) => Promise<void>
  children?: ReactNode
}) {
  const [reason, setReason] = useState('')
  return (
    <Dialog title={title} action={action} danger={danger} disabled={!reason.trim()} onClose={onClose} onConfirm={() => onConfirm(reason.trim())}>
      {children}
      <Reason value={reason} onChange={setReason} />
    </Dialog>
  )
}

export function CopyButton({ text, label = t('نسخ', 'Copy'), className }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<'' | 'ok' | 'fail'>('')
  useEffect(() => {
    if (!state) return
    const timer = setTimeout(() => setState(''), 2500)
    return () => clearTimeout(timer)
  }, [state])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState('ok')
    } catch {
      // A page opened from a file may not be given the clipboard; the old way still works there.
      const box = Object.assign(document.createElement('textarea'), { value: text })
      ;(document.querySelector('dialog[open]') ?? document.body).append(box)
      box.select()
      const ok = document.execCommand('copy')
      box.remove()
      setState(ok ? 'ok' : 'fail')
    }
  }
  return (
    <button type="button" className={className} onClick={() => void copy()}>
      <Icon name={state === 'ok' ? 'check' : 'copy'} size={18} />
      {state === 'ok' ? t('تم النسخ', 'Copied') : state === 'fail' ? t('تعذّر النسخ، حدّده يدوياً', 'Copy failed, select it by hand') : label}
    </button>
  )
}

export const More = ({ left, onClick }: { left: number; onClick: () => void }) =>
  left > 0 ? <button className="more" onClick={onClick}>{t(`عرض المزيد (${left})`, `Show more (${left})`)}</button> : null

export function download(name: string, parts: BlobPart[], type: string) {
  const url = URL.createObjectURL(new Blob(parts, { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
