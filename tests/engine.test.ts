import { describe, expect, it } from 'vitest'
import { parseWorkbook, applyQuality } from '../src/lib/parse'
import { mergeUpload, planUpload } from '../src/lib/merge'
import { defaultSettings, emptyDataset } from '../src/lib/types'
import { defaultFilters, labeller, pareto, platformLines, selectFeedback, tally, stoppedStores, allWeeks, needsAttention, storeCompare } from '../src/lib/metrics'
import { runChecks } from '../src/lib/checks'
import { defaultQ, productLines, qStores, reconcile, similarProducts } from '../src/lib/quality'
import { overallInsights, platformInsights, qualityInsights } from '../src/lib/insights'
import { storeKey } from '../src/lib/names'
import { book, hasReport, qualityBook, report } from './fixtures'

const set = defaultSettings()
const obj = (a: { name: string; n: number }[]) => Object.fromEntries(a.map(x => [x.name, x.n]))
const H = ['Week', 'Platform', 'Current', 'Previous', 'Diffrence', 'Week', 'Order#', 'Store', 'Feedback', 'Reason', 'Outcome']

if (hasReport) describe('source report', () => {
  const p = parseWorkbook(report(), 'report.xlsx'), d = mergeUpload(emptyDataset(), p, 2026)
  const at = (w: number) => ({ ...defaultFilters(d), week: w, cmp: w - 1 })
  const wk = (w: number) => selectFeedback(d, at(w), set, x => x === w), ytd = (w: number) => selectFeedback(d, at(w), set, x => x <= w)
  it('reads every row', () => { expect([p.platform.length, p.feedback.length, p.rejected.length]).toEqual([1412, 7781, 0]) })
  it('opens on the latest week', () => { const f = defaultFilters(d); expect([f.year, f.week, f.cmp]).toEqual([2026, 37, 36]) })
  it('Week 30 outcomes match the PDF', () => expect(obj(tally(wk(30), r => r.x))).toEqual({ "Didn't remove": 118, 'In talk with CS': 34, "Didn't respond": 28, 'Revised by Customer': 2 }))
  it('Week 30 reasons match the PDF', () => expect(obj(tally(wk(30), r => r.r))).toEqual({ 'Quality Issue': 83, 'No Issue Mentioned': 31, 'Disputed Delivery': 15, 'Wrong Feedback': 12, 'Damaged item received': 10, 'Received less quantity': 10, 'Late Delivery - Evri': 9, 'Incorrect item received': 5, 'Courier Service issue': 2, 'Lost in Transit': 2, 'Packaging Issue': 1, 'Returned to us': 1, 'Order Cancellation': 1 }))
  it('YTD to Week 30 matches the PDF', () => {
    expect(ytd(30).length).toBe(7109)
    expect(obj(tally(ytd(30), r => r.x))).toEqual({ "Didn't remove": 5261, "Didn't respond": 1148, 'In talk with CS': 447, 'Removed by Customer': 187, 'Revised by Customer': 59, 'In Talk with Tiktok': 4, 'Removed by TikTok': 3 })
    expect(obj(tally(ytd(30), r => r.r))).toEqual({ 'Quality Issue': 3018, 'No Issue Mentioned': 1043, 'Wrong Feedback': 872, 'Received less quantity': 677, 'Disputed Delivery': 549, 'Damaged item received': 474, 'Courier Service issue': 144, 'Incorrect item received': 116, 'Packaging Issue': 112, 'Pricing Issue': 40, 'Late Delivery - Evri': 30, 'Lost in Transit': 9, 'Wrong feedback': 7, 'Quality issue': 4, 'Address issue': 3, 'Order Cancellation': 3, 'Returned to us': 3, 'Incorrect Item Received': 2, 'Shipping query': 2, 'Late Delivery - Warehouse': 1 })
  })
  it('30 weekly values match the PDF', () => expect(Array.from({ length: 30 }, (_, i) => wk(i + 1).length)).toEqual([61, 141, 146, 192, 190, 315, 265, 365, 419, 472, 315, 192, 245, 224, 248, 214, 158, 240, 167, 233, 206, 180, 292, 254, 192, 245, 225, 281, 250, 182]))
  it('Week 30 platform rates match the PDF', () => {
    const l = platformLines(d, at(30), set), g = (n: string) => { const x = l.find(y => y.name === n)!; return [x.prev, x.cur, +x.diff!.toFixed(4)] }
    expect(l.length).toBe(45)
    expect(g('Henkal Adhesive')).toEqual([0, 0.0227, 0.0227]); expect(g('Tigi')).toEqual([0.0316, 0, -0.0316]); expect(g('Wella')).toEqual([0.0093, 0.0135, 0.0042]); expect(g('Revlon Cosmetic')).toEqual([0.0039, 0.0085, 0.0046]); expect(g('Philips')).toEqual([0.0044, 0.0044, 0])
    expect(l.slice(0, 3).map(x => x.name)).toEqual(['Henkal Adhesive', 'Wella', 'Revlon Cosmetic'])
    expect(l.filter(x => needsAttention(x, set)).length).toBeGreaterThan(3)
  })
  it('Weeks 36 and 37 match the independent count', () => {
    expect([wk(36).length, wk(37).length, ytd(37).length]).toEqual([140, 115, 7781])
    expect(obj(tally(wk(37), r => r.x))).toEqual({ "Didn't remove": 64, 'In talk with CS': 32, "Didn't respond": 10, 'In talk with Tiktok': 6, 'Removed by Customer': 3 })
    const s = storeCompare(wk(37), wk(36)); expect([s[0].name, s[0].prev, s[0].cur]).toEqual(['Philips', 90, 67])
  })
  it('has no platform rates for Week 37 and says so', () => {
    expect(platformLines(d, at(37), set)).toEqual([]); expect(platformInsights(d, at(37), set)).toEqual([])
    expect(runChecks(d, set, 2026, 37, 36).find(c => c.id === 'pmissing')!.level).toBe('fail')
  })
  it('checks find the known issues', () => {
    const c = Object.fromEntries(runChecks(d, set, 2026, 37, 36).map(x => [x.id, x.title]))
    expect(c.pdup).toMatch(/^242 /); expect(c.pconf).toMatch(/^4 /); expect(c.fdup).toMatch(/^62 /); expect(c.ford).toMatch(/^237 /); expect(c.fnum).toMatch(/^1 /)
    expect(stoppedStores(d, 2026, 37).map(s => s.store)).toEqual(expect.arrayContaining(["L'Oreal Paris", "L'Oreal NYX", "L'Oreal Garnier", "L'Oreal MIXA", "L'Oreal Maybelline", 'CeraVe']))
  })
  it('grouping combines spellings without losing records', () => {
    const f = { ...at(37), group: true }, L = labeller(d, true), t = tally(selectFeedback(d, f, set, w => w <= 37), r => L(r.r))
    expect(obj(t)['Quality Issue']).toBe(3338); expect(t.reduce((a, b) => a + b.n, 0)).toBe(7781)
    expect(d.feedback.filter(r => r.r === 'Quality issue').length).toBe(4)
  })
  it('re-uploading the same file changes nothing', () => {
    expect(planUpload(d, p, 2026).every(l => l.status === 'same')).toBe(true)
    expect(mergeUpload(d, p, 2026).feedback.length).toBe(7781)
  })
  it('insights quote the calculated figures', () => { const t = overallInsights(d, at(37), set).map(i => i.title + ' ' + i.text).join('\n'); expect(t).toContain('140 to 115'); expect(t).toContain('−17.9%'); expect(t).toContain('from 50 to 48') })
})

