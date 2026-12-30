import { drawing, editRow } from './model.js'
import { inBranch, writeCel } from './rig.js'
export const planes = ['ink', 'paint', 'overlay', 'underlay', 'boundary']
const check = (ok, message) => {
  if (!ok) throw Error(message)
}
export function validateInk(row, ids) {
  check(row.hideInk === undefined || typeof row.hideInk === 'boolean', 'Invalid ink visibility.')
  if (row.overrides === undefined) return
  const seen = new Set()
  check(Array.isArray(row.overrides) && row.overrides.length <= 60, 'Invalid local palette.')
  for (const c of row.overrides) {
    check(
      c &&
        ids.has(c.id) &&
        !seen.has(c.id) &&
        typeof c.color === 'string' &&
        /^#[a-f0-9]{6}$/i.test(c.color),
      'Invalid local swatch.'
    )
    seen.add(c.id)
  }
}
export function validateGrain(s) {
  if (s.grain === undefined) return
  const g = s.grain
  check(
    g &&
      Number.isInteger(g.mix) &&
      g.mix >= 1 &&
      g.mix <= 100 &&
      Number.isInteger(g.scale) &&
      g.scale >= 10 &&
      g.scale <= 500 &&
      (['graphite', 'bristle'].includes(g.tile) ||
        (typeof g.tile === 'string' && /^[0-9a-f]{512}$/.test(g.tile))),
    'Invalid pencil texture.'
  )
}

export function localPalette(p, row) {
  if (!row?.overrides?.length) return p.palette
  const colors = new Map(row.overrides.map(c => [c.id, c.color]))
  return p.palette.map(c => (colors.has(c.id) ? { ...c, color: colors.get(c.id) } : c))
}

export function override(p, index, id, color, branch) {
  check(
    p.palette.some(c => c.id === id),
    'Choose a project swatch.'
  )
  const layers = p.layers.map((row, i) => {
    if (i !== index && !(branch && inBranch(p, i, index))) return row
    check(!row.locked, 'Unlock ' + row.name + ' first.')
    const overrides = (row.overrides || []).filter(c => c.id !== id)
    if (color) overrides.push({ id, color })
    const result = { ...row, overrides }
    validateInk(result, new Set(p.palette.map(c => c.id)))
    return result
  })
  return { ...p, layers }
}

export function boundaries(p, index, f, mode) {
  const row = p.layers[index],
    cel = drawing(row, f)
  check(!row.locked && cel, 'Select a drawing on an unlocked layer.')
  const strokes = cel.strokes.filter(s => s.plane !== 'boundary')
  if (mode === 'derive') {
    const copies = strokes
      .filter(s => (s.plane ?? 'ink') === 'ink' && ['line', 'rect', 'ellipse', 'brush'].includes(s.tool))
      .map(s => ({
        plane: 'boundary',
        tool: s.tool,
        size: 1.5,
        color: '#ffba41',
        opacity: 100,
        points: s.points.map(([x, y]) => [x, y, 1])
      }))
    check(copies.length, 'Draw an ink line, rectangle, ellipse or brush contour first.')
    strokes.push(...copies)
  }
  return editRow(p, index, r => writeCel(r, f, { ...cel, strokes }))
}

// Each monochrome tile holds 32 columns and 16 rows of four-bit density.
// Arc length carries the texture phase across successive stroke segments.
function tileData(grain, color) {
  const img = new ImageData(32, 16),
    d = img.data
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16))
  let random = 8533
  for (let i = 0; i < 512; i++) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    const noise = random / 2 ** 32
    const value =
      grain.tile === 'graphite'
        ? Math.pow(noise, 0.8)
        : grain.tile === 'bristle'
          ? [2, 5, 7, 12, 13].includes(i >> 5)
            ? 0.06
            : 1 - noise * 0.4
          : parseInt(grain.tile[i], 16) / 15
    d.set(rgb, i * 4)
    d[i * 4 + 3] = 255 * (1 - ((1 - value) * grain.mix) / 100)
  }
  return img
}
export function grainTile(data) {
  check(data.length === 2048, 'Use a 32 × 16 texture sample.')
  let tile = ''
  for (let i = 0; i < data.length; i += 4) {
    const w = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    tile += Math.round(((1 - w / 255) * data[i + 3]) / 17).toString(16)
  }
  return tile
}
export function texturedStroke(g, s, color) {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 16
  c.getContext('2d').putImageData(tileData(s.grain, color), 0, 0)
  const pat = g.createPattern(c, 'repeat')
  const unit = Math.max(0.05, (s.size * s.grain.scale) / 1600)
  let phase = 0
  const points = s.points
  if (points.length === 1) {
    const [x, y, r] = points[0]
    g.fillStyle = pat
    g.beginPath()
    g.arc(x, y, r * s.size * 0.5, 0, 2 * Math.PI)
    g.fill()
  }
  // Meet at the bisector of each bend. A round cap on every internal
  // sample would repeatedly overpaint pale grain on a slow pen stroke.
  const join = (i, r, angle) => {
    if (i === 0 || i === points.length - 1) return 0
    const [x, y] = points[i - 1],
      [u, v] = points[i + 1]
    const turn = Math.atan2(v - y, u - x) - angle
    return Math.max(-r, Math.min(r, Math.tan(turn) * r))
  }
  for (let i = 1; i < points.length; i++) {
    const [x, y, p] = points[i - 1],
      [u, v, q] = points[i]
    const length = Math.hypot(u - x, v - y)
    if (length < 1e-4) continue
    const a = (s.size * p) / 2,
      b = (s.size * q) / 2
    const angle = Math.atan2(v - y, u - x)
    const start = join(i - 1, a, angle),
      end = join(i, b, angle)
    const height = unit * Math.max(0.05, (p + q) / 2)
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    pat.setTransform(new DOMMatrix([unit, 0, 0, height, -phase, -height * 8]))
    g.fillStyle = pat
    g.beginPath()
    g.moveTo(start, -a)
    g.lineTo(length + end, -b)
    if (i === points.length - 1) g.arc(length, 0, b, -Math.PI / 2, Math.PI / 2)
    else g.lineTo(length - end, b)
    g.lineTo(-start, a)
    if (i === 1) g.arc(0, 0, a, Math.PI / 2, Math.PI * 1.5)
    g.closePath()
    g.fill()
    g.restore()
    phase = (phase + length) % (unit * 32)
  }
  c.width = 0
}

export function cleanPaper(data, threshold, softness) {
  for (let i = 0; i < data.length; i += 4) {
    const y = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
    const alpha = softness ? Math.min(1, Math.max(0, (threshold - y) / softness)) : Number(y < threshold)
    data[i] = data[i + 1] = data[i + 2] = 0
    data[i + 3] = Math.round(data[i + 3] * alpha)
  }
  return data
}
// Similarity registration without shear. Targets and source marks are in fitted scene pixels.
export function registration(source, target) {
  const delta = pair => [pair[1][0] - pair[0][0], pair[1][1] - pair[0][1]]
  const [x, y] = delta(source),
    [u, v] = delta(target),
    norm = x * x + y * y
  check(norm >= 16 && u * u + v * v >= 16, 'Keep each pair of marks at least four pixels apart.')
  const a = (x * u + y * v) / norm,
    b = (x * v - y * u) / norm
  const [sx, sy] = source[0],
    [tx, ty] = target[0]
  return [a, b, -b, a, tx - a * sx + b * sy, ty - b * sx - a * sy]
}
