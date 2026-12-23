import * as XLSX from '@e965/xlsx'
import { Pdf } from './pdf'
import { int, NA, pct, pp, rate, signed, change, when } from './format'
import { labeller, platformLines, selectFeedback, storeCompare, tally, weeksOf, type Filters } from './metrics'
import { overallInsights, platformInsights, qualityInsights, type Insight } from './insights'
import { productLines, qStores, qWeeks, reconcile, type QFilters } from './quality'
import type { Check } from './checks'
import type { Dataset, FeedbackRow, Settings } from './types'

export type Row = Record<string, string | number | null>
export async function saveFile(filename: string, data: Blob) {
  const claude = (window as any).claude
  if (claude?.use) {
    const dl = await claude.use('downloads')
    if (!dl) throw new Error('Downloads are not available in this view. Open the dashboard in a browser while signed in.')
    try { await dl.save({ filename, data }) } catch (e: any) { if (e?.code === 'declined') return; throw new Error(e?.message ?? 'The file could not be saved.') }
    return
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
/** One sheet, text ids kept as text, sensible column widths. */
export function toXlsx(rows: Row[], sheet = 'Data') {
  const ws = XLSX.utils.json_to_sheet(rows), keys = Object.keys(rows[0] ?? { Note: '' })
  ws['!cols'] = keys.map(k => ({ wch: Math.min(70, Math.max(k.length + 2, ...rows.slice(0, 300).map(r => String(r[k] ?? '').length + 1))) }))
  if (rows.length) ws['!autofilter'] = { ref: ws['!ref']! }
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, sheet.slice(0, 31))
  return new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })])
}
/** Values that Excel would run as a formula get a leading apostrophe. */
export function toCsv(rows: Row[]) {
  const keys = Object.keys(rows[0] ?? {}), q = (v: unknown) => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+@\t\r]|^-[^\s\d]/.test(s) && s.length > 1) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
  return new Blob(['\ufeff' + [keys.map(q).join(','), ...rows.map(r => keys.map(k => q(r[k])).join(','))].join('\r\n')], { type: 'text/csv' })
}
export const exportRows = (name: string, rows: Row[], kind: 'xlsx' | 'csv') => saveFile(`${name}.${kind}`, kind === 'xlsx' ? toXlsx(rows) : toCsv(rows))
export const feedbackRows = (r: FeedbackRow[]): Row[] => r.map(x => ({ Year: x.y, Week: x.w, 'Order#': x.o, Store: x.s, Feedback: x.f, Reason: x.r, Outcome: x.x, 'Source file': x.file, 'Source row': x.row }))

/** The PDF fonts cover Western European text only; anything else is shown as "?". */
const safe = (s: unknown) => String(s).replace(/−/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\xa0-\xff\n]/g, '?')
const NAVY: [number, number, number] = [16, 42, 82], BLUE: [number, number, number] = [37, 125, 224]

