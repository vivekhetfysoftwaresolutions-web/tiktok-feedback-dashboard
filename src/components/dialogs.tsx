import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../lib/ctx'
import { exportRows, type Row } from '../lib/exporters'
import { int, plural, when } from '../lib/format'
import { runChecks, type Check, type Level } from '../lib/checks'
import { planUpload } from '../lib/merge'
import { applyQuality, parseWorkbook, type Parsed, type SheetConfig } from '../lib/parse'
import { uniq, years } from '../lib/metrics'
import { baseKey, storeKey } from '../lib/names'
import type { VersionInfo } from '../lib/storage'
import { sectionName, type Section } from '../lib/types'
import { Modal, Notice, toast } from './ui'

const colName = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(39 + i))
const runs = (a: number[]) => { const s = [...a].sort((x, y) => x - y), o: string[] = []; for (let i = 0; i < s.length; i++) { let j = i; while (s[j + 1] === s[j] + 1) j++; o.push(i === j ? `${s[i]}` : `${s[i]}–${s[j]}`); i = j } return o.join(', ') }

export function Upload({ onClose, onApply }: { onClose: () => void; onApply: (p: Parsed, year: number) => Promise<void> }) {
  const { data } = useApp(), [p, setP] = useState<Parsed | null>(null), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [over, setOver] = useState(false), input = useRef<HTMLInputElement>(null)
  const [year, setYear] = useState(years(data)[0] ?? new Date().getFullYear()), [ok, setOk] = useState(false)
  const read = async (file?: File) => {
    if (!file) return; setErr(''); setP(null); setOk(false)
    if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name)) return setErr('Choose an Excel (.xlsx, .xls) or CSV file.')
    setBusy(`Reading ${file.name}…`)
    try { const buf = await file.arrayBuffer(); await new Promise(r => setTimeout(r, 40)); const x = parseWorkbook(buf, file.name); setP(x); if (!x.platform.length && !x.feedback.length && !x.sheets.length) setErr('No matching columns were found. The report needs headings such as Week, Platform, Current and Previous, or Week, Order#, Store, Reason and Outcome.') }
    catch { setErr('This file could not be opened. Save it again as .xlsx, without a password, and retry.') }
    setBusy('')
  }
  const plan = useMemo(() => (p ? planUpload(data, p, year) : []), [p, data, year]), work = plan.filter(l => l.status !== 'same'), shrink = plan.filter(l => l.status === 'changed' && l.after < l.before)
  const set = (i: number, c: Partial<SheetConfig>) => { setOk(false); setP(applyQuality(p!, p!.sheets.map((s, j) => (j === i ? { ...s, ...c, auto: false } : s)))) }
  const secs = uniq(plan.map(l => l.section)) as Section[], hasQ = !!p?.sheets.length
  const cols = (s: SheetConfig) => { const g = p!.grids[s.sheet], n = Math.max(...g.slice(0, 30).map(l => l.length)), h = g[Math.max(0, s.header - 1)] ?? []; return Array.from({ length: Math.min(n, 30) }, (_, i) => ({ i, t: `${colName(i)}${h[i]?.v != null ? `: ${String(h[i]!.v).slice(0, 28)}` : ''}` })).filter(c => g.some(l => l[c.i]?.v != null)) }
  const go = async () => { setBusy('Saving…'); try { await onApply(p!, year); onClose() } catch (e: any) { setErr(e.message ?? 'The data could not be saved. Your existing data is unchanged.') } setBusy('') }
  return <Modal title="Upload weekly data" onClose={onClose} wide>
    <p>Use the weekly feedback report, the quality issue workbook, or both one after the other. Nothing is saved until you confirm.</p>
    <div className={'drop' + (over ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); read(e.dataTransfer.files[0]) }}><b>{p ? p.file : 'Drop an Excel file here'}</b><button className={p ? '' : 'primary'} onClick={() => input.current?.click()}>{p ? 'Choose another file' : 'Choose file'}</button><input id="upload-file" ref={input} type="file" accept=".xlsx,.xlsm,.xls,.csv" hidden onChange={e => { read(e.target.files?.[0]); e.target.value = '' }} /></div>
    {busy && <p className="busy" role="status">{busy}</p>}{err && <Notice title={err} />}
    {p && !busy && <>
      <div className="field inline"><label htmlFor="up-year">Reporting year for this file</label><input id="up-year" type="number" min="2020" max="2100" value={year} onChange={e => { setYear(+e.target.value); setOk(false) }} /></div>
      {hasQ && <><h3>How each sheet is read</h3><p className="muted">Check that the week, store and product columns are right. Change them if a sheet was not recognised.</p><div className="scroll"><table className="map"><thead><tr><th>Sheet</th><th>Contents</th><th>Week</th><th>Heading row</th><th>Store column</th><th>Product column</th></tr></thead><tbody>{p.sheets.map((s, i) => { const c = cols(s), pick = (k: 'store' | 'product') => <select aria-label={`${s.sheet} ${k} column`} value={s[k]} onChange={e => set(i, { [k]: +e.target.value })}><option value={-1}>Choose</option>{c.map(o => <option key={o.i} value={o.i}>{o.t}</option>)}</select>; return <tr key={s.sheet}><td>{s.sheet}</td><td><select aria-label={`${s.sheet} contents`} value={s.kind} onChange={e => set(i, { kind: e.target.value as any })}><option value="data">Product rows</option><option value="pivot">Pivot summary</option><option value="ignore">Not used</option></select></td>
        <td>{s.kind !== 'ignore' && (s.weekCol >= 0 && s.kind === 'data' ? 'From column' : <input aria-label={`${s.sheet} week`} type="number" min="1" max="53" value={s.week ?? ''} onChange={e => set(i, { week: e.target.value ? +e.target.value : null })} />)}</td><td>{s.kind === 'data' && <input aria-label={`${s.sheet} heading row`} type="number" min="0" value={s.header} onChange={e => set(i, { header: Math.max(0, +e.target.value) })} />}</td><td>{s.kind === 'data' && pick('store')}</td><td>{s.kind === 'data' && pick('product')}</td></tr> })}</tbody></table></div></>}
      {plan.length > 0 && <><h3>What will change</h3><div className="scroll"><table><thead><tr><th>Data</th><th>New weeks</th><th>Changed weeks</th><th>Unchanged weeks</th></tr></thead><tbody>{secs.map(s => { const g = (st: string) => plan.filter(l => l.section === s && l.status === st), ch = g('changed'); return <tr key={s}><td>{sectionName[s]}</td><td>{g('new').length ? `Week ${runs(g('new').map(l => l.w))} (${plural(g('new').reduce((a, b) => a + b.after, 0), 'row')})` : '–'}</td><td>{ch.length ? ch.map(l => <div key={l.w}>Week {l.w}: {int(l.before)} → {int(l.after)} rows</div>) : '–'}</td><td>{g('same').length ? runs(g('same').map(l => l.w)) : '–'}</td></tr> })}</tbody></table></div><p className="muted">Weeks in the file replace the same weeks already loaded for {year}. Other weeks stay as they are.</p></>}
      {p.notes.map(n => <Notice key={n} title={n} />)}
      {p.rejected.length > 0 && <Notice title={`${plural(p.rejected.length, 'row')} cannot be read and will be left out`}><ul>{p.rejected.slice(0, 8).map((r, i) => <li key={i}>{r.sheet}{r.row ? `, row ${r.row}` : ''}: {r.why}</li>)}</ul>{p.rejected.length > 8 && <p>The full list appears in Data checks after the upload.</p>}</Notice>}
      {shrink.length > 0 && <Notice title="Some weeks will have fewer rows than now">{shrink.slice(0, 6).map(l => `${sectionName[l.section]}, Week ${l.w}: ${int(l.before)} to ${int(l.after)}`).join('. ')}.<label className="check"><input id="up-ok" type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} />This is correct</label></Notice>}
      {plan.length > 0 && !work.length && <Notice tone="info" title="This file matches the data already loaded, so there is nothing to update." />}
      <div className="row end"><button onClick={onClose}>Cancel</button><button className="primary" disabled={!work.length || (shrink.length > 0 && !ok) || !(year >= 2020 && year <= 2100)} onClick={go}>Update dashboard</button></div></>}
  </Modal>
}

