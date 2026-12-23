import { int, list, plural, pp, rate, EPS } from './format'
import { baseKey, labelKey, storeKey } from './names'
import { stoppedStores, uniq, weeksOf } from './metrics'
import { qWeeks, reconcile, similarProducts } from './quality'
import type { Dataset, Settings } from './types'

export type Level = 'fail' | 'warn' | 'info' | 'pass'
export interface Check { id: string; area: 'Platform rates' | 'Feedback records' | 'Totals' | 'Quality workbook' | 'Upload'; level: Level; title: string; detail: string; rows?: Record<string, string | number>[] }
const PHONE = /(?:\+?44|\b0)[\s-]?\d(?:[\s-]?\d){8,9}\b/, MAIL = /[\w.+-]+@[\w-]+\.\w{2,}/

export function runChecks(d: Dataset, set: Settings, year: number, week: number, cmp: number | null): Check[] {
  const out: Check[] = [], add = (c: Check) => out.push(c)
  const P = d.platform.filter(r => r.y === year), F = d.feedback.filter(r => r.y === year), sel = (w: number) => w === week || w === cmp
  const ref = (r: { w: number; row: number; file: string }) => ({ Week: r.w, 'Excel row': r.row, File: r.file })

  // Totals
  const ytd = F.filter(r => r.w <= week), W = F.filter(r => r.w === week)
  const byWeek = weeksOf(ytd, year).map(w => ytd.filter(r => r.w === w).length).reduce((a, b) => a + b, 0)
  const lab = (rows: typeof F, k: 'r' | 'x') => rows.filter(r => r[k]).length
  if (F.length) {
    const okW = lab(W, 'x') === W.length && lab(W, 'r') === W.length
    add({ id: 'week', area: 'Totals', level: okW ? 'pass' : 'warn', title: `Week ${week} outcomes and reasons add up to ${int(W.length)}`, detail: `${int(lab(W, 'x'))} records have an outcome and ${int(lab(W, 'r'))} have a reason.` })
    add({ id: 'ytd', area: 'Totals', level: byWeek === ytd.length ? 'pass' : 'fail', title: `Weekly counts add up to the YTD total of ${int(ytd.length)}`, detail: `Sum of Weeks 1–${week}: ${int(byWeek)}.` })
    const have = weeksOf(F, year), gaps = Array.from({ length: have[have.length - 1] ?? 0 }, (_, i) => i + 1).filter(w => !have.includes(w))
    add({ id: 'gaps', area: 'Totals', level: gaps.length ? 'warn' : 'pass', title: gaps.length ? `No feedback records for ${plural(gaps.length, 'week')}` : `Feedback records exist for every week from 1 to ${have[have.length - 1]}`, detail: gaps.length ? `Missing: Week ${gaps.join(', ')}. YTD totals exclude them.` : 'No gaps in the weekly trend.' })
  }

  // Platform
  const pw = weeksOf(P, year)
  if (!pw.includes(week)) add({ id: 'pmissing', area: 'Platform rates', level: 'fail', title: `No platform rates for Week ${week}`, detail: pw.length ? `The latest rates loaded are for Week ${pw[pw.length - 1]}. Upload Week ${week} rows in Columns A–E to fill the platform section.` : 'No platform rates have been uploaded for this year.' })
  else add({ id: 'pmissing', area: 'Platform rates', level: 'pass', title: `Platform rates loaded for Week ${week}`, detail: `${uniq(P.filter(r => r.w === week).map(r => storeKey(r.p, set))).length} platforms.` })
  if (P.length) {
    const bad = P.filter(r => r.c != null && r.v != null && r.d != null && Math.abs(r.d - (r.c - r.v)) > 0.00005)
    add({ id: 'pdiff', area: 'Platform rates', level: bad.length ? 'warn' : 'pass', title: bad.length ? `${plural(bad.length, 'Difference value')} do not equal Current minus Previous` : 'Every Difference equals Current minus Previous', detail: bad.length ? 'The dashboard shows the calculated difference.' : `${int(P.length)} rows checked.`, rows: bad.map(r => ({ Platform: r.p, Current: rate(r.c), Previous: rate(r.v), 'In file': pp(r.d), Calculated: pp(r.c! - r.v!), ...ref(r) })) })
    const miss = P.filter(r => r.c == null || r.v == null)
    if (miss.length) add({ id: 'pblank', area: 'Platform rates', level: 'warn', title: `${plural(miss.length, 'platform row')} with a missing rate`, detail: 'Shown as Data Not Available.', rows: miss.map(r => ({ Platform: r.p, Current: rate(r.c), Previous: rate(r.v), ...ref(r) })) })
    const g = new Map<string, typeof P>(), cur = new Map<string, number>()
    for (const r of P) { const k = r.w + '|' + storeKey(r.p, set); g.set(k, [...(g.get(k) ?? []), r]); if (r.c != null && !cur.has(k)) cur.set(k, r.c) }
    const dup = [...g.values()].filter(a => a.length > 1), conf = dup.filter(a => a.some(r => r.c !== a[0].c || r.v !== a[0].v)), extra = dup.reduce((a, b) => a + b.length - 1, 0)
    add({ id: 'pdup', area: 'Platform rates', level: extra ? 'info' : 'pass', title: extra ? `${plural(extra, 'repeated platform row')}` : 'No repeated platform rows', detail: extra ? 'Each platform is shown once per week. The Source rows column shows how often it appears.' : 'Each platform appears once per week.', rows: dup.flatMap(a => a.map(r => ({ Platform: r.p, Current: rate(r.c), Previous: rate(r.v), ...ref(r) }))) })
    if (conf.length) add({ id: 'pconf', area: 'Platform rates', level: 'warn', title: `${plural(conf.length, 'repeated platform')} with different values`, detail: 'The first row in the file is shown. Correct the source and upload it again.', rows: conf.flatMap(a => a.map(r => ({ Platform: r.p, Current: rate(r.c), Previous: rate(r.v), ...ref(r) }))) })
    const carry = [...g.values()].map(a => a[0]).filter(r => { const c = cur.get(r.w - 1 + '|' + storeKey(r.p, set)); return c != null && r.v != null && Math.abs(c - r.v) > EPS })
    add({ id: 'pcarry', area: 'Platform rates', level: carry.length ? 'warn' : 'pass', title: carry.length ? `${plural(carry.length, 'Previous value')} differ from the prior week's Current value` : "Previous values match the prior week's Current values", detail: 'Checks that each week follows on from the one before.', rows: carry.map(r => ({ Platform: r.p, Previous: rate(r.v), 'Prior week Current': rate(cur.get(r.w - 1 + '|' + storeKey(r.p, set))), ...ref(r) })) })
    const odd = P.filter(r => (r.c ?? 0) > 0.05)
    if (odd.length) add({ id: 'podd', area: 'Platform rates', level: 'warn', title: `${plural(odd.length, 'rate')} above 5%`, detail: 'Unusually high. Check for typing errors or very low order volumes.', rows: odd.map(r => ({ Platform: r.p, Current: rate(r.c), Previous: rate(r.v), ...ref(r) })) })
  }

  // Feedback
  if (F.length) {
    const miss = F.filter(r => !r.o || !r.s || !r.r || !r.x)
    add({ id: 'fblank', area: 'Feedback records', level: miss.length ? 'warn' : 'pass', title: miss.length ? `${plural(miss.length, 'record')} with a missing value` : 'No missing order, store, reason or outcome', detail: miss.length ? 'Blank reasons and outcomes are counted as "(blank)".' : `${int(F.length)} records checked.`, rows: miss.map(r => ({ 'Order#': r.o, Store: r.s, Reason: r.r, Outcome: r.x, ...ref(r) })) })
    const full = new Map<string, typeof F>(), ord = new Map<string, typeof F>()
    for (const r of F) { const k = [r.w, r.o, r.s, r.f, r.r, r.x].join('\u0001'); if (!full.has(k)) full.set(k, []); full.get(k)!.push(r); if (r.o) { if (!ord.has(r.o)) ord.set(r.o, []); ord.get(r.o)!.push(r) } }
    const ex = [...full.values()].filter(a => a.length > 1), exN = ex.reduce((a, b) => a + b.length - 1, 0), inSel = ex.filter(a => sel(a[0].w)).reduce((a, b) => a + b.length - 1, 0)
    add({ id: 'fdup', area: 'Feedback records', level: exN ? 'warn' : 'pass', title: exN ? `${plural(exN, 'exact repeat row')}` : 'No exact repeat rows', detail: exN ? `Same week, order, store, comment, reason and outcome. They stay in all totals. ${inSel ? `${inSel} in the selected weeks.` : 'None in the selected weeks.'}` : '', rows: ex.flatMap(a => a.map(r => ({ 'Order#': r.o, Store: r.s, Feedback: r.f, Reason: r.r, ...ref(r) }))) })
    const od = [...ord.values()].filter(a => a.length > 1)
    add({ id: 'ford', area: 'Feedback records', level: od.length ? 'info' : 'pass', title: od.length ? `${plural(od.length, 'order number')} appear more than once` : 'Every order number is unique', detail: od.length ? 'One order can have several comments, so record counts are not customer counts.' : '', rows: od.flatMap(a => a.map(r => ({ 'Order#': r.o, Store: r.s, Reason: r.r, Outcome: r.x, ...ref(r) }))) })
    const mal = F.filter(r => r.o && !/^\d{18}$/.test(r.o)), num = F.filter(r => r.num)
    if (mal.length) add({ id: 'fmal', area: 'Feedback records', level: 'info', title: `${plural(mal.length, 'order number')} not 18 digits`, detail: 'Kept exactly as they appear in the file.', rows: mal.map(r => ({ 'Order#': r.o, Store: r.s, ...ref(r) })) })
    if (num.length) add({ id: 'fnum', area: 'Feedback records', level: 'warn', title: `${plural(num.length, 'order number')} stored as a number`, detail: 'Excel keeps only 15 digits of a number, so the last digits may be wrong. Format the Order# column as Text before pasting.', rows: num.map(r => ({ 'Order#': r.o, Store: r.s, ...ref(r) })) })
    const vr = variants(F.flatMap(r => [r.r, r.x]).filter(Boolean))
    if (vr.length) add({ id: 'fvar', area: 'Feedback records', level: 'info', title: `${plural(vr.length, 'label')} spelled in more than one way`, detail: 'Shown separately as in the source. Turn on "Group spelling variants" to combine them on screen.', rows: vr.map(v => ({ Spellings: v.join('  |  ') })) })
    const dash = F.filter(r => /^[-–.]?$/.test(r.f)); if (dash.length) add({ id: 'fdash', area: 'Feedback records', level: 'info', title: `${plural(dash.length, 'record')} without a comment`, detail: `${int(dash.filter(r => r.w === week).length)} in Week ${week}.` })
    const pii = F.filter(r => PHONE.test(r.f) || MAIL.test(r.f))
    if (pii.length) add({ id: 'fpii', area: 'Feedback records', level: 'warn', title: `${plural(pii.length, 'comment')} may contain a phone number or email address`, detail: 'Check these before sharing record exports outside the team.', rows: pii.map(r => ({ 'Order#': r.o, Store: r.s, ...ref(r) })) })
    const stop = stoppedStores(d, year, week)
    if (stop.length) add({ id: 'fstop', area: 'Feedback records', level: 'warn', title: `${plural(stop.length, 'store')} stopped appearing in the records`, detail: `${list(stop.map(s => s.store), 8)}. Later totals may reflect missing coverage rather than improvement.`, rows: stop.map(s => ({ Store: s.store, 'Last week with records': s.last, 'Records that week': s.lastWeek, 'Records YTD': s.total })) })
    const pk = new Set(d.platform.map(r => storeKey(r.p, set))), un = uniq(F.map(r => r.s)).filter(s => s && !pk.has(storeKey(s, set)))
    if (P.length) add({ id: 'fmap', area: 'Feedback records', level: un.length ? 'info' : 'pass', title: un.length ? `${plural(un.length, 'store')} not linked to a platform` : 'Every store is linked to a platform', detail: un.length ? 'Link them below so the store filter works across both sections.' : '', rows: un.map(s => ({ Store: s, Records: F.filter(r => r.s === s).length })) })
  }

  // Quality workbook
  const qw = qWeeks(d, year)
  if (!qw.length) add({ id: 'qnone', area: 'Quality workbook', level: 'fail', title: 'No quality issue workbook uploaded', detail: `Page 2 needs a workbook with product rows for Week ${cmp ?? '–'} and Week ${week}.` })
  for (const w of qw) {
    const r = reconcile(d, year, w)
    add({ id: 'q' + w, area: 'Quality workbook', level: r.pivot == null || r.diff ? 'warn' : 'pass', title: r.pivot == null ? `Week ${w}: no pivot total to compare` : r.diff ? `Week ${w}: pivot shows ${int(r.pivot)}, data sheet has ${int(r.raw)}` : `Week ${w}: pivot and data sheet agree at ${int(r.raw)}`, detail: `The feedback report has ${int(r.feedback)} Quality Issue records for this week.`, rows: r.lines.map(l => ({ 'Pivot line': l.label, Pivot: l.pivot, 'Data rows': l.raw })) })
  }
  const Q = d.quality.filter(r => r.y === year), qm = Q.filter(r => !r.s || !r.p), sim = similarProducts(Q)
  if (qm.length) add({ id: 'qblank', area: 'Quality workbook', level: 'warn', title: `${plural(qm.length, 'product row')} with a missing store or product`, detail: 'Counted as "(blank)".', rows: qm.map(r => ({ Store: r.s, Product: r.p, Sheet: r.sheet, ...ref(r) })) })
  if (sim.length) add({ id: 'qsim', area: 'Quality workbook', level: 'info', title: `${plural(sim.length, 'pair')} of similar product names`, detail: 'Possible matches for review. They are counted separately.', rows: sim.map(s => ({ Store: s.store, 'Product A': s.a, 'Product B': s.b })) })

  const rej = d.files.filter(f => f.year === year).flatMap(f => f.rejected.map(r => ({ File: f.name, Sheet: r.sheet, 'Excel row': r.row, Reason: r.why })))
  if (rej.length) add({ id: 'rej', area: 'Upload', level: 'warn', title: `${plural(rej.length, 'row')} could not be read`, detail: 'They are not in any total. Correct them in Excel and upload again.', rows: rej })
  return out
}
export function variants(a: string[]) {
  const m = new Map<string, Set<string>>()
  for (const s of a) { const k = labelKey(s); if (!m.has(k)) m.set(k, new Set()); m.get(k)!.add(s) }
  return [...m.values()].filter(s => s.size > 1).map(s => [...s])
}
export { baseKey }