describe('future uploads', () => {
  const w1 = parseWorkbook(book({ Sheet1: [H, [37, 'Philips', 0.004, 0.005, -0.001, 37, '576900000000000001', 'Philips', 'bad', 'Quality Issue', "Didn't remove"], [37, 'Nivea', '0.25%', '0.20%', '0.05%', 37, '576900000000000002', 'TikTok Nivea', '-', 'No Issue Mentioned', 'New Outcome']] }), 'a.xlsx')
  const w2 = parseWorkbook(book({ Report: [['Rex Brown weekly'], [], ['Week', 'Order#', 'Store', 'Customer Feedback', 'Feedback Reason', 'Outcome'], ['Week 38', '576900000000000003', 'Brand New Store', 'x', 'New Reason', "Didn't respond"], ['bad', '1', 'S', 'x', 'r', 'o']] }), 'b.xlsx')
  const d = mergeUpload(mergeUpload(emptyDataset(), w1, 2026), w2, 2026)
  it('reads percentage text and a feedback-only sheet under a title row', () => { expect(w1.platform[1]).toMatchObject({ c: 0.0025, v: 0.002 }); expect(w2.feedback[0]).toMatchObject({ w: 38, r: 'New Reason' }) })
  it('lists unreadable rows instead of dropping them silently', () => expect(w2.rejected).toMatchObject([{ row: 5 }]))
  it('adds the new week and keeps the old one', () => { expect(allWeeks(d, 2026)).toEqual([37, 38]); expect(defaultFilters(d)).toMatchObject({ week: 38, cmp: 37 }); expect(d.platform.length).toBe(2) })
  it('corrected week replaces only that week', () => {
    const fix = parseWorkbook(book({ Sheet1: [H, [null, null, null, null, null, 37, '576900000000000009', 'Philips', 'x', 'Quality Issue', 'In talk with CS']] }), 'c.xlsx')
    expect(planUpload(d, fix, 2026)).toEqual([{ section: 'feedback', w: 37, before: 2, after: 1, status: 'changed' }])
    const n = mergeUpload(d, fix, 2026); expect(n.feedback.length).toBe(2); expect(n.platform.length).toBe(2)
  })
  it('keeps the same week number separate across years', () => { const n = mergeUpload(d, w1, 2027); expect(n.feedback.filter(r => r.w === 37).length).toBe(4); expect(defaultFilters(n)).toMatchObject({ year: 2027, week: 37 }) })
  it('flags a wrong Difference and shows the calculated one', () => {
    const x = mergeUpload(emptyDataset(), parseWorkbook(book({ S: [H, [1, 'A', 0.01, 0.02, 0.05, 1, '1', 'A', 'x', 'r', 'o']] }), 'x'), 2026)
    expect(runChecks(x, set, 2026, 1, null).find(c => c.id === 'pdiff')!.level).toBe('warn'); expect(platformLines(x, defaultFilters(x), set)[0].diff).toBeCloseTo(-0.01)
  })
  it('does not turn missing rates into zero', () => { const x = mergeUpload(emptyDataset(), parseWorkbook(book({ S: [H, [2, 'A', null, 0.02, null, 2, '1', 'A', 'x', 'r', 'o']] }), 'x'), 2026); expect(platformLines(x, defaultFilters(x), set)[0]).toMatchObject({ cur: null, diff: null, status: 'Not comparable' }) })
  it('links names across the two lists', () => { for (const [a, b] of [['TikTok Nivea', 'Nivea'], ['Henkle Adhesive', 'Henkal Adhesive'], ['Pringle', 'Pringles'], ['Urban Decay', "L'Oreal Urban Decay"], ['TikTok Got2B', 'Got2B Store'], ['CeraVe', 'Cerave']]) expect(storeKey(a, set)).toBe(storeKey(b, set)); expect(storeKey('Revlon', set)).not.toBe(storeKey('Revlon Cosmetic', set)) })
  it('pareto ends at 100%', () => expect(pareto([{ name: 'a', n: 3 }, { name: 'b', n: 1 }]).map(x => x.cum)).toEqual([75, 100]))
  it('CSV keeps all 18 digits', () => { const c = parseWorkbook(new TextEncoder().encode(H.slice(5).join() + '\n38,576941066438810266,OPI,x,Quality Issue,o'), 'f.csv'); expect(c.feedback[0].o).toBe('576941066438810266') })
})

