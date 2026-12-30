import { states } from './review.js'

// Rasterize local fonts and scene art together at 216 dpi. All variable text
// goes through canvas, never into the PDF object or stream syntax.
const width = 595,
  height = 842,
  dpiScale = 3
const ink = '#16273c',
  muted = '#506680',
  gold = '#faac37'
const colors = { draft: muted, review: '#8b5209', changes: '#b0402e', approved: '#076950' }
const number = i => String(i + 1).padStart(2, '0')
const utf8 = new TextEncoder()
export function pdf(pages) {
  const parts = [],
    offsets = [0]
  let size = 0
  const put = value => {
    const bytes = typeof value === 'string' ? utf8.encode(value) : value
    parts.push(bytes)
    size += bytes.length
  }
  const obj = (id, ...values) => {
    offsets[id] = size
    put(id + ' 0 obj\n')
    for (const value of values) put(value)
    put('\nendobj\n')
  }
  put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n')
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(
    2,
    '<< /Type /Pages /Count ' +
      pages.length +
      ' /Kids [' +
      pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
      '] >>'
  )
  pages.forEach((jpg, i) => {
    const id = 3 + i * 3
    const body = 'q ' + width + ' 0 0 ' + height + ' 0 0 cm /Picture Do Q'
    obj(
      id,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        width +
        ' ' +
        height +
        '] /Resources << /XObject << /Picture ' +
        (id + 2) +
        ' 0 R >> >> /Contents ' +
        (id + 1) +
        ' 0 R >>'
    )
    obj(id + 1, '<< /Length ' + body.length + ' >>\nstream\n', body, '\nendstream')
    obj(
      id + 2,
      '<< /Type /XObject /Subtype /Image /Width ' +
        width * dpiScale +
        ' /Height ' +
        height * dpiScale +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        jpg.length +
        ' >>\nstream\n',
      jpg,
      '\nendstream'
    )
  })
  const xref = size
  put('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
  for (const value of offsets.slice(1)) put(String(value).padStart(10, '0') + ' 00000 n \n')
  put('trailer\n<< /Root 1 0 R /Size ' + offsets.length + ' >>\nstartxref\n' + xref + '\n%%EOF\n')
  const data = new Uint8Array(size)
  let start = 0
  for (const part of parts) {
    data.set(part, start)
    start += part.length
  }
  return data
}
function canvas(w, h) {
  return Object.assign(document.createElement('canvas'), { width: w * dpiScale, height: h * dpiScale })
}
function lines(g, source) {
  const result = []
  let current = ''
  for (const word of source.trim().split(/\s+/)) {
    if (current && g.measureText(current + ' ' + word).width > 287) {
      result.push(current)
      current = ''
    }
    if (current) current += ' '
    for (const c of word) {
      if (g.measureText(current + c).width > 287) {
        result.push(current)
        current = ''
      }
      current += c
    }
  }
  if (current) result.push(current)
  return result
}
export async function contactSheet(seq, draw, signal, progress = () => {}) {
  if (!seq.length) throw Error('Add a shot first.')
  const page = canvas(width, height),
    thumbnail = canvas(216, 121)
  const g = page.getContext('2d')
  g.scale(dpiScale, dpiScale)
  const font = (size, weight = 400) => (g.font = weight + ' ' + size + 'px "Segoe UI", sans-serif')
  const label = (s, x, y, size = 10, color = ink, weight = 400, max = width) => {
    font(size, weight)
    g.fillStyle = color
    g.fillText(s, x, y, max)
  }
  const block = (x, y, w, h, color) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  const rows = []
  font(9.5)
  seq.spans.forEach((s, i) => {
    const text = lines(g, s.note).map(t => [t, ink])
    if (s.review.comment)
      text.push(...lines(g, 'Review • ' + s.review.comment).map(t => [t, colors[s.review.state]]))
    // Preserve lengthy or wide-glyph comments on additional panels.
    do {
      const continued = rows.at(-1)?.i === i
      rows.push({ s, i, continued, text: text.splice(0, 13) })
    } while (text.length)
  })
  const count = Math.ceil(rows.length / 3)
  const pages = []
  try {
    for (let n = 0; n < count; n++) {
      signal?.throwIfAborted()
      block(0, 0, width, height, '#fff')
      block(28, 27, 38, 4, gold)
      label('CELWICK     /     SHOT REVIEW', 28, 48, 8.5, muted, 700)
      label(seq.name, 28, 74, 19, ink, 700, 360)
      label(seq.spans.length + ' shots   ·   ' + seq.fps + ' fps', 434, 47, 10, ink, 600)
      label(seq.length + ' frames   /   ' + (seq.length / seq.fps).toFixed(2) + ' s', 434, 65, 10, muted)
      rows.slice(n * 3, n * 3 + 3).forEach(({ s, i, continued, text }, j) => {
        const y = 94 + j * 234
        block(28, y, 539, 0.8, '#c4cfdb')
        label('SHOT ' + number(i) + (continued ? '     /     CONTINUED' : ''), 28, y + 20, 9, muted, 700)
        label(
          'r' + s.review.number + '   ·   ' + states[s.review.state],
          264,
          y + 20,
          10,
          colors[s.review.state],
          700
        )
        label(s.project.name, 264, y + 43, 14, ink, 700, 296)
        draw(thumbnail.getContext('2d'), s.start, s.poster ?? s.first)
        block(28, y + 33, 216, 121, '#eaf0f6')
        g.drawImage(thumbnail, 28, y + 33, 216, 121)
        label(
          'Cut   ' + s.start + ' – ' + s.end + '    ·    ' + (s.end - s.start + 1) + ' frames',
          28,
          y + 173,
          10,
          ink,
          600
        )
        label(
          'Source   ' +
            s.first +
            ' – ' +
            s.last +
            '   /   ' +
            s.project.fps +
            ' fps   /   Still ' +
            (s.poster ?? s.first),
          28,
          y + 188,
          9,
          muted
        )
        label(s.label, 28, y + 204, 8.5, muted, 400, 216)
        if (!text.length) label('No notes', 264, y + 65, 9.5, muted)
        text.forEach(([t, color], k) => label(t, 264, y + 65 + 12 * k, 9.5, color))
      })
      block(28, 796, 539, 0.8, '#c4cfdb')
      label('Sequence review     /     ' + seq.width + ' × ' + seq.height, 28, 817, 9, muted, 600)
      label('Page ' + (n + 1) + ' / ' + count, 499, 817, 9, muted, 600)
      const blob = await new Promise(resolve => page.toBlob(resolve, 'image/jpeg', 0.95))
      if (!blob) throw Error('Could not render the contact sheet.')
      pages.push(new Uint8Array(await blob.arrayBuffer()))
      progress((n + 1) / count)
    }
    signal?.throwIfAborted()
    return { name: seq.name + '-review.pdf', data: pdf(pages) }
  } finally {
    thumbnail.width = page.width = 0
  }
}
