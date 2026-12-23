import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { int, pct, signed } from '../lib/format'
import { pareto, type Slice } from '../lib/metrics'

export const C = { blue: '#257de0', navy: '#102a52', soft: '#9dc8f7', red: '#dc3c3d', green: '#138a36', grey: '#8a94a3', grid: '#e4e8ee', ink: '#4a5568' }
/** Colour belongs to the outcome, so filtering never repaints it. */
const outcome: Record<string, string> = { "didn't remove": '#257de0', "didn't respond": '#f47230', 'in talk with cs': '#00b894', 'removed by customer': '#f2a600', 'revised by customer': '#ee7fac', 'in talk with tiktok': '#008a17', 'removed by tiktok': '#6a4ce2' }
export const outcomeColor = (s: string) => outcome[s.toLowerCase().replace(/’/g, "'")] ?? '#8a94a3'
const tick = { fontSize: 12, fill: C.ink }, still = { isAnimationActive: false }

export const Tip = ({ title, rows }: { title: string; rows: [string, ReactNode][] }) => <div className="tip"><b>{title}</b>{rows.map(([a, b]) => <div key={a}><span>{a}</span><strong>{b}</strong></div>)}</div>
const tip = (f: (p: any) => [string, [string, ReactNode][]]) => ({ active, payload }: any) => { if (!active || !payload?.length) return null; const [t, r] = f(payload[0].payload); return <Tip title={t} rows={r} /> }
function useWidth() { const ref = useRef<HTMLDivElement>(null), [w, set] = useState(700); useEffect(() => { const o = new ResizeObserver(e => set(e[0].contentRect.width)); if (ref.current) o.observe(ref.current); return () => o.disconnect() }, []); return [ref, w] as const }
const YName = ({ x, y, payload, w }: any) => { const max = Math.floor(w / 6.6), s = String(payload.value).split('\u0001').pop()!; return <text x={x} y={y} dy={4} textAnchor="end" fontSize={12} fill="#1f2937"><title>{s}</title>{s.length > max ? s.slice(0, max - 1) + '…' : s}</text> }

