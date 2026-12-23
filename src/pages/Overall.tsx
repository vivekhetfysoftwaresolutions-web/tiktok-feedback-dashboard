import { useMemo, useState } from 'react'
import { useApp } from '../lib/ctx'
import { change, int, list, NA, pct, plural, pp, rate, signed, when } from '../lib/format'
import { allWeeks, defaultFilters, labeller, needsAttention, platformLines, previousWeek, selectFeedback, stoppedStores, storeCompare, tally, uniq, weeksOf, years, type PlatformLine, type Slice } from '../lib/metrics'
import { feedbackRows } from '../lib/exporters'
import { overallInsights, platformInsights } from '../lib/insights'
import { storeKey } from '../lib/names'
import { variants } from '../lib/checks'
import { Delta, Insights, Kpi, Long, MultiSelect, Notice, Panel, Select, Table, Tabs } from '../components/ui'
import { C, Diverging, Donut, HBars, Pareto, Trend } from '../components/charts'
import type { FeedbackRow } from '../lib/types'

const flip = (a: string[], v: string) => (a.includes(v) ? a.filter(x => x !== v) : [...a, v])

export function OverallFilters() {
  const { data, settings, f, setF } = useApp(), ws = allWeeks(data, f.year)
  const opts = useMemo(() => {
    const L = labeller(data, f.group), st = new Map<string, string>()
    for (const r of data.platform) st.set(storeKey(r.p, settings), r.p)
    for (const r of data.feedback) st.set(storeKey(r.s, settings), r.s)
    const o = (a: string[]) => uniq(a).sort((x, y) => x.localeCompare(y)).map(v => ({ value: v, label: v }))
    return { stores: [...st].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)), reasons: o(data.feedback.map(r => L(r.r))), outcomes: o(data.feedback.map(r => L(r.x))) }
  }, [data, settings, f.group])
  const pw = weeksOf(data.platform, f.year), tag = (w: number) => `Week ${w}${pw.includes(w) ? '' : ' – no rates'}`
  return <div className="filters">
    <Select id="f-year" label="Year" value={f.year} onChange={v => setF(defaultFilters(data, +v))} options={years(data).map(y => ({ value: y, label: String(y) }))} />
    <Select id="f-week" label="Current week" value={f.week} onChange={v => setF({ week: +v, cmp: previousWeek(ws, +v) })} options={[...ws].reverse().map(w => ({ value: w, label: tag(w) }))} />
    <Select id="f-cmp" label="Previous week" value={f.cmp ?? ''} onChange={v => setF({ cmp: v ? +v : null })} options={[...(f.cmp == null ? [{ value: '', label: 'None' }] : []), ...[...ws].reverse().filter(w => w !== f.week).map(w => ({ value: w, label: tag(w) }))]} />
    <MultiSelect id="f-store" label="Store or platform" options={opts.stores} value={f.stores} onChange={stores => setF({ stores })} />
    <MultiSelect id="f-reason" label="Feedback reason" options={opts.reasons} value={f.reasons} onChange={reasons => setF({ reasons })} />
    <MultiSelect id="f-outcome" label="Outcome" options={opts.outcomes} value={f.outcomes} onChange={outcomes => setF({ outcomes })} />
    <label className="check"><input id="f-group" type="checkbox" checked={f.group} onChange={e => setF({ group: e.target.checked, reasons: [], outcomes: [] })} />Group spelling variants</label>
    <button onClick={() => setF(defaultFilters(data))}>Reset filters</button>
  </div>
}

function Platforms() {
  const { data, settings, f, setF, openUpload, canWrite, saveSettings } = useApp()
  const pw = weeksOf(data.platform, f.year), latest = pw.filter(w => w <= f.week).pop() ?? pw[pw.length - 1], has = pw.includes(f.week)
  const [old, setOld] = useState(false), [all, setAll] = useState(false)
  const week = has ? f.week : latest, cmp = has ? f.cmp : (previousWeek(pw, latest) ?? null), show = has || (old && latest != null)
  const lines = useMemo(() => (show ? platformLines(data, f, settings, week, cmp) : []), [show, data, f, settings, week, cmp])
  const live = lines.filter(l => (l.cur ?? 0) > 0 || (l.prev ?? 0) > 0), vis = all ? lines : live, chg = (all ? lines : lines.filter(l => l.status !== 'Unchanged')).filter(l => l.diff != null).map(l => ({ name: l.name, key: l.key, diff: l.diff! })).sort((a, b) => b.diff - a.diff)
  const pick = (k: string) => setF({ stores: flip(f.stores, k) })
  return <section className="block" id="platforms"><h2>Platform performance: Week {f.cmp ?? '–'} and Week {f.week}</h2>
    {!has && <Notice title={`Data Not Available: no platform rates for Week ${f.week}`}>
      <p>{pw.length ? `The latest rates in the uploaded report are for Week ${latest}. ` : 'No platform rates have been uploaded. '}To fill this section, add the Week {f.week} rows to Columns A–E (Week, Platform, Current, Previous, Difference) and upload the report. Feedback figures on this page are not affected.</p>
      <div className="row">{canWrite && <button className="primary" onClick={openUpload}>Upload platform rates</button>}{latest != null && <button onClick={() => setOld(!old)}>{old ? `Hide Week ${latest}` : `View Week ${latest} instead`}</button>}</div></Notice>}
    {!has && old && <p className="stale">Showing Week {week} against Week {cmp}. These are not Week {f.week} figures.</p>}
    {show && (f.reasons.length > 0 || f.outcomes.length > 0) && <p className="muted">Platform rates are supplied per platform, so the reason and outcome filters do not change them.</p>}
    {show && !lines.length && <Notice tone="info" title="No platform rates for the selected stores" />}
    {show && lines.length > 0 && <>
      <Insights items={platformInsights(data, f, settings, week, cmp)} />
      <div className="row between"><Tabs label="Platforms shown" value={all ? 'all' : 'live'} onChange={v => setAll(v === 'all')} options={[['live', `With a rate above zero (${live.length})`], ['all', `All platforms (${lines.length})`]]} />
        <div className="rule"><label>Review at or above <input id="rule-rate" type="number" min="0" step="0.05" defaultValue={+(settings.rate * 100).toFixed(3)} disabled={!canWrite} onBlur={e => { const v = +e.target.value / 100; if (e.target.value !== '' && v >= 0 && Math.abs(v - settings.rate) > 1e-9) saveSettings({ ...settings, rate: v }) }} />%</label><label>or a rise of <input id="rule-rise" type="number" min="0" step="0.05" defaultValue={+(settings.rise * 100).toFixed(3)} disabled={!canWrite} onBlur={e => { const v = +e.target.value / 100; if (e.target.value !== '' && v >= 0 && Math.abs(v - settings.rise) > 1e-9) saveSettings({ ...settings, rise: v }) }} />pp</label></div></div>
      <div className="grid">
        <Panel title="Platform rates" note={`Week ${cmp ?? '–'} and Week ${week}, highest current rate first. Select a bar to filter.`}>{vis.length ? <HBars label="Platform rates" data={vis} series={[{ key: 'prev', name: `Previous (Week ${cmp ?? '–'})`, color: C.soft }, { key: 'cur', name: `Current (Week ${week})`, color: C.blue }]} fmt={n => rate(n)} onPick={d => pick(d.key)} tipRows={d => [['Previous', rate(d.prev)], ['Current', rate(d.cur)], ['Difference', pp(d.diff)], ['Feedback records', int(d.records)]]} /> : <p className="none">Every platform is at 0.00%.</p>}</Panel>
        <Panel title="Change in rate" note="Percentage points. Red means more negative feedback. Largest rise and fall in bold.">{chg.length ? <Diverging data={chg} fmt={pp} onPick={pick} /> : <p className="none">No platform changed.</p>}</Panel>
      </div>
      <Panel title={`All ${lines.length} platforms`} note="Source rows counts how often a platform appears in the file for this week. Feedback records come from the individual records." wide><Table<PlatformLine> id="platform-table" name={`Platform rates Week ${week}`} rows={lines} search="Search platforms" size={20} rowKey={l => l.key} cols={[
        { key: 'name', label: 'Platform', get: l => l.name, show: l => <>{l.name}{l.conflict && <span className="tag warn">Conflicting rows</span>}</> }, { key: 'prev', label: 'Previous week', num: true, get: l => l.prev, show: l => rate(l.prev) }, { key: 'cur', label: 'Current week', num: true, get: l => l.cur, show: l => rate(l.cur) }, { key: 'diff', label: 'Difference', num: true, get: l => l.diff, show: l => <Delta n={l.diff} text={pp(l.diff)} /> },
        { key: 'src', label: 'Source rows', num: true, get: l => l.sourceRows }, { key: 'rec', label: 'Feedback records', num: true, get: l => l.records }, { key: 'status', label: 'Status', get: l => l.status, show: l => <>{l.status}{needsAttention(l, settings) && <span className="tag warn">Review</span>}</> }]}
        exportAs={r => r.map(l => ({ Year: f.year, Week: week, Platform: l.name, 'Previous %': l.prev == null ? NA : +(l.prev * 100).toFixed(4), 'Current %': l.cur == null ? NA : +(l.cur * 100).toFixed(4), 'Difference (pp)': l.diff == null ? NA : +(l.diff * 100).toFixed(4), 'Source rows': l.sourceRows, 'Feedback records': l.records, Status: l.status }))} /></Panel>
    </>}
  </section>
}

