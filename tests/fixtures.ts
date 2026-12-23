import * as XLSX from '@e965/xlsx'
import { existsSync, readFileSync } from 'node:fs'
export const REPORT = process.env.TIKTOK_REPORT ?? 'data/Tiktok_Negative_Feedback_Report.xlsx'
export const hasReport = existsSync(REPORT)
export const report = () => new Uint8Array(readFileSync(REPORT))
export function book(sheets: Record<string, unknown[][]>) {
  const wb = XLSX.utils.book_new()
  for (const [n, a] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n)
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }))
}
/** Store counts are the Week 29/30 figures quoted in the project brief. Product names are placeholders. */
const S: Record<number, Record<string, number>> = {
  29: { Philips: 31, MIXA: 13, "L'Oreal Paris": 10, 'TikTok Nivea': 9, NYX: 9, Maybelline: 5, Garnier: 3, Splesh: 3, OPI: 2, 'Revlon Cosmetic': 2, Colgate: 1 },
  30: { Philips: 19, 'TikTok Nivea': 12, "L'Oreal Paris": 11, NYX: 11, MIXA: 10, Colgate: 5, Maybelline: 4, OPI: 3, JBL: 2, Garnier: 2, AVG: 1, 'Henkle Adhesive': 1, 'Kit & Kin': 1, 'John Frieda': 1, 'Revlon Cosmetic': 1, Sanex: 1, 'Urban Decay': 1 }
}
export function qualityBook() {
  const sheets: Record<string, unknown[][]> = {}
  for (const w of [29, 30]) {
    const rows: unknown[][] = [['Store', 'Product Name']]
    for (const [s, n] of Object.entries(S[w])) for (let i = 0; i < n; i++) rows.push([s, `TEST ${s} product ${(i % 5) + (w === 30 && i > 8 ? 3 : 1)}`])
    sheets[`Week ${w}`] = [['Row Labels', 'Count of Product Name'], ['Philips', w === 29 ? 29 : 19], ['Grand Total', w === 29 ? 86 : 50]]
    sheets[`${w} Data`] = rows
  }
  return book(sheets)
}
