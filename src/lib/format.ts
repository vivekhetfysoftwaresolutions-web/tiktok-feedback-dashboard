export const NA = 'Data Not Available'
export const int = (n: number) => n.toLocaleString('en-GB')
export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + int(Math.abs(n))
export const pct = (n: number, of: number, d = 1) => (of ? ((n / of) * 100).toFixed(d) + '%' : '–')
export const change = (a: number, b: number) => (a ? ((b - a) / a > 0 ? '+' : b < a ? '−' : '') + Math.abs(((b - a) / a) * 100).toFixed(1) + '%' : 'n/a')
export const rate = (r: number | null | undefined) => (r == null ? NA : (r * 100).toFixed(2) + '%')
export const EPS = 5e-7
export const pp = (d: number | null | undefined) => (d == null ? NA : (d > EPS ? '+' : d < -EPS ? '−' : '') + (Math.abs(d) * 100).toFixed(2) + ' pp')
export const list = (a: string[], max = 5) => { const s = a.slice(0, max), more = a.length - s.length; return more > 0 ? `${s.join(', ')} and ${more} more` : s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s[s.length - 1]}` : s.join('') }
export const plural = (n: number, one: string, many = one + 's') => `${int(n)} ${n === 1 ? one : many}`
export const when = (iso: string) => { const d = new Date(iso); return isNaN(+d) ? '–' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }
