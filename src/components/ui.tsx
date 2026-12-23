import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { exportRows, type Row } from '../lib/exporters'
import { int } from '../lib/format'
import type { Insight } from '../lib/insights'

export const toast = (text: string, bad = false) => window.dispatchEvent(new CustomEvent('toast', { detail: { text, bad } }))
export function Toasts() {
  const [t, set] = useState<{ text: string; bad: boolean } | null>(null)
  useEffect(() => { let h = 0; const on = (e: any) => { set(e.detail); clearTimeout(h); h = window.setTimeout(() => set(null), e.detail.bad ? 9000 : 4500) }; addEventListener('toast', on); return () => removeEventListener('toast', on) }, [])
  return <div className="toast-wrap" role="status">{t && <div className={'toast' + (t.bad ? ' bad' : '')}>{t.text}</div>}</div>
}
export const Panel = ({ title, note, children, action, wide }: { title: string; note?: ReactNode; children: ReactNode; action?: ReactNode; wide?: boolean }) =>
  <section className={'panel' + (wide ? ' wide' : '')}><header><div><h3>{title}</h3>{note && <p>{note}</p>}</div>{action}</header>{children}</section>
export const Kpi = ({ label, value, sub, tone, small }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'up' | 'down' | 'flat' | 'warn'; small?: boolean }) =>
  <div className="kpi"><span>{label}</span><strong className={small ? 'small' : ''}>{value}</strong>{sub != null && <em className={tone ?? ''}>{sub}</em>}</div>
/** Red for more negative feedback, green for less, grey for no change. The arrow and sign carry the meaning too. */
export const Delta = ({ n, text }: { n: number | null; text: string }) => <span className={'delta ' + (n == null || Math.abs(n) < 5e-7 ? 'flat' : n > 0 ? 'up' : 'down')}>{n == null ? '' : Math.abs(n) < 5e-7 ? '● ' : n > 0 ? '▲ ' : '▼ '}{text}</span>
export const Notice = ({ tone = 'warn', title, children }: { tone?: 'warn' | 'info'; title: string; children?: ReactNode }) => <div className={'notice ' + tone}><b>{title}</b>{children && <div>{children}</div>}</div>
export const Insights = ({ items }: { items: Insight[] }) => <ul className={'insights n' + items.length}>{items.map((i, k) => <li key={k} className={i.tone}><b>{i.tone === 'up' ? '▲ ' : i.tone === 'down' ? '▼ ' : i.tone === 'warn' ? '! ' : ''}{i.title}</b><span>{i.text}</span></li>)}</ul>

export function ExportButtons({ name, rows }: { name: string; rows: () => Row[] }) {
  const go = (k: 'xlsx' | 'csv') => { const r = rows(); if (!r.length) return toast('There are no rows to export.', true); exportRows(name, r, k).catch(e => toast(e.message, true)) }
  return <div className="exports"><button className="link" onClick={() => go('xlsx')}>Excel</button><button className="link" title="Use Excel to keep 18-digit order numbers intact" onClick={() => go('csv')}>CSV</button></div>
}
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const old = document.activeElement as HTMLElement; ref.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); old?.focus?.() } }, [])
  return <div className="veil" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}><header><h2>{title}</h2><button onClick={onClose}>Close</button></header><div className="modal-body">{children}</div></div></div>
}
export function MultiSelect({ id, label, options, value, onChange }: { id: string; label: string; options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!open) return; const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }, k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }; document.addEventListener('mousedown', f); document.addEventListener('keydown', k); return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', k) } }, [open])
  const shown = options.filter(o => o.label.toLowerCase().includes(q.toLowerCase())), name = value.length === 1 ? options.find(o => o.value === value[0])?.label ?? value[0] : value.length ? `${value.length} selected` : 'All'
  return <div className="field multi" ref={box}><label htmlFor={id}>{label}</label><button id={id} className={value.length ? 'on' : ''} aria-expanded={open} onClick={() => setOpen(!open)}><span>{name}</span></button>
    {open && <div className="menu"><input aria-label={`Search ${label}`} placeholder="Search" value={q} onChange={e => setQ(e.target.value)} autoFocus />
      <div className="menu-list">{shown.map(o => <label key={o.value}><input type="checkbox" checked={value.includes(o.value)} onChange={() => onChange(value.includes(o.value) ? value.filter(v => v !== o.value) : [...value, o.value])} />{o.label}</label>)}{!shown.length && <p>No match</p>}</div>
      <button className="link" onClick={() => onChange([])}>Clear</button></div>}</div>
}
export const Select = ({ id, label, value, onChange, options }: { id: string; label: string; value: string | number; onChange: (v: string) => void; options: { value: string | number; label: string }[] }) =>
  <div className="field"><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
export const Tabs = ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: any) => void; options: [string, string][] }) => <div className="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{t}</button>)}</div>

export interface Col<T> { key: string; label: string; get: (r: T) => string | number | null; show?: (r: T) => ReactNode; num?: boolean; wrap?: boolean }
export function Table<T>({ cols, rows, id, name, search, size = 15, sort, rowKey, exportAs }: { cols: Col<T>[]; rows: T[]; id: string; name: string; search?: string; size?: number; sort?: [string, 1 | -1]; rowKey: (r: T, i: number) => string; exportAs?: (r: T[]) => Row[] }) {
  const [q, setQ] = useState(''), [s, setS] = useState<[string, 1 | -1] | null>(sort ?? null), [page, setPage] = useState(0)
  const view = useMemo(() => {
    const t = q.trim().toLowerCase(); let a = t ? rows.filter(r => cols.some(c => String(c.get(r) ?? '').toLowerCase().includes(t))) : rows
    const c = s && cols.find(x => x.key === s[0])
    if (c) a = [...a].sort((x, y) => { const p = c.get(x), z = c.get(y); if (p == null || z == null) return p == null ? (z == null ? 0 : 1) : -1; return (typeof p === 'number' && typeof z === 'number' ? p - z : String(p).localeCompare(String(z), undefined, { numeric: true })) * s![1] })
    return a
  }, [q, s, rows, cols])
  useEffect(() => setPage(0), [q, rows])
  const pages = Math.max(1, Math.ceil(view.length / size)), p = Math.min(page, pages - 1)
  const out = () => exportAs ? exportAs(view) : view.map(r => Object.fromEntries(cols.map(c => [c.label, c.get(r)])))
  return <div className="table"><div className="table-bar">{search ? <input id={id + '-search'} type="search" aria-label={search} placeholder={search} value={q} onChange={e => setQ(e.target.value)} /> : <span />}<span className="muted">{int(view.length)} {view.length === 1 ? 'row' : 'rows'}</span><ExportButtons name={name} rows={out} /></div>
    <div className="scroll"><table><thead><tr>{cols.map(c => <th key={c.key} className={c.num ? 'num' : ''} aria-sort={s?.[0] === c.key ? (s[1] === 1 ? 'ascending' : 'descending') : undefined}><button onClick={() => setS(s?.[0] === c.key ? [c.key, s[1] === 1 ? -1 : 1] : [c.key, c.num ? -1 : 1])}>{c.label}{s?.[0] === c.key ? (s[1] === 1 ? ' ↑' : ' ↓') : ''}</button></th>)}</tr></thead>
      <tbody>{view.slice(p * size, (p + 1) * size).map((r, i) => <tr key={rowKey(r, i)}>{cols.map(c => <td key={c.key} className={(c.num ? 'num' : '') + (c.wrap ? ' wraps' : '')}>{c.show ? c.show(r) : typeof c.get(r) === 'number' ? int(c.get(r) as number) : c.get(r)}</td>)}</tr>)}{!view.length && <tr><td colSpan={cols.length} className="none">No matching rows</td></tr>}</tbody></table></div>
    {pages > 1 && <div className="pager"><button disabled={!p} onClick={() => setPage(p - 1)}>Previous</button><span>Page {p + 1} of {pages}</span><button disabled={p >= pages - 1} onClick={() => setPage(p + 1)}>Next</button></div>}</div>
}
/** Shows a short preview; the full original text is one click away. */
export function Long({ text, max = 90 }: { text: string; max?: number }) { const [o, set] = useState(false); return text.length <= max ? <>{text}</> : <>{o ? text : text.slice(0, max).trimEnd() + '… '} <button className="link" onClick={() => set(!o)}>{o ? 'Less' : 'Full text'}</button></> }
