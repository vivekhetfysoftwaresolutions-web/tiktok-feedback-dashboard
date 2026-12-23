/** A small PDF writer for the management report: A4 pages, two standard fonts, text, bars and tables. */
const W = [
  [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],
  [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]
]
type RGB = [number, number, number]
export type Align = 'left' | 'right' | 'center'
const K = 72 / 25.4, PW = 210, PH = 297
const n2 = (n: number) => String(+n.toFixed(2))
const esc = (s: string) => s.replace(/[\\()]/g, c => '\\' + c)
const fill = (c: RGB) => c.map(v => n2(v / 255)).join(' ') + ' rg'

export class Pdf {
  private pages: string[][] = [[]]
  private cur = 0
  /** Width in mm of text at a size in points. */
  width(t: string, size: number, bold = false) { let w = 0; for (const ch of t) w += W[bold ? 1 : 0][ch.charCodeAt(0) - 32] ?? 0; return (w / 1000) * size / K }
  addPage() { this.pages.push([]); this.cur = this.pages.length - 1 }
  eachPage(fn: (page: number, of: number) => void) { this.pages.forEach((_, i) => { this.cur = i; fn(i + 1, this.pages.length) }) }
  rect(x: number, y: number, w: number, h: number, c: RGB) { this.pages[this.cur].push(`${fill(c)} ${n2(x * K)} ${n2((PH - y - h) * K)} ${n2(w * K)} ${n2(h * K)} re f`) }
  text(t: string, x: number, y: number, size: number, c: RGB, bold = false, align: Align = 'left') {
    if (align !== 'left') x -= this.width(t, size, bold) / (align === 'right' ? 1 : 2)
    this.pages[this.cur].push(`BT ${fill(c)} /F${bold ? 2 : 1} ${size} Tf ${n2(x * K)} ${n2((PH - y) * K)} Td (${esc(t)}) Tj ET`)
  }
  wrap(t: string, max: number, size: number, bold = false) {
    const out: string[] = []
    for (const para of t.split('\n')) {
      let line = ''
      for (let word of para.split(' ')) {
        const next = line ? line + ' ' + word : word
        if (this.width(next, size, bold) <= max) { line = next; continue }
        if (line) out.push(line)
        while (this.width(word, size, bold) > max && word.length > 1) { let k = word.length - 1; while (k > 1 && this.width(word.slice(0, k), size, bold) > max) k--; out.push(word.slice(0, k)); word = word.slice(k) }
        line = word
      }
      out.push(line)
    }
    return out
  }
  /** Draws a table from y and returns the y below it. Long cells wrap; the heading repeats on each new page. */
  table(head: string[], body: string[][], o: { x: number; y: number; w: number; right: number[]; navy: RGB }) {
    const S = 8.5, P = 1.6, LH = 3.6, line: RGB = [222, 227, 234], ink: RGB = [80, 80, 80]
    const natural = head.map((h, i) => Math.max(this.width(h, S, true), ...body.map(r => this.width(r[i] ?? '', S))) + 2 * P + 0.4), sum = natural.reduce((a, b) => a + b, 0)
    let cols: number[]
    if (sum <= o.w) cols = natural.map(v => v + ((o.w - sum) * v) / sum)
    else { // columns that fit keep their width; the longest share what is left
      const cap = o.w / head.length, small = natural.map(v => v <= cap), rest = o.w - natural.reduce((a, v, i) => a + (small[i] ? v : 0), 0), big = natural.reduce((a, v, i) => a + (small[i] ? 0 : Math.sqrt(v)), 0)
      cols = natural.map((v, i) => (small[i] ? v : (rest * Math.sqrt(v)) / big))
    }
    let y = o.y
    const row = (cells: string[], kind: number) => {
      const bold = kind < 0, lines = cells.map((c, i) => this.wrap(c, cols[i] - 2 * P, S, bold)), h = Math.max(...lines.map(l => l.length)) * LH + 2 * P - 0.3
      if (!bold && y + h > 283) { this.addPage(); y = 18; row(head, -1) }
      this.rect(o.x, y, o.w, h, bold ? o.navy : line)
      let x = o.x
      cells.forEach((_, i) => {
        if (!bold) this.rect(x + 0.1, y + 0.1, cols[i] - 0.2, h - 0.2, kind % 2 ? [245, 245, 245] : [255, 255, 255])
        const r = o.right.includes(i); lines[i].forEach((t, j) => this.text(t, r ? x + cols[i] - P : x + P, y + P + 2.5 + j * LH, S, bold ? [255, 255, 255] : ink, bold, r ? 'right' : 'left')); x += cols[i]
      })
      y += h
    }
    if (y > 268) { this.addPage(); y = 18 }
    row(head, -1); body.forEach((r, i) => row(r, i))
    return y
  }
  blob() {
    const objs: string[] = [], kids = this.pages.map((_, i) => `${5 + i * 2} 0 R`).join(' '), font = (f: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`
    objs.push('<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${this.pages.length} >>`, font('Helvetica'), font('Helvetica-Bold'))
    this.pages.forEach((p, i) => { const s = p.join('\n'); objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(PW * K)} ${n2(PH * K)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`) })
    let out = '%PDF-1.4\n'; const at: number[] = []
    objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
    const start = out.length
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`
    return new Blob([Uint8Array.from(out, c => c.charCodeAt(0) & 255)], { type: 'application/pdf' }) // one byte per character
  }
}