const Reasons = ({ data, total, picked, onPick, label }: { data: Slice[]; total: number; picked: string[]; onPick: (n: string) => void; label: string }) => data.length ? <HBars label={label} data={data} series={[{ key: 'n', name: 'Records', color: C.blue }]} colorOf={d => (d === data[0] ? C.navy : C.blue)} fmt={n => `${int(n)} (${pct(n, total)})`} picked={picked} onPick={d => onPick(d.name)} tipRows={d => [['Records', int(d.n)], ['Share', pct(d.n, total, d.n / total < 0.001 ? 2 : 1)]]} /> : <p className="none">No records match these filters.</p>

export default function Overall() {
  const app = useApp(), { data, settings, f, setF } = app, [scope, setScope] = useState<'cur' | 'cmp' | 'ytd'>('cur')
  const L = useMemo(() => labeller(data, f.group), [data, f.group])
  const m = useMemo(() => {
    const cw = (w: number) => w === f.week, pw = (w: number) => w === f.cmp, yw = (w: number) => w <= f.week, sel = (w: (n: number) => boolean, s?: any) => selectFeedback(data, f, settings, w, s)
    const cur = sel(cw), prev = f.cmp == null ? [] : sel(pw), ytd = sel(yw)
    return { cur, prev, ytd, wo: tally(sel(cw, 'outcomes'), r => L(r.x)), wr: tally(sel(cw, 'reasons'), r => L(r.r)), yo: tally(sel(yw, 'outcomes'), r => L(r.x)), yr: tally(sel(yw, 'reasons'), r => L(r.r)), co: tally(cur, r => L(r.x)), po: tally(prev, r => L(r.x)), yto: tally(ytd, r => L(r.x)), ytr: tally(ytd, r => L(r.r)), ctr: tally(cur, r => L(r.r)), stores: storeCompare(cur, prev) }
  }, [data, f, settings, L])
  const trend = useMemo(() => { const c = new Map<number, number>(); m.ytd.forEach(r => c.set(r.w, (c.get(r.w) ?? 0) + 1)); return weeksOf(data.feedback, f.year).filter(w => w <= f.week).map(w => ({ w, n: c.get(w) ?? 0 })) }, [m, data, f.year, f.week])
  const stop = useMemo(() => stoppedStores(data, f.year, f.week), [data, f.year, f.week]), diff = m.cur.length - m.prev.length, noFb = !weeksOf(data.feedback, f.year).includes(f.week)
  const vars = useMemo(() => variants(data.feedback.flatMap(r => [r.r, r.x]).filter(Boolean)).length, [data]), upd = data.files[data.files.length - 1]
  const n = (a: Slice[], k: string) => a.find(x => x.name.toLowerCase() === k.toLowerCase())?.n ?? 0, sumOf = (a: Slice[], k: string) => a.filter(x => x.name.toLowerCase() === k).reduce((p, x) => p + x.n, 0)
  const okeys = uniq([...m.co, ...m.po].map(x => x.name)), pickO = (v: string) => setF({ outcomes: flip(f.outcomes, v) }), pickR = (v: string) => setF({ reasons: flip(f.reasons, v) })
  const ytdRows = useMemo(() => { let c = 0; return m.ytr.map(x => ({ ...x, cum: ((c += x.n) / m.ytd.length) * 100 })) }, [m])
  const recs = scope === 'cur' ? m.cur : scope === 'cmp' ? m.prev : m.ytd, trendSum = trend.reduce((a, b) => a + b.n, 0)
  return <>
    <div className="page-head"><div><h1>TikTok Negative Feedback – Overall Performance Dashboard</h1><p>Reporting year {f.year}. Current week: {f.week}. Previous week: {f.cmp ?? 'none'}.{upd && ` Last updated ${when(upd.at)}.`}</p></div></div>
    <OverallFilters />
    {noFb && <Notice title={`Data Not Available: no feedback records for Week ${f.week}`}>Platform rates exist for this week, but Columns F–K have no records for it. Counts below show zero because nothing was supplied.</Notice>}
    <section className="block"><h2>Week {f.week}</h2><div className="kpis"><Kpi label="Total feedback" value={int(m.cur.length)} tone={!diff ? 'flat' : diff > 0 ? 'up' : 'down'} sub={f.cmp == null ? 'No previous week' : `${diff > 0 ? '▲' : diff < 0 ? '▼' : '●'} ${signed(diff)} (${change(m.prev.length, m.cur.length)}) from ${int(m.prev.length)}`} />
      {okeys.map(k => <Kpi key={k} label={k} value={int(n(m.co, k))} sub={<>{pct(n(m.co, k), m.cur.length)} of records<br />Week {f.cmp ?? '–'}: {int(n(m.po, k))} ({signed(n(m.co, k) - n(m.po, k))})</>} />)}</div>
      <h2 className="sub">Year to date, Weeks 1–{f.week}</h2><div className="kpis"><Kpi label="Total negative feedback" value={int(m.ytd.length)} sub={`${plural(trend.length, 'week')} of records`} />{["didn't remove", "didn't respond", 'in talk with cs', 'removed by customer', 'revised by customer', 'in talk with tiktok', 'removed by tiktok'].map(k => { const sp = m.yto.filter(x => x.name.toLowerCase() === k), v = sumOf(m.yto, k), name = m.yto.find(x => x.name.toLowerCase() === k)?.name; return name ? <Kpi key={k} label={name} value={int(v)} sub={<>{pct(v, m.ytd.length, v / m.ytd.length < 0.001 ? 2 : 1)} of records{sp.length > 1 && <><br />{sp.length} spellings: {sp.map(x => int(x.n)).join(' + ')}</>}</>} /> : null })}{m.yto.filter(x => !["didn't remove", "didn't respond", 'in talk with cs', 'removed by customer', 'revised by customer', 'in talk with tiktok', 'removed by tiktok'].includes(x.name.toLowerCase())).map(x => <Kpi key={x.name} label={x.name} value={int(x.n)} sub={`${pct(x.n, m.ytd.length)} of records`} />)}</div></section>
    <section className="block"><h2>Management insights</h2><Insights items={overallInsights(data, f, settings)} /></section>
    <Platforms />
    <section className="block"><h2>Weekly feedback counts and issues: Week {f.week}</h2><div className="grid">
      <Panel title="Outcomes" note="Select an outcome to filter the page."><Donut data={m.wo} centre={`Week ${f.week} records`} picked={f.outcomes} onPick={pickO} /></Panel>
      <Panel title="Feedback by store" note={`Week ${f.cmp ?? '–'} and Week ${f.week}`}>{m.stores.length ? <HBars label="Feedback by store" data={m.stores.slice(0, 15)} series={[{ key: 'prev', name: `Week ${f.cmp ?? '–'}`, color: C.soft }, { key: 'cur', name: `Week ${f.week}`, color: C.blue }]} fmt={v => int(v)} onPick={d => setF({ stores: flip(f.stores, storeKey(d.name, settings)) })} tipRows={d => [[`Week ${f.cmp ?? '–'}`, int(d.prev)], [`Week ${f.week}`, int(d.cur)], ['Change', signed(d.cur - d.prev)]]} /> : <p className="none">No records match these filters.</p>}{m.stores.length > 15 && <p className="muted">Showing the top 15 of {m.stores.length} stores.</p>}</Panel>
      <Panel title="Feedback reasons" note="Select a reason to see its records at the bottom of the page."><Reasons label="Weekly reasons" data={m.wr} total={m.wr.reduce((a, b) => a + b.n, 0)} picked={f.reasons} onPick={pickR} /></Panel>
      <Panel title="Which reasons matter most" note="Reasons from highest to lowest, with their running share."><Pareto data={m.ctr} /></Panel></div></section>
    <section className="block"><h2>Year to date: {f.year}, Weeks 1–{f.week}</h2>
      {stop.length > 0 && !f.stores.length && <Notice title="Read the trend with care">{plural(stop.length, 'store')} stopped appearing in the records: {list(stop.map(s => `${s.store} (last in Week ${s.last})`), 8)}. They made up {int(stop.reduce((a, s) => a + s.total, 0))} of {int(data.feedback.filter(r => r.y === f.year && r.w <= f.week).length)} records this year, so the lower totals since then may be missing data.</Notice>}
      <div className="grid"><Panel wide title="Records per week" note="Select a bar to compare that week with the current week." action={<span className={'tag ' + (trendSum === m.ytd.length ? 'ok' : 'warn')}>{trendSum === m.ytd.length ? `Weeks add up to ${int(m.ytd.length)}` : `Weeks add up to ${int(trendSum)}, YTD is ${int(m.ytd.length)}`}</span>}><Trend data={trend} week={f.week} cmp={f.cmp} onPick={w => w !== f.week && setF({ cmp: w })} /></Panel>
        <Panel title="YTD outcomes" note="Outcomes are kept separate, as in the source."><Donut data={m.yo} centre="YTD records" picked={f.outcomes} onPick={pickO} /></Panel>
        <Panel title="Top five reasons"><ol className="top5">{m.ytr.slice(0, 5).map(x => <li key={x.name}><span>{x.name}</span><b>{int(x.n)}</b><em>{pct(x.n, m.ytd.length)}</em></li>)}</ol></Panel>
        <Panel title="YTD reasons" note={vars && !f.group ? <>{plural(vars, 'label')} spelled in more than one way. <button className="link" onClick={() => setF({ group: true, reasons: [], outcomes: [] })}>Group them</button></> : f.group ? 'Spelling variants are grouped on screen. Source records are unchanged.' : undefined}><Reasons label="YTD reasons" data={m.yr} total={m.yr.reduce((a, b) => a + b.n, 0)} picked={f.reasons} onPick={pickR} /></Panel>
        <Panel title="Which reasons matter most this year"><Pareto data={m.ytr} /></Panel>
        <Panel wide title="YTD reason table"><Table<Slice & { cum: number }> id="ytd-reasons" name={`YTD reasons ${f.year} to Week ${f.week}`} size={25} rowKey={r => r.name} rows={ytdRows} cols={[{ key: 'r', label: 'Reason', get: r => r.name }, { key: 'n', label: 'Records', num: true, get: r => r.n }, { key: 's', label: 'Share %', num: true, get: r => +((r.n / m.ytd.length) * 100).toFixed(2), show: r => pct(r.n, m.ytd.length, 2) }, { key: 'c', label: 'Cumulative %', num: true, get: r => +r.cum.toFixed(2), show: r => r.cum.toFixed(2) + '%' }]} /></Panel></div></section>
    <section className="block" id="records"><h2>Feedback records</h2><div className="row"><Tabs label="Records shown" value={scope} onChange={setScope} options={[['cur', `Week ${f.week}`], ...(f.cmp != null ? [['cmp', `Week ${f.cmp}`] as [string, string]] : []), ['ytd', 'Year to date']]} />{(f.reasons.length > 0 || f.outcomes.length > 0 || f.stores.length > 0) && <span className="muted">Filtered by {list([...f.stores.length ? [plural(f.stores.length, 'store')] : [], ...f.reasons, ...f.outcomes])}</span>}</div>
      <Panel title="Original records" note="Text is shown exactly as in the source file. A record is one feedback entry, not one customer." wide><Table<FeedbackRow> id="records-table" name={`Feedback records ${f.year} ${scope === 'ytd' ? `Weeks 1 to ${f.week}` : 'Week ' + (scope === 'cur' ? f.week : f.cmp)}`} rows={recs} search="Search orders, stores or comments" rowKey={r => r.file + r.row} exportAs={feedbackRows} cols={[{ key: 'w', label: 'Week', num: true, get: r => r.w }, { key: 'o', label: 'Order#', get: r => r.o }, { key: 's', label: 'Store', get: r => r.s }, { key: 'f', label: 'Customer feedback', get: r => r.f, wrap: true, show: r => <Long text={r.f} max={140} /> }, { key: 'r', label: 'Reason', get: r => r.r }, { key: 'x', label: 'Outcome', get: r => r.x }, { key: 'row', label: 'Source row', num: true, get: r => r.row }]} /></Panel></section>
  </>
}