/** Horizontal bars for one or two series. */
export function HBars<T extends { name: string }>({ data, series, fmt, tipRows, onPick, picked, colorOf, label, order = 26 }: { data: T[]; series: { key: keyof T & string; name: string; color: string }[]; fmt: (n: number, d: T) => string; tipRows: (d: T) => [string, ReactNode][]; onPick?: (d: T) => void; picked?: string[]; colorOf?: (d: T) => string; label: string; order?: number }) {
  const [ref, w] = useWidth(), yw = Math.min(210, Math.max(110, w * 0.3)), two = series.length > 1, wideLabel = data.some(d => fmt(d[series[0].key] as number, d).length > 8)
  return <div ref={ref} role="img" aria-label={label}><ResponsiveContainer width="100%" height={data.length * (two ? 38 : order) + (two ? 56 : 26)}>
    <BarChart data={data} layout="vertical" margin={{ left: 0, right: wideLabel ? 104 : 62, top: 4, bottom: 0 }} barGap={2} barCategoryGap={two ? '20%' : '26%'}>
      <CartesianGrid horizontal={false} stroke={C.grid} /><XAxis type="number" hide domain={[0, 'dataMax']} /><YAxis type="category" dataKey="name" width={yw} tick={<YName w={yw - 8} />} tickLine={false} axisLine={{ stroke: '#c2c8d0' }} interval={0} />
      <Tooltip cursor={{ fill: 'rgba(37,125,224,.07)' }} content={tip(p => [String(p.name).split('\u0001').pop()!, tipRows(p)])} />{two && <Legend verticalAlign="top" align="left" height={28} iconType="square" iconSize={10} formatter={v => <span className="leg">{v}</span>} />}
      {series.map(s => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[0, 4, 4, 0]} maxBarSize={18} {...still} cursor={onPick ? 'pointer' : undefined} onClick={(p: any) => onPick?.(p.payload)}>
        {data.map((d, i) => <Cell key={i} fill={colorOf?.(d) ?? s.color} fillOpacity={picked?.length && !picked.includes(d.name) ? 0.3 : 1} />)}
        <LabelList content={({ x, y, width, height, index }: any) => { const d = data[index]; return d && d[s.key] != null ? <text x={+x + Math.max(0, +width) + 6} y={+y + height / 2} dy={4} fontSize={12} fill="#1f2937">{fmt(d[s.key] as number, d)}</text> : null }} />
      </Bar>)}
    </BarChart></ResponsiveContainer></div>
}
export function Diverging({ data, fmt, onPick }: { data: { name: string; diff: number; key: string }[]; fmt: (n: number) => string; onPick?: (k: string) => void }) {
  const [ref, w] = useWidth(), yw = Math.min(200, Math.max(110, w * 0.3)), hi = Math.max(...data.map(d => d.diff)), lo = Math.min(...data.map(d => d.diff)), m = Math.max(hi, -lo, 1e-9)
  return <div ref={ref} role="img" aria-label="Change by platform"><ResponsiveContainer width="100%" height={data.length * 26 + 20}><BarChart data={data} layout="vertical" margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
    <XAxis type="number" hide domain={[-m * 1.45, m * 1.45]} /><YAxis type="category" dataKey="name" width={yw} tick={<YName w={yw - 8} />} tickLine={false} axisLine={false} interval={0} /><ReferenceLine x={0} stroke="#8a94a3" />
    <Tooltip cursor={{ fill: 'rgba(37,125,224,.07)' }} content={tip(p => [p.name, [['Change', fmt(p.diff)]]])} />
    <Bar dataKey="diff" maxBarSize={16} radius={3} {...still} cursor="pointer" onClick={(p: any) => onPick?.(p.payload.key)}>{data.map((d, i) => <Cell key={i} fill={d.diff > 0 ? C.red : d.diff < 0 ? C.green : C.grey} />)}
      <LabelList content={({ x, y, width, height, index }: any) => { const d = data[index]; if (!d) return null; const a = +x, b = +x + +width, up = d.diff >= 0, tag = d.diff && (d.diff === hi || d.diff === lo); return <text x={up ? Math.max(a, b) + 6 : Math.min(a, b) - 6} y={+y + height / 2} dy={4} textAnchor={up ? 'start' : 'end'} fontSize={12} fontWeight={tag ? 700 : 400} fill="#1f2937">{fmt(d.diff)}</text> }} /></Bar>
  </BarChart></ResponsiveContainer></div>
}
export function Donut({ data, centre, picked, onPick }: { data: Slice[]; centre: string; picked: string[]; onPick: (n: string) => void }) {
  const total = data.reduce((a, b) => a + b.n, 0)
  return <div className="donut"><div className="donut-pic" role="img" aria-label="Outcome distribution"><ResponsiveContainer width="100%" height={230}><PieChart><Pie data={data} dataKey="n" nameKey="name" innerRadius={70} outerRadius={106} startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} {...still} onClick={(p: any) => onPick(p.name)} cursor="pointer">{data.map(d => <Cell key={d.name} fill={outcomeColor(d.name)} fillOpacity={picked.length && !picked.includes(d.name) ? 0.25 : 1} />)}</Pie><Tooltip content={tip(p => [p.name, [['Records', int(p.n)], ['Share', pct(p.n, total)]]])} /></PieChart></ResponsiveContainer><div className="donut-mid"><strong>{int(total)}</strong><span>{centre}</span></div></div>
    <ul>{data.map(d => <li key={d.name}><button aria-pressed={picked.includes(d.name)} onClick={() => onPick(d.name)}><i style={{ background: outcomeColor(d.name) }} /><span>{d.name}</span><b>{int(d.n)}</b><em>{pct(d.n, total, d.n / total < 0.001 ? 2 : 1)}</em></button></li>)}</ul></div>
}
/** Both scales run to the same total, so bar height and the cumulative line can be read together. */
export function Pareto({ data }: { data: Slice[] }) {
  const p = pareto(data), total = data.reduce((a, b) => a + b.n, 0), [ref, w] = useWidth(), few = w < 520
  const k = p.findIndex(x => x.cum >= 80 - 1e-9) + 1
  return <div ref={ref}><p className="find">{k > 0 ? `${k === 1 ? 'One reason accounts' : `${k} reasons account`} for ${p[k - 1].cum.toFixed(1)}% of records: ${p.slice(0, k).map(x => x.name).join(', ')}.` : 'No records.'}</p><div role="img" aria-label="Pareto chart of reasons"><ResponsiveContainer width="100%" height={330}><ComposedChart data={p} margin={{ left: 0, right: 0, top: 18, bottom: 82 }}>
    <CartesianGrid vertical={false} stroke={C.grid} /><XAxis dataKey="name" interval={0} tickLine={false} axisLine={{ stroke: '#c2c8d0' }} tick={({ x, y, payload }: any) => <text x={x} y={y + 8} fontSize={few ? 10 : 11} fill={C.ink} textAnchor="end" transform={`rotate(-38 ${x} ${y + 8})`}>{String(payload.value).length > 20 ? String(payload.value).slice(0, 19) + '…' : payload.value}</text>} />
    <YAxis yAxisId="n" domain={[0, total]} tick={tick} tickLine={false} axisLine={false} width={46} tickFormatter={v => int(Math.round(v))} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1].map(x => x * total)} /><YAxis yAxisId="c" orientation="right" domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} tick={tick} tickLine={false} axisLine={false} width={44} tickFormatter={v => v + '%'} />
    <Tooltip content={tip(x => [x.name, [['Records', int(x.n)], ['Share', pct(x.n, total)], ['Cumulative', x.cum.toFixed(1) + '%']]])} /><Bar yAxisId="n" dataKey="n" fill={C.blue} maxBarSize={24} radius={[4, 4, 0, 0]} {...still}><LabelList dataKey="n" position="top" fontSize={11} fill="#1f2937" formatter={(v: number) => int(v)} /></Bar>
    <Line yAxisId="c" dataKey="cum" stroke={C.navy} strokeWidth={2} dot={{ r: 3.5, fill: C.navy, stroke: '#fff', strokeWidth: 1.5 }} {...still} />
  </ComposedChart></ResponsiveContainer></div><p className="muted key"><i style={{ background: C.blue }} />Records<i className="ln" style={{ background: C.navy }} />Cumulative share</p></div>
}
export function Trend({ data, week, cmp, onPick }: { data: { w: number; n: number }[]; week: number; cmp: number | null; onPick: (w: number) => void }) {
  const avg = data.reduce((a, b) => a + b.n, 0) / (data.length || 1), v = data.map(d => d.n), hi = Math.max(...v), lo = Math.min(...v)
  return <div className="scroll"><div style={{ minWidth: Math.max(300, data.length * 24) }} role="img" aria-label="Feedback records by week"><ResponsiveContainer width="100%" height={300}><BarChart data={data} margin={{ left: 0, right: 8, top: 24, bottom: 14 }}>
    <CartesianGrid vertical={false} stroke={C.grid} /><XAxis dataKey="w" tick={{ ...tick, fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#c2c8d0' }} interval={0} label={{ value: 'Week', position: 'insideBottom', offset: -8, fontSize: 12, fill: C.ink }} /><YAxis tick={tick} tickLine={false} axisLine={false} width={40} />
    <Tooltip cursor={{ fill: 'rgba(37,125,224,.07)' }} content={tip(p => [`Week ${p.w}`, [['Records', int(p.n)], ['Against average', signed(Math.round(p.n - avg))], ...(p.n === hi ? [['Highest week', '']] : p.n === lo ? [['Lowest week', '']] : []) as [string, ReactNode][]]])} />
    <ReferenceLine y={avg} stroke="#4a5568" strokeWidth={1.5} strokeDasharray="6 4" />
    <Bar dataKey="n" radius={[4, 4, 0, 0]} maxBarSize={24} {...still} cursor="pointer" onClick={(p: any) => onPick(p.payload.w)}>{data.map(d => <Cell key={d.w} fill={d.w === week ? C.navy : d.w === cmp ? C.blue : d.n === hi ? C.red : d.n === lo ? C.green : C.soft} />)}<LabelList dataKey="n" position="top" fontSize={10.5} fill="#1f2937" stroke="#fff" strokeWidth={3} style={{ paintOrder: 'stroke' }} /></Bar>
  </BarChart></ResponsiveContainer></div><p className="muted key"><i style={{ background: C.navy }} />Week {week}{cmp != null && <><i style={{ background: C.blue }} />Week {cmp}</>}<i style={{ background: C.red }} />Highest<i style={{ background: C.green }} />Lowest<i className="ln dash" />Average {avg.toFixed(1)}</p></div>
}
