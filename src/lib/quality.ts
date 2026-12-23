import type { Dataset, QualityRow } from './types'
import { qualityInFeedback, uniq } from './metrics'

export interface QFilters { year: number; a: number | null; b: number | null; mode: 'both' | 'a' | 'b'; stores: string[]; product: string; search: string; min: number | null; max: number | null }
export const qYears = (d: Dataset) => uniq([...d.quality, ...d.pivots].map(r => r.y)).sort((a, b) => b - a)
export const qWeeks = (d: Dataset, y: number) => uniq([...d.quality, ...d.pivots].filter(r => r.y === y).map(r => r.w)).sort((a, b) => a - b)
export function defaultQ(d: Dataset): QFilters {
  const year = qYears(d)[0] ?? new Date().getFullYear(), w = qWeeks(d, year)
  return { year, a: w[w.length - 2] ?? null, b: w[w.length - 1] ?? null, mode: 'both', stores: [], product: '', search: '', min: null, max: null }
}
export interface Recon { week: number; pivot: number | null; raw: number; diff: number | null; feedback: number; lines: { label: string; pivot: number; raw: number }[] }
export function reconcile(d: Dataset, y: number, week: number): Recon {
  const rows = d.quality.filter(r => r.y === y && r.w === week), pv = d.pivots.find(p => p.y === y && p.w === week), raw = sum(rows)
  const by = new Map<string, number>()
  for (const r of rows) for (const k of uniq([r.s, r.p])) by.set(k, (by.get(k) ?? 0) + r.n)
  const lines = (pv?.items ?? []).filter(([l]) => by.has(l)).map(([label, pivot]) => ({ label, pivot, raw: by.get(label)! })).filter(l => l.pivot !== l.raw)
  return { week, pivot: pv?.total ?? null, raw, diff: pv?.total == null ? null : raw - pv.total, feedback: qualityInFeedback(d, y, week), lines }
}
export const sum = (r: { n: number }[]) => r.reduce((a, b) => a + b.n, 0)

export interface ProductLine { key: string; store: string; product: string; a: number; b: number; diff: number; total: number; status: string }
export function productLines(d: Dataset, f: QFilters): ProductLine[] {
  const m = new Map<string, ProductLine>(), st = new Set(f.stores), q = f.search.trim().toLowerCase()
  for (const r of d.quality) {
    if (r.y !== f.year || (r.w !== f.a && r.w !== f.b)) continue
    if (st.size && !st.has(r.s)) continue
    if (f.product && r.p !== f.product) continue
    if (q && !r.p.toLowerCase().includes(q)) continue
    const key = r.s + '\u0001' + r.p, e = m.get(key) ?? { key, store: r.s || '(blank)', product: r.p || '(blank)', a: 0, b: 0, diff: 0, total: 0, status: '' }
    if (r.w === f.a) e.a += r.n; else e.b += r.n
    m.set(key, e)
  }
  const one = f.a == null || f.b == null
  return [...m.values()].map(e => ({ ...e, diff: e.b - e.a, total: f.mode === 'a' ? e.a : f.mode === 'b' ? e.b : e.a + e.b,
    status: one ? 'One week loaded' : !e.a ? `Only in Week ${f.b}` : !e.b ? `Only in Week ${f.a}` : e.b > e.a ? 'Both weeks, increased' : e.b < e.a ? 'Both weeks, decreased' : 'Both weeks, unchanged' }))
    .filter(e => e.total > 0 && (f.min == null || e.total >= f.min) && (f.max == null || e.total <= f.max))
    .sort((x, y) => y.total - x.total || x.store.localeCompare(y.store) || x.product.localeCompare(y.product))
}
export function qStores(lines: ProductLine[]) {
  const m = new Map<string, { name: string; a: number; b: number; diff: number; products: number }>()
  for (const l of lines) { const e = m.get(l.store) ?? { name: l.store, a: 0, b: 0, diff: 0, products: 0 }; e.a += l.a; e.b += l.b; e.products++; m.set(l.store, e) }
  return [...m.values()].map(e => ({ ...e, diff: e.b - e.a })).sort((x, y) => y.a + y.b - (x.a + x.b) || x.name.localeCompare(y.name))
}
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean))
/** Names that look alike within a store. Listed for review only: counts are never merged. */
export function similarProducts(rows: QualityRow[]) {
  const by = new Map<string, string[]>()
  for (const r of rows) if (r.p) by.set(r.s, uniq([...(by.get(r.s) ?? []), r.p]))
  const out: { store: string; a: string; b: string; score: number }[] = []
  for (const [store, ps] of by) { const W = ps.map(words); for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    let c = 0; W[i].forEach(w => W[j].has(w) && c++)
    const score = c / (W[i].size + W[j].size - c || 1)
    if (score >= 0.8) out.push({ store, a: ps[i], b: ps[j], score })
  } }
  return out.sort((x, y) => y.score - x.score)
}
