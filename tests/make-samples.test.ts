import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { book, qualityBook } from './fixtures'
const H = ['Week', 'Platform', 'Current', 'Previous', 'Diffrence', 'Week', 'Order#', 'Store', 'Feedback', 'Reason', 'Outcome']
// Run with MAKE_SAMPLES=<folder> to write test-only workbooks for trying the upload screen.
it.skipIf(!process.env.MAKE_SAMPLES)('writes sample workbooks', () => {
  const dir = process.env.MAKE_SAMPLES!
  writeFileSync(dir + '/TEST quality week 29 and 30.xlsx', qualityBook())
  writeFileSync(dir + '/TEST week 38.xlsx', book({ Sheet1: [H, [38, 'Philips', 0.0052, 0.0044, 0.0008, 38, '576999999999999901', 'Philips', 'TEST record', 'Quality Issue', "Didn't remove"], [38, 'Nivea', 0.002, 0.0025, -0.0005, 38, '576999999999999902', 'TikTok Nivea', 'TEST record', 'Disputed Delivery', 'In talk with CS']] }))
})