export function reportPdf(d: Dataset, f: Filters, q: QFilters, set: Settings, checks: Check[]) {
  const doc = new Pdf(), M = 14, L = labeller(d, f.group), W = 210 - 2 * M, GREY: [number, number, number] = [90, 90, 90]
  let y = 18
  const room = (h: number) => { if (y + h > 280) { doc.addPage(); y = 18 } }
  const para = (t: string) => { const l = doc.wrap(safe(t), W, 9.5); room(l.length * 4.5); l.forEach((x, i) => doc.text(x, M, y + i * 4.5, 9.5, GREY)); y += l.length * 4.5 }
  const title = (t: string, s?: string) => { doc.text(safe(t), M, y, 17, NAVY, true); y += 6; if (s) para(s); y += 2 }
  const head = (t: string) => { room(28); y += 3; doc.text(safe(t), M, y, 12, NAVY, true); y += 3 }
  const note = (t: string) => { y += 3; para(t) }
  const table = (h: string[], b: (string | number)[][], right: number[] = []) => { y = doc.table(h.map(safe), b.map(r => r.map(safe)), { x: M, y, w: W, right, navy: NAVY }) + 5 }
  const say = (a: Insight[]) => table(['Insight', 'Detail'], a.map(i => [i.title, i.text]))
  const cur = selectFeedback(d, f, set, w => w === f.week), prev = f.cmp == null ? [] : selectFeedback(d, f, set, w => w === f.cmp), ytd = selectFeedback(d, f, set, w => w <= f.week)
  const filt = [f.stores.length && `${f.stores.length} store(s)`, f.reasons.length && 'reasons: ' + f.reasons.join(', '), f.outcomes.length && 'outcomes: ' + f.outcomes.join(', ')].filter(Boolean).join('; ')

  title('TikTok Negative Feedback - Overall Performance', `Week ${f.week}, ${f.year}${f.cmp ? `, compared with Week ${f.cmp}` : ''}. Created ${when(new Date().toISOString())}.${filt ? ` Filters: ${filt}.` : ''}`)
  head('Weekly totals')
  const cmpT = (by: (r: FeedbackRow) => string) => { const a = tally(cur, by), b = tally(prev, by), names = [...new Set([...a, ...b].map(x => x.name))]; return names.map(n => { const c = a.find(x => x.name === n)?.n ?? 0, p = b.find(x => x.name === n)?.n ?? 0; return [n, p, c, signed(c - p), pct(c, cur.length)] }) }
  const cols = [`Week ${f.cmp ?? '-'}`, `Week ${f.week}`, 'Change', `Share of Week ${f.week}`]
  table(['Outcome', ...cols], [['Total feedback', prev.length, cur.length, `${signed(cur.length - prev.length)} (${change(prev.length, cur.length)})`, cur.length ? '100%' : '-'], ...cmpT(r => L(r.x))], [1, 2, 3, 4])
  head('Management insights'); say(overallInsights(d, f, set))
  head('Feedback reasons'); table(['Reason', ...cols], cmpT(r => L(r.r)), [1, 2, 3, 4])
  head('Feedback by store'); table(['Store', `Week ${f.cmp ?? '-'}`, `Week ${f.week}`, 'Change'], storeCompare(cur, prev).map(s => [s.name, s.prev, s.cur, signed(s.cur - s.prev)]), [1, 2, 3])
  head('Platform negative feedback rates')
  const pl = platformLines(d, f, set)
  if (pl.length) { say(platformInsights(d, f, set)); table(['Platform', 'Previous', 'Current', 'Difference', 'Status'], pl.map(p => [p.name, rate(p.prev), rate(p.cur), pp(p.diff), p.status]), [1, 2, 3]) }
  else { const w = weeksOf(d.platform, f.year); note(`${NA} for Week ${f.week}. ${w.length ? `The latest platform rates loaded are for Week ${w[w.length - 1]}.` : 'No platform rates have been uploaded.'}`) }

  doc.addPage(); y = 18; title(`Year to date, Weeks 1-${f.week}`, `${int(ytd.length)} feedback records.`)
  const ws = weeksOf(d.feedback, f.year).filter(w => w <= f.week), n = ws.map(w => ytd.filter(r => r.w === w).length), max = Math.max(1, ...n), bw = W / Math.max(1, ws.length)
  n.forEach((v, i) => { const h = (v / max) * 38, x = M + (i + 0.5) * bw; doc.rect(M + i * bw + bw * 0.15, y + 44 - h, bw * 0.7, h, ws[i] === f.week ? NAVY : BLUE); doc.text(String(v), x, y + 43 - h, 5.5, [70, 70, 70], false, 'center'); doc.text(String(ws[i]), x, y + 47.5, 5.5, [70, 70, 70], false, 'center') })
  y += 51; note('Feedback records per week. The selected week is darker.')
  head('YTD outcomes'); table(['Outcome', 'Records', 'Share'], tally(ytd, r => L(r.x)).map(x => [x.name, int(x.n), pct(x.n, ytd.length)]), [1, 2])
  head('YTD reasons'); table(['Reason', 'Records', 'Share'], tally(ytd, r => L(r.r)).map(x => [x.name, int(x.n), pct(x.n, ytd.length)]), [1, 2])

  doc.addPage(); y = 18; title('TikTok Quality Issue Analysis', qWeeks(d, q.year).length ? `Week ${q.a ?? '-'} and Week ${q.b ?? '-'}, ${q.year}.` : undefined)
  const ql = productLines(d, q)
  if (!qWeeks(d, q.year).length) note(`${NA}. No quality issue workbook has been uploaded, so product and store analysis is not shown.`)
  else {
    const rec = [q.a, q.b].filter((w): w is number => w != null).map(w => reconcile(d, q.year, w))
    head('Source reconciliation (all stores and products)'); table(['Week', 'Reported pivot', 'Data rows', 'Difference', 'Feedback report'], rec.map(r => [r.week, r.pivot ?? NA, r.raw, r.diff == null ? NA : signed(r.diff), r.feedback]), [1, 2, 3, 4])
    head('Insights'); say(qualityInsights(d, q))
    head('Store counts (data rows)'); table(['Store', `Week ${q.a ?? '-'}`, `Week ${q.b ?? '-'}`, 'Change'], qStores(ql).map(s => [s.name, s.a, s.b, signed(s.diff)]), [1, 2, 3])
    head('Top products (data rows)'); table(['Store', 'Product', `Week ${q.a ?? '-'}`, `Week ${q.b ?? '-'}`], ql.slice(0, 25).map(p => [p.store, p.product, p.a, p.b]), [2, 3])
  }
  head('Open data checks'); table(['Check', 'Detail'], checks.filter(c => c.level === 'fail' || c.level === 'warn').map(c => [c.title, c.detail]))
  doc.eachPage((i, of) => doc.text(`Rex Brown - TikTok Negative Feedback - page ${i} of ${of}`, M, 291, 8, [120, 120, 120]))
  return doc.blob()
}
