import type { Parsed } from './parse'
import { type Dataset, type Section } from './types'

export interface PlanLine { section: Section; w: number; before: number; after: number; status: 'new' | 'same' | 'changed' }
const sections: Section[] = ['platform', 'feedback', 'quality', 'pivots']
const strip = (r: any) => { const { file, row, sheet, ...rest } = r; return JSON.stringify(rest) }
const stamp = <T extends { y: number }>(rows: T[], y: number) => rows.map(r => ({ ...r, y }))

/** What an upload would change, week by week, before anything is saved. */
export function planUpload(cur: Dataset, p: Parsed, year: number): PlanLine[] {
  const out: PlanLine[] = []
  for (const section of sections) {
    const inc = stamp(p[section] as any[], year)
    for (const w of [...new Set(inc.map(r => r.w))].sort((a, b) => a - b)) {
      const a = (cur[section] as any[]).filter(r => r.y === year && r.w === w), b = inc.filter(r => r.w === w)
      const same = a.length === b.length && a.map(strip).sort().join() === b.map(strip).sort().join()
      out.push({ section, w, before: a.length, after: b.length, status: !a.length ? 'new' : same ? 'same' : 'changed' })
    }
  }
  return out
}

/** Weeks in the file replace the same weeks already stored. Weeks not in the file are never touched. */
export function mergeUpload(cur: Dataset, p: Parsed, year: number, at = new Date().toISOString()): Dataset {
  const next: Dataset = { ...cur, files: [...cur.files] }
  for (const section of sections) {
    const inc = stamp(p[section] as any[], year)
    if (!inc.length) continue
    const weeks = new Set(inc.map(r => r.w))
    ;(next as any)[section] = [...(cur[section] as any[]).filter(r => !(r.y === year && weeks.has(r.w))), ...inc]
  }
  const n = sections.filter(s => p[s].length).map(s => `${p[s].length.toLocaleString('en-GB')} ${s === 'pivots' ? 'pivot totals' : s + ' rows'}`)
  next.files.push({ name: p.file, at, year, note: n.join(', '), rejected: p.rejected.slice(0, 200) })
  next.files = next.files.slice(-60)
  return next
}
