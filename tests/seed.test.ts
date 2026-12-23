import { it, expect } from 'vitest'
import { writeFileSync } from 'node:fs'
import { pack, unpack } from '../src/lib/storage'
import { mergeUpload } from '../src/lib/merge'
import { parseWorkbook } from '../src/lib/parse'
import { emptyDataset } from '../src/lib/types'
import { hasReport, report } from './fixtures'
it.skipIf(!hasReport)('saved data comes back identical', () => {
  const d = mergeUpload(emptyDataset(), parseWorkbook(report(), 'Tiktok_Negative_Feedback_Report.xlsx'), 2026), p = pack(d)
  expect(unpack(p)).toEqual(d)
  expect(Math.max(...p.map(c => Buffer.byteLength(JSON.stringify(c))))).toBeLessThan(256 * 1024)
  if (process.env.SEED_DIR) { const id = 'vseed1', at = d.files[0].at, meta = { id, at, note: d.files[0].name, chunks: p.length }; p.forEach((c, i) => writeFileSync(`${process.env.SEED_DIR}/c${String(i).padStart(4, '0')}.json`, JSON.stringify(c))); writeFileSync(process.env.SEED_DIR + '/meta.json', JSON.stringify(meta)) }
})
