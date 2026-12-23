import { EPS } from './format'
import { isQuality, labelKey, storeKey } from './names'
import type { Dataset, FeedbackRow, PlatformRow, Settings } from './types'

export interface Filters { year: number; week: number; cmp: number | null; stores: string[]; reasons: string[]; outcomes: string[]; group: boolean }
export type Dim = 'reasons' | 'outcomes'

export const uniq = <T,>(a: T[]) => [...new Set(a)]
export const years = (d: Dataset) => uniq([...d.feedback, ...d.platform].map(r => r.y)).sort((a, b) => b - a)
export const weeksOf = (rows: { y: number; w: number }[], y: number) => uniq(rows.filter(r => r.y === y).map(r => r.w)).sort((a, b) => a - b)
export const allWeeks = (d: Dataset, y: number) => weeksOf([...d.feedback, ...d.platform], y)
export function defaultFilters(d: Dataset, y = years(d)[0] ?? new Date().getFullYear()): Filters {
  // Feedback records lead the reporting week; platform rates can arrive later.
  const f = weeksOf(d.feedback, y), ws = f.length ? f : allWeeks(d, y), week = ws[ws.length - 1] ?? 1
  return { year: y, week, cmp: previousWeek(ws, week), stores: [], reasons: [], outcomes: [], group: false }
}
export const previousWeek = (ws: number[], w: number) => ws.filter(x => x < w).pop() ?? null

/** Shown label for a reason or outcome: the original text, or the commonest spelling when grouping is on. */
export function labeller(d: Dataset, group: boolean) {
  const best = new Map<string, string>()
  if (group) {
    const n = new Map<string, number>()
    for (const r of d.feedback) for (const v of [r.r, r.x]) n.set(v, (n.get(v) ?? 0) + 1)
    for (const [v, c] of n) { const k = labelKey(v), b = best.get(k); if (b == null || c > n.get(b)!) best.set(k, v) }
  }
  return (s: string) => (group ? best.get(labelKey(s)) ?? s : s) || '(blank)'
}

export function selectFeedback(d: Dataset, f: Filters, set: Settings, weeks: (w: number) => boolean, skip?: Dim): FeedbackRow[] {
  const L = labeller(d, f.group), st = new Set(f.stores), re = new Set(f.reasons), ou = new Set(f.outcomes)
  return d.feedback.filter(r => r.y === f.year && weeks(r.w) && (!st.size || st.has(storeKey(r.s, set))) &&
    (skip === 'reasons' || !re.size || re.has(L(r.r))) && (skip === 'outcomes' || !ou.size || ou.has(L(r.x))))
}
export interface Slice { name: string; n: number }
export function tally(rows: FeedbackRow[], by: (r: FeedbackRow) => string): Slice[] {
  const m = new Map<string, number>()
  for (const r of rows) { const k = by(r); m.set(k, (m.get(k) ?? 0) + 1) }
  return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
}
export function pareto(s: Slice[]) { const t = s.reduce((a, b) => a + b.n, 0); let c = 0; return s.map(x => ({ ...x, cum: t ? ((c += x.n) / t) * 100 : 0 })) }

export interface PlatformLine { key: string; name: string; prev: number | null; cur: number | null; diff: number | null; sourceRows: number; records: number; conflict: boolean; status: 'Increased' | 'Decreased' | 'Unchanged' | 'Not comparable' }
const same = (a: PlatformRow, b: PlatformRow) => a.c === b.c && a.v === b.v
/**
 * One line per platform. When comparing with the week directly before, "previous" is the
 * Previous column of the selected week's own rows, as in the source. For any other
 * comparison week it is that week's Current value.
 */
export function platformLines(d: Dataset, f: Filters, set: Settings, week = f.week, cmp = f.cmp): PlatformLine[] {
  const st = new Set(f.stores), at = (w: number | null) => {
    const m = new Map<string, PlatformRow[]>()
    for (const r of d.platform) if (r.y === f.year && r.w === w) m.set(storeKey(r.p, set), [...(m.get(storeKey(r.p, set)) ?? []), r])
    return m
  }
  const cur = at(week), other = at(cmp), counts = new Map<string, number>()
  for (const r of d.feedback) if (r.y === f.year && r.w === week) { const k = storeKey(r.s, set); counts.set(k, (counts.get(k) ?? 0) + 1) }
  const own = cmp == null || cmp === week - 1
  return [...cur].filter(([k]) => !st.size || st.has(k)).map(([key, rows]) => {
    const r = rows[0], prev = own ? r.v : other.get(key)?.[0].c ?? null, diff = r.c == null || prev == null ? null : r.c - prev
    return { key, name: r.p, prev, cur: r.c, diff, sourceRows: rows.length, records: counts.get(key) ?? 0, conflict: rows.some(x => !same(x, r)),
      status: diff == null ? 'Not comparable' : diff > EPS ? 'Increased' : diff < -EPS ? 'Decreased' : 'Unchanged' } as PlatformLine
  }).sort((a, b) => (b.cur ?? -1) - (a.cur ?? -1) || a.name.localeCompare(b.name))
}
export const needsAttention = (l: PlatformLine, set: Settings) => (l.cur ?? 0) >= set.rate - EPS || (l.diff ?? 0) >= set.rise - EPS

export function storeCompare(cur: FeedbackRow[], prev: FeedbackRow[]) {
  const m = new Map<string, { name: string; cur: number; prev: number }>()
  const add = (rows: FeedbackRow[], k: 'cur' | 'prev') => rows.forEach(r => { const e = m.get(r.s) ?? { name: r.s || '(blank)', cur: 0, prev: 0 }; e[k]++; m.set(r.s, e) })
  add(cur, 'cur'); add(prev, 'prev')
  return [...m.values()].sort((a, b) => b.cur - a.cur || b.prev - a.prev || a.name.localeCompare(b.name))
}

/** Stores that reported steadily and then stopped at least 4 loaded weeks before the selected week. */
export function stoppedStores(d: Dataset, year: number, week: number) {
  const ws = weeksOf(d.feedback, year).filter(w => w <= week), by = new Map<string, FeedbackRow[]>()
  for (const r of d.feedback) if (r.y === year && r.w <= week) { if (!by.has(r.s)) by.set(r.s, []); by.get(r.s)!.push(r) }
  const out: { store: string; last: number; total: number; lastWeek: number }[] = []
  for (const [store, rows] of by) {
    const last = Math.max(...rows.map(r => r.w)), i = ws.indexOf(last), had = new Set(rows.map(r => r.w))
    if (ws.length - 1 - i >= 4 && rows.length >= 20 && i >= 3 && ws.slice(i - 3, i + 1).every(w => had.has(w))) out.push({ store, last, total: rows.length, lastWeek: rows.filter(r => r.w === last).length })
  }
  return out.sort((a, b) => b.total - a.total)
}
export const qualityInFeedback = (d: Dataset, y: number, w: number) => d.feedback.filter(r => r.y === y && r.w === w && isQuality(r.r)).length
