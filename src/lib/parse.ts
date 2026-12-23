import * as XLSX from '@e965/xlsx'
import type { PlatformRow, FeedbackRow, QualityRow, QualityPivot } from './types'

type Cell = { v: unknown; t: string; w?: string } | undefined
type Grid = Cell[][]
export interface SheetConfig { sheet: string; kind: 'data' | 'pivot' | 'ignore'; week: number | null; header: number; store: number; product: number; count: number; weekCol: number; auto: boolean }
export interface Reject { sheet: string; row: number; why: string }
export interface Parsed {
  file: string
  platform: PlatformRow[]; feedback: FeedbackRow[]; quality: QualityRow[]; pivots: QualityPivot[]
  rejected: Reject[]; notes: string[]
  /** Sheets that could hold quality data; the user can correct how they were read. */
  sheets: SheetConfig[]
  grids: Record<string, Grid>
}

const text = (c: Cell) => (c == null || c.v == null ? '' : String(c.v).trim())
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const blank = (c: Cell) => text(c) === ''

export function parseWeek(c: Cell | string | number): number | null {
  const s = typeof c === 'object' ? text(c) : String(c ?? '').trim()
  const m = /^(?:week|wk|w)?[\s.\-#]*(\d{1,2})(?:\.0+)?$/i.exec(s)
  const n = m ? +m[1] : NaN
  return n >= 1 && n <= 53 ? n : null
}
export function parseRate(c: Cell): number | null | undefined {
  if (blank(c)) return null
  if (typeof c!.v === 'number') return c!.v
  const s = text(c).replace(/,/g, '')
  const m = /^([+-]?\d*\.?\d+)\s*(%?)$/.exec(s)
  return m ? (m[2] ? +m[1] / 100 : +m[1]) : undefined
}

function grid(ws: XLSX.WorkSheet): Grid {
  const out: Grid = []
  if (!ws['!ref']) return out
  const r = XLSX.utils.decode_range(ws['!ref'])
  for (let i = 0; i <= r.e.r; i++) {
    const line: Cell[] = []
    for (let j = 0; j <= Math.min(r.e.c, 60); j++) line.push(ws[XLSX.utils.encode_cell({ r: i, c: j })] as Cell)
    out.push(line)
  }
  while (out.length && out[out.length - 1].every(blank)) out.pop()
  return out
}

type Role = 'week' | 'platform' | 'current' | 'previous' | 'diff' | 'order' | 'store' | 'feedback' | 'reason' | 'outcome' | 'product' | 'count' | ''
function role(h: string): Role {
  const n = norm(h)
  if (!n) return ''
  if (/^(week|weekno|weeknumber|weeknum|wk)$/.test(n)) return 'week'
  if (n.startsWith('current')) return 'current'
  if (n.startsWith('previous') || n === 'prev') return 'previous'
  if (/^(dif|delta)/.test(n)) return 'diff'
  if (n.startsWith('platform')) return 'platform'
  if (n.startsWith('product') || /^(item|itemname|title|listing)$/.test(n)) return 'product'
  if (n.startsWith('order')) return 'order'
  if (n.startsWith('store') || n === 'shop' || n === 'brand' || n === 'shopname') return 'store'
  if (n.includes('reason')) return 'reason'
  if (n.startsWith('outcome') || n === 'status' || n === 'result') return 'outcome'
  if (/^(count|quantity|qty|recordcount|total)$/.test(n) || n.startsWith('countof')) return 'count'
  if (n.includes('feedback') || n === 'comment' || n === 'comments' || n === 'review') return 'feedback'
  return ''
}

interface Cols { header: number; a?: Record<string, number>; b?: Record<string, number> }
function findSections(g: Grid): Cols | null {
  for (let i = 0; i < Math.min(g.length, 20); i++) {
    const roles = g[i].map(c => role(text(c)))
    const weeks = roles.flatMap((r, j) => (r === 'week' ? [j] : []))
    const near = (j: number) => { const l = weeks.filter(w => w < j); return l.length ? l[l.length - 1] : weeks.find(w => w > j) ?? -1 }
    const at = (r: Role) => roles.indexOf(r)
    const res: Cols = { header: i }
    if (at('platform') >= 0 && at('current') >= 0) res.a = { week: near(at('platform')), p: at('platform'), c: at('current'), v: at('previous'), d: at('diff') }
    if (at('store') >= 0 && at('reason') >= 0 && at('outcome') >= 0) {
      const first = Math.min(...(['order', 'store', 'feedback', 'reason', 'outcome'] as Role[]).map(at).filter(x => x >= 0))
      res.b = { week: near(first), o: at('order'), s: at('store'), f: at('feedback'), r: at('reason'), x: at('outcome') }
    }
    if (res.a || res.b) return res
  }
  return null
}

function readSections(name: string, sheet: string, g: Grid, cols: Cols, out: Parsed) {
  const get = (line: Cell[], j: number) => (j >= 0 ? line[j] : undefined)
  const { a, b } = cols
  if (a && a.week < 0) { out.notes.push(`${sheet}: platform columns were found, but no Week column beside them, so they were not read.`) }
  if (b && b.week < 0) { out.notes.push(`${sheet}: feedback columns were found, but no Week column beside them, so they were not read.`) }
  if (b && b.o < 0) out.notes.push(`${sheet}: no Order# column was found.`)
  for (let i = cols.header + 1; i < g.length; i++) {
    const L = g[i], row = i + 1
    if (a && a.week >= 0) {
      const cells = [a.week, a.p, a.c, a.v, a.d].map(j => get(L, j))
      if (!cells.every(blank)) {
        const w = parseWeek(cells[0]), rates = cells.slice(2).map(parseRate)
        if (w == null) out.rejected.push({ sheet, row, why: `Platform row: week "${text(cells[0])}" is not a week number from 1 to 53` })
        else if (blank(cells[1])) out.rejected.push({ sheet, row, why: 'Platform row: platform name is missing' })
        else if (rates.some(r => r === undefined)) out.rejected.push({ sheet, row, why: `Platform row (${text(cells[1])}): a rate is not a number` })
        else out.platform.push({ y: 0, w, p: text(cells[1]), c: rates[0]!, v: rates[1]!, d: rates[2]!, file: name, row })
      }
    }
    if (b && b.week >= 0) {
      const cells = [b.week, b.o, b.s, b.f, b.r, b.x].map(j => get(L, j))
      if (!cells.every(blank)) {
        const w = parseWeek(cells[0])
        if (w == null) out.rejected.push({ sheet, row, why: `Feedback row: week "${text(cells[0])}" is not a week number from 1 to 53` })
        else {
          const oc = cells[1], numeric = typeof oc?.v === 'number'
          const rec: FeedbackRow = { y: 0, w, o: numeric ? BigInt(Math.round(oc!.v as number)).toString() : text(oc), s: text(cells[2]), f: cells[3]?.v == null ? '' : String(cells[3]!.v), r: text(cells[4]), x: text(cells[5]), file: name, row }
          if (numeric && (oc!.v as number) > Number.MAX_SAFE_INTEGER) rec.num = 1
          out.feedback.push(rec)
        }
      }
    }
  }
}

const weekInName = (s: string) => { const m = /(\d{1,2})/.exec(s); return m ? parseWeek(m[1]) : null }

export function detectQuality(sheet: string, g: Grid): SheetConfig {
  const base: SheetConfig = { sheet, kind: 'ignore', week: weekInName(sheet), header: 0, store: -1, product: -1, count: -1, weekCol: -1, auto: true }
  const hasTotal = g.some(l => l.some(c => norm(text(c)) === 'grandtotal'))
  for (let i = 0; i < Math.min(g.length, 20); i++) {
    const roles = g[i].map(c => role(text(c)))
    const p = roles.indexOf('product'), s = roles.indexOf('store')
    if (p >= 0 && s >= 0 && !(hasTotal && !/data/i.test(sheet)))
      return { ...base, kind: 'data', header: i + 1, store: s, product: p, count: roles.indexOf('count'), weekCol: roles.indexOf('week') }
  }
  if (hasTotal) return { ...base, kind: 'pivot' }
  return base
}

export function readQualitySheet(name: string, cfg: SheetConfig, g: Grid): { rows: QualityRow[]; pivot?: QualityPivot; rejected: Reject[] } {
  const rejected: Reject[] = []
  if (cfg.kind === 'pivot') {
    if (!cfg.week) return { rows: [], rejected: [{ sheet: cfg.sheet, row: 0, why: 'Pivot sheet: choose which week it belongs to' }] }
    let total: number | null = null
    const items: [string, number][] = []
    for (const L of g) {
      const label = L.map(text).find(t => t && isNaN(+t)) ?? ''
      const nums = L.filter(c => typeof c?.v === 'number').map(c => c!.v as number)
      if (!label || !nums.length) continue
      if (norm(label) === 'grandtotal') total = nums[nums.length - 1]
      else items.push([label, nums[nums.length - 1]])
    }
    return { rows: [], pivot: { y: 0, w: cfg.week, total, items, file: name, sheet: cfg.sheet }, rejected }
  }
  if (cfg.kind !== 'data') return { rows: [], rejected }
  if (cfg.store < 0 || cfg.product < 0) return { rows: [], rejected: [{ sheet: cfg.sheet, row: 0, why: 'Data sheet: choose the store and product columns' }] }
  const rows: QualityRow[] = []
  for (let i = cfg.header; i < g.length; i++) {
    const L = g[i], s = text(L[cfg.store]), p = text(L[cfg.product])
    if (!s && !p) continue
    if ([s, p].some(t => norm(t) === 'grandtotal')) continue
    const w = cfg.weekCol >= 0 && !blank(L[cfg.weekCol]) ? parseWeek(L[cfg.weekCol]) : cfg.week
    if (w == null) { rejected.push({ sheet: cfg.sheet, row: i + 1, why: 'Quality row: no valid week for this row or sheet' }); continue }
    let n = 1
    if (cfg.count >= 0 && !blank(L[cfg.count])) {
      n = Number(text(L[cfg.count]))
      if (!Number.isFinite(n) || n < 0) { rejected.push({ sheet: cfg.sheet, row: i + 1, why: `Quality row: count "${text(L[cfg.count])}" is not a number` }); continue }
    }
    rows.push({ y: 0, w, s, p, n, file: name, sheet: cfg.sheet, row: i + 1 })
  }
  return { rows, rejected }
}

/** Re-read the quality sheets after the user changes how a sheet should be read. */
export function applyQuality(p: Parsed, sheets: SheetConfig[]): Parsed {
  const own = new Set(p.sheets.map(s => s.sheet))
  const out: Parsed = { ...p, sheets, quality: [], pivots: [], rejected: p.rejected.filter(r => !own.has(r.sheet)) }
  for (const cfg of sheets) {
    const r = readQualitySheet(p.file, cfg, p.grids[cfg.sheet])
    out.quality.push(...r.rows); out.rejected.push(...r.rejected)
    if (r.pivot) out.pivots.push(r.pivot)
  }
  return out
}

/** Excel saves CSV as UTF-8 or as Windows-1252, depending on the option chosen. */
function decode(d: ArrayBuffer | Uint8Array) { try { return new TextDecoder('utf-8', { fatal: true }).decode(d) } catch { return new TextDecoder('windows-1252').decode(d) } }

export function parseWorkbook(data: ArrayBuffer | Uint8Array, file: string): Parsed {
  // raw: keep CSV order numbers as text, so long ids never lose digits
  const csv = /\.(csv|txt)$/i.test(file)
  const wb = csv ? XLSX.read(decode(data), { type: 'string', raw: true }) : XLSX.read(data, { type: 'array', cellDates: false })
  const out: Parsed = { file, platform: [], feedback: [], quality: [], pivots: [], rejected: [], notes: [], sheets: [], grids: {} }
  for (const sheet of wb.SheetNames) {
    const g = grid(wb.Sheets[sheet])
    if (!g.length) continue
    const cols = findSections(g)
    if (cols) readSections(file, sheet, g, cols, out)
    else { out.sheets.push(detectQuality(sheet, g)); out.grids[sheet] = g }
  }
  return applyQuality(out, out.sheets)
}
