import { createRoot } from 'react-dom/client'
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import './styles.css'
import { Ctx } from './lib/ctx'
import { runChecks } from './lib/checks'
import { reportPdf, saveFile, feedbackRows, exportRows } from './lib/exporters'
import { mergeUpload } from './lib/merge'
import { defaultFilters, selectFeedback, type Filters } from './lib/metrics'
import { defaultQ, type QFilters } from './lib/quality'
import { Conflict, openStore, type Store } from './lib/storage'
import type { Dataset, Settings } from './lib/types'
import { Checks, Guide, Upload } from './components/dialogs'
import { Toasts, toast } from './components/ui'
import Overall from './pages/Overall'
import Quality from './pages/Quality'

type Page = 'overall' | 'quality'
const pageOf = (): Page => (location.hash === '#quality' ? 'quality' : 'overall')

class Guard extends Component<{ children: ReactNode }, { e: Error | null }> { state = { e: null as Error | null }; static getDerivedStateFromError(e: Error) { return { e } } render() { return this.state.e ? <div className="empty"><h2>This page could not be drawn</h2><p>{this.state.e.message}</p><p>Your data is safe. Reload the page, or restore an earlier version in Data checks.</p></div> : this.props.children } }

function App({ boot }: { boot: any }) {
  const [store, setStore] = useState<Store | null>(null), [db, setDb] = useState<{ data: Dataset; settings: Settings; version: string | null } | null>(null), [err, setErr] = useState('')
  const [page, setPage] = useState<Page>(pageOf), [f, setF0] = useState<Filters | null>(null), [q, setQ0] = useState<QFilters | null>(null), [dlg, setDlg] = useState<'' | 'upload' | 'checks' | 'guide'>(''), [menu, setMenu] = useState(false), [busy, setBusy] = useState(false)
  const ver = useRef<string | null>(null), st = useRef<any>({})
  const take = useCallback((x: { data: Dataset; settings: Settings; version: string | null }, keep: any = {}) => { ver.current = x.version; setDb(x); setF0(keep.f && x.data.feedback.some(r => r.y === keep.f.year && r.w === keep.f.week) ? keep.f : defaultFilters(x.data)); setQ0(keep.q && x.data.quality.some(r => r.w === keep.q.b) ? keep.q : defaultQ(x.data)) }, [])
  useEffect(() => { let off = false; (async () => { try { const s = await openStore(); if (off) return; setStore(s); take(await s.load(), boot); s.watch?.(async v => { if (v !== ver.current && v) { ver.current = v; try { take(await s.load(), st.current); toast('New data was uploaded, and the dashboard has been updated.') } catch { toast('New data is available. Reload the page to see it.', true) } } }) } catch (e: any) { setErr(e?.message ?? 'The saved data could not be loaded.') } })(); return () => { off = true } }, [])
  useEffect(() => { const h = () => { setPage(pageOf()); scrollTo(0, 0) }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h) }, [])
  useEffect(() => { if (f && q) { st.current = { f, q }; (window as any).claude?.hot?.snapshot?.(() => st.current) } }, [f, q])
  useEffect(() => { if (!menu) return; const c = () => setMenu(false); setTimeout(() => document.addEventListener('click', c, { once: true })); return () => document.removeEventListener('click', c) }, [menu])
  const checks = useMemo(() => (db && f ? runChecks(db.data, db.settings, f.year, f.week, f.cmp) : []), [db, f]), open = checks.filter(c => c.level === 'fail' || c.level === 'warn').length
  if (err) return <div className="empty"><h2>The dashboard could not load its data</h2><p>{err}</p><button className="primary" onClick={() => location.reload()}>Try again</button></div>
  if (!db || !store || !f || !q) return <div className="empty"><h2>TikTok Negative Feedback Dashboard</h2><p role="status">Loading saved data…</p></div>
  const has = db.data.feedback.length + db.data.platform.length + db.data.quality.length + db.data.pivots.length > 0, hasReport = db.data.feedback.length + db.data.platform.length > 0
  const reload = async () => take(await store.load(), {})
  const apply = async (p: any, year: number) => { const next = mergeUpload(db.data, p, year); try { const id = await store.save(next, p.file, ver.current); ver.current = id; take({ ...db, data: next, version: id }); toast(`${p.file} has been added.`) } catch (e) { if (e instanceof Conflict) await reload(); throw e } }
  const saveSettings = (s: Settings) => { const old = db; setDb({ ...db, settings: s }); store.saveSettings(s).catch(() => { setDb(old); toast('This setting could not be saved. You may not have edit access.', true) }) }
  const pdf = async () => { setBusy(true); await new Promise(r => setTimeout(r, 30)); try { await saveFile(`TikTok feedback report ${f.year} Week ${f.week}.pdf`, reportPdf(db.data, f, q, db.settings, checks)) } catch (e: any) { toast(e.message, true) } setBusy(false) }
  const recs = (kind: 'xlsx' | 'csv', all: boolean) => { const r = selectFeedback(db.data, f, db.settings, w => (all ? w <= f.week : w === f.week)); if (!r.length) return toast('There are no records to export.', true); exportRows(`Feedback records ${f.year} ${all ? `Weeks 1 to ${f.week}` : `Week ${f.week}`}`, feedbackRows(r), kind).catch(e => toast(e.message, true)) }
  return <Ctx.Provider value={{ data: db.data, settings: db.settings, f, setF: p => setF0({ ...f, ...p }), q, setQ: p => setQ0({ ...q, ...p }), canWrite: store.canWrite, openUpload: () => setDlg('upload'), openChecks: () => setDlg('checks'), saveSettings }}>
    <header className="top"><div className="bar"><b className="brand">Rex Brown</b><nav aria-label="Pages"><a href="#overall" aria-current={page === 'overall' ? 'page' : undefined}>Overall feedback</a><a href="#quality" aria-current={page === 'quality' ? 'page' : undefined}>Quality issues</a></nav>
      <div className="acts"><button onClick={() => setDlg('guide')}>Guide</button>{has && <button onClick={() => setDlg('checks')}>Data checks{open > 0 && <span className="count" aria-label={`${open} open`}>{open}</span>}</button>}
        {hasReport && <div className="drop-menu"><button aria-expanded={menu} disabled={busy} onClick={() => setMenu(!menu)}>{busy ? 'Preparing…' : 'Export'}</button>{menu && <div className="menu right"><button onClick={pdf}>Management report (PDF)</button><button onClick={() => recs('xlsx', false)}>Week {f.week} records (Excel)</button><button onClick={() => recs('csv', false)}>Week {f.week} records (CSV)</button><button onClick={() => recs('xlsx', true)}>YTD records (Excel)</button></div>}</div>}
        {store.canWrite && <button className="primary" onClick={() => setDlg('upload')}>Upload data</button>}</div></div></header>
    {store.kind === 'memory' && <div className="strip">This browser is blocking storage. Uploaded data will be lost when you close the page.</div>}
    <main><Guard key={page + ver.current}>{page === 'quality' ? <Quality /> : hasReport ? <Overall /> : <div className="empty"><h2>Upload the TikTok Negative Feedback report to begin</h2><p>Use the weekly Excel report with platform rates in Columns A–E and feedback records in Columns F–K. The dashboard finds the available weeks by itself.</p>{store.canWrite ? <button className="primary" onClick={() => setDlg('upload')}>Upload data</button> : <p>Ask an editor of this dashboard to upload it.</p>}</div>}</Guard></main>
    {dlg === 'upload' && <Upload onClose={() => setDlg('')} onApply={apply} />}{dlg === 'guide' && <Guide onClose={() => setDlg('')} kind={store.kind} />}
    {dlg === 'checks' && <Checks onClose={() => setDlg('')} version={ver.current} versions={() => store.versions()} onRestore={async id => { await store.restore(id); await reload(); toast('The earlier version has been restored.'); setDlg('') }} />}
    <Toasts />
  </Ctx.Provider>
}
const start = (d: any) => createRoot(document.getElementById('root')!).render(<App boot={d ?? {}} />)
const hot = (window as any).claude?.hot
if (hot?.ready) hot.ready(start); else start(hot?.data)
