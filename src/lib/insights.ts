import { change, int, list, NA, pct, plural, pp, rate, signed } from './format'
import { labeller, needsAttention, platformLines, selectFeedback, stoppedStores, storeCompare, tally, weeksOf, type Filters } from './metrics'
import { productLines, qStores, type QFilters } from './quality'
import type { Dataset, Settings } from './types'

export interface Insight { tone: 'up' | 'down' | 'warn' | 'flat'; title: string; text: string }

export function overallInsights(d: Dataset, f: Filters, set: Settings): Insight[] {
  const out: Insight[] = [], L = labeller(d, f.group)
  const cur = selectFeedback(d, f, set, w => w === f.week), prev = f.cmp == null ? [] : selectFeedback(d, f, set, w => w === f.cmp), ytd = selectFeedback(d, f, set, w => w <= f.week)
  const diff = cur.length - prev.length, hasPrev = f.cmp != null && weeksOf(d.feedback, f.year).includes(f.cmp)
  if (!cur.length && !ytd.length) return [{ tone: 'warn', title: 'No records match these filters', text: 'Change or reset the filters to see insights.' }]
  out.push({ tone: !hasPrev || !diff ? 'flat' : diff > 0 ? 'up' : 'down', title: hasPrev ? `Feedback ${diff > 0 ? 'rose' : diff < 0 ? 'fell' : 'was unchanged'}: ${int(prev.length)} to ${int(cur.length)}` : `${int(cur.length)} feedback records in Week ${f.week}`, text: hasPrev ? `${signed(diff)} records (${change(prev.length, cur.length)}) from Week ${f.cmp} to Week ${f.week}.` : 'No comparison week is available.' })
  if (hasPrev && diff && !f.stores.length) {
    const m = storeCompare(cur, prev).map(s => ({ ...s, diff: s.cur - s.prev })).sort((a, b) => (diff > 0 ? b.diff - a.diff : a.diff - b.diff))[0]
    if (m && m.diff) out.push({ tone: m.diff > 0 ? 'up' : 'down', title: `${m.name} moved the total most`, text: `${m.name} went from ${int(m.prev)} to ${int(m.cur)} (${signed(m.diff)}). All other stores together went from ${int(prev.length - m.prev)} to ${int(cur.length - m.cur)}.` })
  }
  const r = tally(cur, x => L(x.r)), rp = tally(prev, x => L(x.r)), top = r[0]
  if (top) { const before = rp.find(x => x.name === top.name)?.n ?? 0; out.push({ tone: !hasPrev || top.n === before ? 'flat' : top.n > before ? 'up' : 'down', title: `${top.name} is the main reason this week`, text: `${int(top.n)} of ${int(cur.length)} records (${pct(top.n, cur.length)})${hasPrev ? `, against ${int(before)} (${pct(before, prev.length)}) in Week ${f.cmp}` : ''}.` }) }
  const rise = r.map(x => ({ ...x, d: x.n - (rp.find(p => p.name === x.name)?.n ?? 0) })).filter(x => x.d > 0).sort((a, b) => b.d - a.d)
  if (hasPrev && rise.length) out.push({ tone: 'up', title: 'Reasons that increased', text: list(rise.map(x => `${x.name} (${signed(x.d)})`)) + '.' })
  const o = tally(cur, x => L(x.x))
  if (o.length) out.push({ tone: 'flat', title: `Outcomes in Week ${f.week}`, text: o.map(x => `${x.name} ${pct(x.n, cur.length)}`).join(', ') + '.' })
  const yo = tally(ytd, x => L(x.x)), yr = tally(ytd, x => L(x.r))
  if (yo.length) out.push({ tone: 'flat', title: `${int(ytd.length)} records year to date`, text: `Most common outcome: ${yo[0].name} (${pct(yo[0].n, ytd.length)}). Top reason: ${yr[0].name} (${int(yr[0].n)}, ${pct(yr[0].n, ytd.length)}).` })
  const ws = weeksOf(d.feedback, f.year).filter(w => w <= f.week), counts = ws.map(w => ytd.filter(x => x.w === w).length), avg = ytd.length / (ws.length || 1)
  if (ws.length > 4) {
    const hi = counts.indexOf(Math.max(...counts)), lo = counts.indexOf(Math.min(...counts)), last4 = counts.slice(-5, -1).reduce((a, b) => a + b, 0) / 4
    out.push({ tone: 'flat', title: `Week ${f.week} against the usual level`, text: `The weekly average is ${avg.toFixed(0)}, and ${last4.toFixed(0)} over the four weeks before this one. Highest: Week ${ws[hi]} (${int(counts[hi])}). Lowest: Week ${ws[lo]} (${int(counts[lo])}).` })
  }
  const stop = f.stores.length ? [] : stoppedStores(d, f.year, f.week)
  if (stop.length) out.push({ tone: 'warn', title: 'Check store coverage before reading the trend', text: `${plural(stop.length, 'store')} stopped appearing: ${list(stop.map(s => `${s.store} (last in Week ${s.last})`), 8)}. Lower totals since then may be missing data.` })
  return out
}