const words: Record<Level, string> = { fail: 'Missing', warn: 'Review', info: 'Note', pass: 'Passed' }
export function Checks({ onClose, versions, onRestore, version }: { onClose: () => void; versions: () => Promise<VersionInfo[]>; onRestore: (id: string) => Promise<void>; version: string | null }) {
  const { data, settings, f, canWrite, saveSettings } = useApp(), list = useMemo(() => runChecks(data, settings, f.year, f.week, f.cmp), [data, settings, f]), [open, setOpen] = useState(''), [vs, setVs] = useState<VersionInfo[] | null>(null)
  const plats = useMemo(() => { const m = new Map<string, string>(); data.platform.forEach(r => m.set(baseKey(r.p), r.p)); return [...m].sort((a, b) => a[1].localeCompare(b[1])) }, [data])
  const loose = useMemo(() => { const k = new Set(plats.map(p => p[0])); return uniq(data.feedback.map(r => r.s)).filter(s => s && !k.has(baseKey(s))).sort() }, [data, plats])
  const count = (l: Level) => list.filter(c => c.level === l).length
  const row = (c: Check) => <li key={c.id} className={c.level}><span className={'tag ' + (c.level === 'pass' ? 'ok' : c.level === 'info' ? 'info' : c.level === 'fail' ? 'bad' : 'warn')}>{words[c.level]}</span><div><b>{c.title}</b>{c.detail && <p>{c.detail}</p>}{!!c.rows?.length && <><button className="link" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? '' : c.id)}>{open === c.id ? 'Hide rows' : 'Show rows'}</button> <button className="link" onClick={() => exportRows('Data check - ' + c.title.replace(/[^\w ]/g, ''), c.rows as Row[], 'xlsx').catch(e => toast(e.message, true))}>Export rows</button></>}
    {open === c.id && <div className="scroll"><table><thead><tr>{Object.keys(c.rows![0]).map(k => <th key={k}>{k}</th>)}</tr></thead><tbody>{c.rows!.slice(0, 50).map((r, i) => <tr key={i}>{Object.values(r).map((v, j) => <td key={j}>{typeof v === 'string' && v.length > 100 ? v.slice(0, 99) + '…' : v}</td>)}</tr>)}</tbody></table>{c.rows!.length > 50 && <p className="muted">Showing 50 of {int(c.rows!.length)}. Export to see all.</p>}</div>}</div></li>
  return <Modal title="Data checks" onClose={onClose} wide><p>{f.year}, Week {f.week}. {count('fail')} missing, {count('warn')} to review, {count('info')} notes, {count('pass')} passed. Source values are never changed.</p>
    {(['Totals', 'Platform rates', 'Feedback records', 'Quality workbook', 'Upload'] as const).map(a => { const g = list.filter(c => c.area === a); return g.length ? <section key={a}><h3>{a}</h3><ul className="checks">{g.map(row)}</ul></section> : null })}
    {plats.length > 0 && loose.length > 0 && <section><h3>Link stores to platforms</h3><p className="muted">This only helps the store filter match both lists. Names and counts do not change.</p><div className="links">{loose.map(s => { const k = baseKey(s); return <label key={s}><span>{s}</span><select value={settings.aliases[k] ?? ''} disabled={!canWrite} onChange={e => { const a = { ...settings.aliases }; if (e.target.value) a[k] = e.target.value; else delete a[k]; saveSettings({ ...settings, aliases: a }) }}><option value="">Not linked</option>{plats.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label> })}</div></section>}
    <section><h3>Upload history</h3>{data.files.length ? <div className="scroll"><table><thead><tr><th>File</th><th>Uploaded</th><th>Year</th><th>Contents</th></tr></thead><tbody>{[...data.files].reverse().slice(0, 12).map((x, i) => <tr key={i}><td>{x.name}</td><td>{when(x.at)}</td><td>{x.year}</td><td>{x.note}</td></tr>)}</tbody></table></div> : <p className="muted">No uploads yet.</p>}
      {canWrite && (vs ? <ul className="versions">{vs.map(v => <li key={v.id}><span>{when(v.at)}, {v.note}</span>{v.id === version ? <span className="tag ok">In use</span> : <button onClick={() => onRestore(v.id).catch(e => toast(e.message, true))}>Restore</button>}</li>)}</ul> : <button onClick={() => versions().then(setVs).catch(e => toast(e.message, true))}>Show saved versions</button>)}</section>
  </Modal>
}