describe('quality workbook (layout from the brief, test names)', () => {
  const p = parseWorkbook(qualityBook(), 'q.xlsx'), d = mergeUpload(emptyDataset(), p, 2026), f = defaultQ(d), l = productLines(d, f)
  it('recognises the four sheets', () => { expect(p.sheets.map(s => s.kind)).toEqual(['pivot', 'data', 'pivot', 'data']); expect(p.quality.length).toBe(174) })
  it('reports 86/88 and 50/86 without changing either', () => { expect([29, 30].map(w => { const r = reconcile(d, 2026, w); return [r.pivot, r.raw, r.diff] })).toEqual([[86, 88, 2], [50, 86, 36]]) })
  it('shows which pivot lines differ', () => expect(reconcile(d, 2026, 29).lines).toEqual([{ label: 'Philips', pivot: 29, raw: 31 }]))
  it('store counts match the brief', () => { const s = qStores(l); expect(s.find(x => x.name === 'Philips')).toMatchObject({ a: 31, b: 19, diff: -12 }); expect(s.length).toBe(18) })
  it('product counts add up to the rows', () => { expect(l.reduce((a, b) => a + b.a, 0)).toBe(88); expect(l.reduce((a, b) => a + b.b, 0)).toBe(86) })
  it('manual sheet settings work when headers are unknown', () => {
    const u = parseWorkbook(book({ '36 Data': [['Philips', 'P1'], ['Philips', 'P2']] }), 'u.xlsx'); expect(u.quality.length).toBe(0)
    const v = applyQuality(u, [{ ...u.sheets[0], kind: 'data', header: 0, store: 0, product: 1 }]); expect(v.quality).toMatchObject([{ w: 36, s: 'Philips', p: 'P1' }, { p: 'P2' }])
  })
  it('similar names are suggested, not merged', () => { const q = (n: string) => ({ y: 1, w: 1, s: 'A', p: n, n: 1, file: '', sheet: '', row: 1 }); expect(similarProducts([q('Face Cream Rich 50ml Pack Two'), q('Face cream rich 50ml pack two')]).length).toBe(1) })
  it('insights avoid calling products defective', () => expect(qualityInsights(d, f).map(i => i.text).join()).toContain('not proof of a defect'))
})
