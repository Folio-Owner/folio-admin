import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { fmtMoney } from './format'
import { isRtl, t } from './i18n'
import { Money } from './ui'

/** The chart is drawn at its real size, so text never shrinks on a phone. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(Math.floor(e!.contentRect.width)))
    o.observe(ref.current!)
    return () => o.disconnect()
  }, [])
  return [ref, width] as const
}

/** A round step that gives about four lines. */
function niceStep(range: number) {
  const raw = Math.max(range, 1) / 4, p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!
}

export interface Bar { key: string; label: string; full: string; value: number }

/** Money over time. Time runs in the reading direction: right to left in Arabic. */
export function BarChart({ bars, title }: { bars: Bar[]; title: string }) {
  const [ref, width] = useWidth()
  const [on, setOn] = useState<number | null>(null)
  const rtl = isRtl()
  const H = 250, top = 16, bottom = 28, gutter = 52
  const step = niceStep(Math.max(0, ...bars.map((b) => b.value)) - Math.min(0, ...bars.map((b) => b.value)))
  const hi = Math.max(step, Math.ceil(Math.max(...bars.map((b) => b.value)) / step) * step)
  const lo = Math.min(0, Math.floor(Math.min(...bars.map((b) => b.value)) / step) * step)
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (H - top - bottom)
  const plot = Math.max(0, width - gutter)
  const slot = plot / Math.max(1, bars.length)
  const thick = Math.max(3, Math.min(24, slot * 0.62))
  const center = (i: number) => (rtl ? width - gutter - slot * (i + 0.5) : gutter + slot * (i + 0.5))
  const every = Math.ceil(64 / Math.max(1, slot))
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  const shape = (v: number, x: number) => {
    const a = y(0), b = y(v), r = Math.min(4, Math.abs(a - b), thick / 2), s = v < 0 ? -1 : 1
    return `M${x - thick / 2} ${a}V${b + s * r}Q${x - thick / 2} ${b} ${x - thick / 2 + r} ${b}H${x + thick / 2 - r}Q${x + thick / 2} ${b} ${x + thick / 2} ${b + s * r}V${a}Z`
  }
  const keys = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    setOn((i) => Math.max(0, Math.min(bars.length - 1, (i ?? (d > 0 === !rtl ? -1 : bars.length)) + (rtl ? -d : d))))
  }
  const b = on == null ? null : bars[on]
  return (
    <div className="chart" ref={ref}>
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label={title} tabIndex={0} onKeyDown={keys} onBlur={() => setOn(null)} onPointerLeave={() => setOn(null)}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={rtl ? 0 : gutter} x2={rtl ? width - gutter : width} y1={y(v)} y2={y(v)} className={v === 0 ? 'axis' : 'grid'} />
              <text x={rtl ? width - gutter + 8 : gutter - 8} y={y(v) + 4} direction="ltr" textAnchor={rtl ? 'start' : 'end'}>{fmtMoney(v)}</text>
            </g>
          ))}
          {bars.map((x, i) => (
            <g key={x.key}>
              {x.value !== 0 && <path d={shape(x.value, center(i))} className={on === i ? 'bar on' : 'bar'} />}
              {(bars.length - 1 - i) % every === 0 && <text x={Math.max(rtl ? 32 : gutter, Math.min((rtl ? width - gutter : width) - (rtl ? 0 : 20), center(i)))} y={H - 8} textAnchor="middle">{x.label}</text>}
              <rect x={center(i) - slot / 2} y={0} width={slot} height={H} fill="transparent" onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} />
            </g>
          ))}
        </svg>
      )}
      {b && on != null && (
        <div className="tip" role="status" style={{ left: Math.max(70, Math.min(width - 70, center(on))), top: Math.max(0, Math.min(y(b.value), y(0)) - 58) }}>
          <span>{b.full}</span><b><Money>{fmtMoney(b.value)}</Money></b>
        </div>
      )}
      <AsTable head={[t('المدة', 'Period'), t('الإيراد', 'Revenue')]} rows={[...bars].reverse().filter((x) => x.value !== 0).map((x) => [x.full, <Money key="m">{fmtMoney(x.value)}</Money>])} />
    </div>
  )
}

export const AsTable = ({ head, rows }: { head: string[]; rows: ReactNode[][] }) => (
  <details className="as-table">
    <summary>{t('عرض الأرقام كجدول', 'Show the numbers as a table')}</summary>
    <div><table className="mini"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
  </details>
)

export interface Part { key: string; label: string; value: number; color: string; onClick?: () => void }

/** Parts of a whole. Every part's number stands in the legend, so no color has to be matched to read it. */
export function Donut({ parts, caption }: { parts: Part[]; caption: string }) {
  const [on, setOn] = useState<string | null>(null)
  const sum = parts.reduce((n, p) => n + p.value, 0)
  const R = 62, C = 2 * Math.PI * R
  const shown = parts.filter((p) => p.value > 0)
  let at = 0
  const active = parts.find((p) => p.key === on)
  return (
    <div className="donut">
      <svg viewBox="0 0 160 160" width="168" height="168" role="img" aria-label={`${caption}: ${parts.map((p) => `${p.label} ${p.value}`).join('، ')}`}>
        <circle cx="80" cy="80" r={R} className="donut-track" />
        {shown.map((p) => {
          const len = (p.value / sum) * C, gap = shown.length > 1 ? 3 : 0
          const arc = <circle key={p.key} cx="80" cy="80" r={R} fill="none" stroke={p.color} strokeWidth={on === p.key ? 24 : 20} strokeDasharray={`${Math.max(1, len - gap)} ${C}`} strokeDashoffset={-at} transform="rotate(-90 80 80)" onPointerEnter={() => setOn(p.key)} onPointerLeave={() => setOn(null)} />
          at += len
          return arc
        })}
        <text x="80" y="82" textAnchor="middle" className="donut-n">{active ? active.value : sum}</text>
        <text x="80" y="100" textAnchor="middle">{active ? active.label : caption}</text>
      </svg>
      <ul>
        {parts.map((p) => (
          <li key={p.key} className={on === p.key ? 'on' : ''} onPointerEnter={() => setOn(p.key)} onPointerLeave={() => setOn(null)}>
            <i style={{ background: p.color }} />
            {p.onClick ? <button className="link plain-link" onClick={p.onClick}>{p.label}</button> : <span>{p.label}</span>}
            <b>{p.value}</b><small>{sum ? Math.round((p.value / sum) * 100) : 0}%</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

export const PLAN_COLOR = { permanent: '#5141bb', half_year: '#0aa39a', trial: '#f0a020', month: '#7f9cf5' } as const

/** Amounts side by side on one scale. */
export function PlanBars({ rows }: { rows: { key: string; label: string; value: number; color: string; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="plan-bars">
      {rows.map((r) => (
        <li key={r.key}>
          <span>{r.label}</span><b><Money>{fmtMoney(r.value)}</Money></b>
          <div><i style={{ width: `${Math.max(0, (r.value / max) * 100)}%`, background: r.color }} /></div>
          {r.note && <small>{r.note}</small>}
        </li>
      ))}
    </ul>
  )
}