const Step = ({ t, children }: { t: string; children: ReactNode }) => <li><b>{t}</b><div>{children}</div></li>
export function Guide({ onClose, kind }: { onClose: () => void; kind: string }) {
  return <Modal title="How to use this dashboard" onClose={onClose}>
    <h3>Each week</h3><ol className="steps"><Step t="Update the feedback report in Excel">Columns A–E: Week, Platform, Current, Previous, Difference. Columns F–K: Week, Order#, Store, Feedback, Reason, Outcome. Keep the headings. Format Order# as Text.</Step><Step t="Select Upload data and choose the file">You can upload the full year or only the new week.</Step><Step t="Check the preview">It lists new, changed and unchanged weeks. Then select Update dashboard.</Step><Step t="Upload the quality issue workbook">Four sheets: a pivot named “Week 37” and a data sheet named “37 Data” for each week. Data sheets need Store and Product Name.</Step><Step t="Open Data checks">Resolve anything marked Missing or Review before sharing figures.</Step></ol>
    <h3>Reading the figures</h3><ul><li>The dashboard opens on the latest week of feedback records and compares it with the week before.</li><li>Select any bar or outcome to filter the page. Select it again to clear it.</li><li>Rates change in percentage points (pp). 0.20% to 0.25% is +0.05 pp.</li><li>Red means more negative feedback, and green means less.</li><li>“Data Not Available” means the source did not supply a figure. It never means zero.</li></ul>
    <h3>If something is wrong</h3><ul><li>Correct the Excel file and upload it again. That week is replaced, not added twice.</li><li>To undo an upload, open Data checks, then Show saved versions. The last five are kept.</li></ul>
    <h3>Where the data is kept</h3><p>{kind === 'shared' ? 'Data is saved with this page. Everyone you share it with sees the same figures. Only people with edit access can upload.' : kind === 'browser' ? 'Data is saved in this browser on this computer only. Other people and devices will not see it. Clearing browser data removes it, so keep your Excel files.' : 'This browser is blocking storage, so data is lost when the page closes.'}</p>
  </Modal>
}