export function platformInsights(d: Dataset, f: Filters, set: Settings, week = f.week, cmp = f.cmp): Insight[] {
  const p = platformLines(d, f, set, week, cmp)
  if (!p.length) return []
  const c = p.filter(x => x.diff != null), up = c.filter(x => x.status === 'Increased').sort((a, b) => b.diff! - a.diff!), dn = c.filter(x => x.status === 'Decreased').sort((a, b) => a.diff! - b.diff!)
  const same = c.filter(x => x.status === 'Unchanged'), zero = p.filter(x => x.cur === 0), att = p.filter(x => needsAttention(x, set)), top = p.filter(x => (x.cur ?? 0) > 0).slice(0, 5)
  return [
    { tone: 'warn', title: 'Highest current rates', text: top.length ? list(top.map(x => `${x.name} ${rate(x.cur)}`)) + '.' : 'No platform has a rate above zero.' },
    { tone: up.length ? 'up' : 'flat', title: 'Largest increase', text: up.length ? list(up.map(x => `${x.name} ${pp(x.diff)}`), 3) + '.' : c.length ? 'No platform increased.' : NA },
    { tone: dn.length ? 'down' : 'flat', title: 'Largest decrease', text: dn.length ? list(dn.map(x => `${x.name} ${pp(x.diff)}`), 3) + '.' : c.length ? 'No platform decreased.' : NA },
    { tone: 'flat', title: 'No change and zero rates', text: `${plural(same.length, 'platform')} unchanged. ${plural(zero.length, 'platform')} at 0.00%.` },
    { tone: att.length ? 'warn' : 'flat', title: `${plural(att.length, 'platform')} to review`, text: `${att.length ? list(att.map(x => x.name), 10) + '. ' : ''}Rule: rate of ${rate(set.rate)} or more, or a rise of ${(set.rise * 100).toFixed(2)} pp or more.` }
  ]
}

export function qualityInsights(d: Dataset, f: QFilters): Insight[] {
  const l = productLines(d, { ...f, mode: 'both' }); if (!l.length) return []
  const s = qStores(l), both = l.filter(x => x.a && x.b), neu = l.filter(x => !x.a), max = l[0].total, top = l.filter(x => x.total === max), two = f.a != null && f.b != null
  const nm = (x: { product: string; store: string }) => `${x.product} (${x.store})`
  const out: Insight[] = [
    { tone: 'warn', title: `${s[0].name} has the most quality-issue records`, text: two ? `${int(s[0].a)} in Week ${f.a} and ${int(s[0].b)} in Week ${f.b}.` : `${int(s[0].a + s[0].b)} records.` },
    { tone: 'warn', title: 'Products with the highest count', text: `${list(top.map(nm), 3)}: ${plural(max, 'record')}${top.length > 1 ? ' each' : ''}.` }]
  if (two) {
    const up = s.filter(x => x.diff > 0).sort((a, b) => b.diff - a.diff), dn = s.filter(x => x.diff < 0).sort((a, b) => a.diff - b.diff)
    out.push({ tone: up.length ? 'up' : 'flat', title: 'Stores that increased', text: up.length ? list(up.map(x => `${x.name} (${signed(x.diff)})`), 8) + '.' : 'None.' })
    out.push({ tone: dn.length ? 'down' : 'flat', title: 'Stores that decreased', text: dn.length ? list(dn.map(x => `${x.name} (${signed(x.diff)})`), 8) + '.' : 'None.' })
    out.push({ tone: both.length ? 'warn' : 'flat', title: `${plural(both.length, 'product')} in both weeks`, text: both.length ? list(both.map(nm), 3) + '.' : 'No product name appears in both weeks.' })
    out.push({ tone: 'flat', title: `${plural(neu.length, 'product')} new in Week ${f.b}`, text: neu.length ? list(neu.map(nm), 3) + '.' : 'None.' })
    const inv = l.filter(x => (x.a && x.b && x.b >= x.a) || x.b >= 3)
    out.push({ tone: inv.length ? 'warn' : 'flat', title: 'Suggested for further review', text: `${inv.length ? list(inv.map(nm), 5) + '. ' : 'None. '}Rule: in both weeks without falling, or 3 or more records in Week ${f.b}. This is quality-issue feedback recorded against a product, not proof of a defect.` })
  }
  return out
}
