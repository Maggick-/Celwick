import { clamp, editRow, frames, heldAt, serialize, parseProject } from './model.js'
import { copyCel, uid } from './rig.js'
import { stabilize } from './drawing.js'

const check = (ok, error) => {
  if (!ok) throw Error(error)
}
const mix = (x, y, t) => (t === 1 ? y : x + (y - x) * t)
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const blendPoint = (a, b, t) => a.map((v, i) => mix(v, b[i], t))
const validName = s => typeof s === 'string' && !!s.trim() && s.length <= 80
const validColor = s => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s)
export const pathTool = s => ['brush', 'eraser', 'line', 'polygon'].includes(s?.tool)

// A virtual bridge blocks the flood, without drawing a line or changing the
// original alpha. Read only the initial fence during both sweeps so bridges
// never grow new bridges in the second pass.
export function closeGaps(w, h, gap, isFence) {
  const barrier = new Uint8Array(w * h)
  function sweep(count, length, start, step) {
    for (let row = 0; row < count; row++) {
      let last = -1,
        pos = row * start
      for (let i = 0; i < length; i++, pos += step) {
        if (!isFence(pos)) continue
        if (last >= 0 && i - last <= gap + 1) {
          for (let j = 1; j < i - last; j++) barrier[pos - step * j] = 1
        }
        last = i
      }
    }
  }
  sweep(h, w, w, 1)
  sweep(w, h, 1, w)
  return barrier
}

// Vertex i of an unevenly sampled pencil stroke has no special relationship
// with vertex i of the next drawing. Match arc-length fractions instead.
export function resample(points, count, closed = false) {
  check(points.length && Number.isInteger(count) && count > 0 && count <= 16384, 'Choose a shorter stroke.')
  const path = closed ? [...points, points[0]] : points
  const lengths = [0]
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + distance(path[i - 1], path[i]))
  const total = lengths.at(-1)
  let j = 1
  return Array.from({ length: count }, (_, i) => {
    if (!total || !i) return [...points[0]]
    if (!closed && i === count - 1) return [...points.at(-1)]
    const pos = (total * i) / (closed ? count : count - 1)
    while (j < path.length - 1 && lengths[j] < pos) j++
    return blendPoint(
      path[j - 1],
      path[j],
      clamp((pos - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1), 0, 1)
    )
  })
}
export function compatible(a, b) {
  return (
    pathTool(a) &&
    pathTool(b) &&
    (a.tool === 'polygon') === (b.tool === 'polygon') &&
    (a.tool === 'eraser') === (b.tool === 'eraser') &&
    (a.plane || 'ink') === (b.plane || 'ink')
  )
}
export function interpolateStroke(a, b, t, reverse = false) {
  check(compatible(a, b), 'Choose two outlines or two filled paths on the same plane.')
  check(t >= 0 && t <= 1, 'Choose a proportion between the drawings.')
  const closed = a.tool === 'polygon'
  const count = Math.max(a.points.length, b.points.length, closed ? 24 : 2)
  const from = resample(a.points, count, closed)
  const to = resample(reverse ? [...b.points].reverse() : b.points, count, closed)
  return {
    ...a,
    tool: a.tool === 'line' && b.tool === 'brush' ? 'brush' : a.tool,
    points: from.map((pt, i) => blendPoint(pt, to[i], t)),
    size: mix(a.size, b.size, t),
    opacity: mix(a.opacity, b.opacity, t)
  }
}
export function breakdown(p, index, frame, source, dest, target, amount, reverse = false) {
  const row = p.layers[index]
  check(!row.locked, 'Unlock the drawing layer first.')
  const start = heldAt(row.cels, frame)
  const end = frames(row.cels).find(f => f > start)
  check(
    Number.isInteger(target) && start < target && target < end,
    'Choose an unused frame between adjacent drawings.'
  )
  const a = row.cels[start],
    b = row.cels[end]
  const next = interpolateStroke(a.strokes[source], b.strokes[dest], amount, reverse)
  const cel = copyCel(a)
  delete cel.strip
  cel.strokes = a.strokes.map((s, i) => (i === source ? next : s))
  return editRow(p, index, r => (r.cels[target] = cel))
}

// Keep endpoints and pressure corners when reducing a freehand trace. Cut
// nearly collinear samples in passes so long paths need no recursive stack.
function simplify(points, tolerance) {
  let samples = points
  for (let pass = 0; pass < 8 && samples.length > 2; pass++) {
    const next = [samples[0]]
    for (let j = 1; j < samples.length - 1; j++) {
      const a = next.at(-1),
        b = samples[j],
        c = samples[j + 1]
      const dx = c[0] - a[0],
        dy = c[1] - a[1]
      const t = clamp(((b[0] - a[0]) * dx + (b[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1)
      const projected = blendPoint(a, c, t)
      if (distance(b, projected) <= tolerance && Math.abs(projected[2] - b[2]) < 0.035) {
        if (j < samples.length - 2) next.push(samples[++j])
      } else next.push(b)
    }
    next.push(samples.at(-1))
    if (next.length === samples.length) break
    samples = next
  }
  return samples
}
export function cleanStroke(stroke, op, { index = 0, width = 1, spread = 0, tolerance = 1 } = {}) {
  check(pathTool(stroke), 'Pick a brush mark, eraser trace, line or filled path.')
  let { points, tool } = stroke
  if (op === 'smooth') points = stabilize(points, 65)
  else if (op === 'simplify') {
    const next = simplify(points, tolerance)
    if (tool !== 'polygon' || next.length >= 3) points = next
  } else if (op === 'reverse') points = [...points].reverse()
  else {
    check(tool !== 'polygon', 'Only open strokes support widths.')
    check(['even', 'width', 'taper'].includes(op), 'Choose a cleanup operation.')
    if (tool === 'line') tool = 'brush'
    if (op === 'taper' && points.length < 8 && points.length > 1) points = resample(points, 12)
    points = points.map(([x, y, p], i) => {
      if (op === 'width') {
        const weight = clamp(1 - Math.abs(index - i) / (spread + 1), 0, 1)
        return [x, y, mix(p, clamp(width, 0, 1), weight)]
      }
      if (op === 'taper')
        return [
          x,
          y,
          p * clamp(0.1 + (Math.min(i, points.length - 1 - i) * 4) / Math.max(points.length - 1, 1), 0.1, 1)
        ]
      return [x, y, 1]
    })
  }
  return { ...stroke, tool, points }
}

export function validateVariants(p) {
  const entries = p.variants
  if (entries === undefined) return
  const names = new Set()
  check(Array.isArray(entries) && entries.length <= 24, 'Invalid palette variants.')
  for (const v of entries) {
    check(
      validName(v?.name) && !names.has(v.name) && Array.isArray(v.colors) && v.colors.length <= 60,
      'Invalid palette variant.'
    )
    names.add(v.name)
    const ids = new Set()
    for (const c of v.colors) {
      check(
        validColor(c?.color) && !ids.has(c.id) && p.palette.some(s => s.id === c.id),
        'Invalid variant swatch.'
      )
      ids.add(c.id)
    }
  }
}
export function saveVariant(p, name, replace = false) {
  name = name.trim()
  check(validName(name), 'Enter a name for this palette.')
  const variants = [...(p.variants || [])]
  const found = variants.findIndex(v => v.name === name)
  check(found === -1 || replace, 'That name is in use. Choose Update to replace it.')
  const colors = p.palette.map(({ id, color }) => ({ id, color }))
  if (found === -1) variants.push({ name, colors })
  else variants[found] = { name, colors }
  const next = { ...p, variants }
  validateVariants(next)
  return next
}
export function applyVariant(p, name) {
  const snapshot = p.variants?.find(v => v.name === name)
  check(snapshot, 'Choose a saved palette.')
  const colors = new Map(snapshot.colors.map(c => [c.id, c.color]))
  return { ...p, palette: p.palette.map(s => (colors.has(s.id) ? { ...s, color: colors.get(s.id) } : s)) }
}

// v3 templates carry only the swatches used by the exported character. Import
// into a fresh namespace so a costume change cannot recolor unrelated layers.
export function templatePalette(p, layers) {
  if (!p.variants?.length) return
  const used = new Set()
  for (const row of layers)
    for (const cel of [...Object.values(row.cels), ...row.library]) {
      for (const stroke of cel.strokes) if (stroke.swatch) used.add(stroke.swatch)
    }
  if (!used.size) return
  const selected = c => used.has(c.id)
  return {
    palette: p.palette.filter(selected),
    variants: p.variants.map(v => ({ ...v, colors: v.colors.filter(selected) }))
  }
}
export function importPalette(p, tpl) {
  const imported = templatePalette(tpl, tpl.layers)
  if (!imported) return
  const map = new Map(imported.palette.map(s => [s.id, uid()]))
  const remap = c => ({ ...c, id: map.get(c.id) })
  const palette = [...p.palette, ...imported.palette.map(remap)]
  check(palette.length <= 60, 'The rig needs more swatches than the palette can hold.')
  const variants = [...(p.variants || [])]
  for (const v of imported.variants) {
    const i = variants.findIndex(it => it.name === v.name)
    const colors = v.colors.map(remap)
    if (i < 0) variants.push({ name: v.name, colors })
    else variants[i] = { name: v.name, colors: [...variants[i].colors, ...colors] }
  }
  const project = { ...p, palette, variants }
  validateVariants(project)
  return {
    project,
    adapt: cel => ({
      ...cel,
      strokes: cel.strokes.map(s => (s.swatch ? { ...s, swatch: map.get(s.swatch) } : s))
    })
  }
}

export const defaultStrip = () => ({ axis: 'right', root: 10, middleX: 0, middleY: 0, tipX: 0, tipY: 0 })
export function validateStrip(strip) {
  if (strip === undefined) return
  check(
    ['right', 'left', 'down', 'up'].includes(strip?.axis) &&
      Number.isFinite(strip.root) &&
      strip.root >= 0 &&
      strip.root <= 95 &&
      ['middleX', 'middleY', 'tipX', 'tipY'].every(
        k => Number.isFinite(strip[k]) && Math.abs(strip[k]) <= 100000
      ),
    'Invalid strip controls.'
  )
}
export function stripSpace(cel, strip) {
  validateStrip(strip)
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const s of cel.strokes)
    if (pathTool(s))
      for (const [x, y] of s.points) {
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
  check(Number.isFinite(left), 'Draw a line, brush stroke or filled path on this cel first.')
  const horizontal = ['right', 'left'].includes(strip.axis)
  const sign = ['left', 'up'].includes(strip.axis) ? -1 : 1
  const low = horizontal ? left : top,
    high = horizontal ? right : bottom
  check(high - low >= 1, 'Choose a different direction or a longer path.')
  const base = sign === 1 ? low : high
  const start = base + (sign * (high - low) * strip.root) / 100
  const length = sign * (high - low) * (1 - strip.root / 100)
  const parameter = ([x, y]) => clamp(((horizontal ? x : y) - start) / length, 0, 1)
  const rest = t =>
    horizontal ? [start + length * t, (top + bottom) / 2] : [(left + right) / 2, start + length * t]
  // Compact two-control weights, with zero tangent at the seam and both
  // handles. Points behind the shared root remain exactly fixed.
  function delta(t) {
    const u = t < 0.5 ? 2 * t : 2 * t - 1
    const k = u * u * (3 - 2 * u)
    return t < 0.5
      ? [strip.middleX * k, strip.middleY * k]
      : [mix(strip.middleX, strip.tipX, k), mix(strip.middleY, strip.tipY, k)]
  }
  return { rest, parameter, delta, left, right, top, bottom, horizontal, length }
}
export function bendCel(cel, strip, amount = 1) {
  const { parameter, delta, length } = stripSpace(cel, strip)
  const result = copyCel(cel)
  delete result.strip
  let budget = 0
  result.strokes = cel.strokes.map(s => {
    if (!pathTool(s)) return s
    // Insert samples along long straight spans, retaining all original corners.
    const points = []
    for (let i = 0; i < s.points.length; i++) {
      const a = s.points[i],
        b = s.points[(i + 1) % s.points.length]
      const hasNext = i + 1 < s.points.length || s.tool === 'polygon'
      const n = hasNext ? clamp(Math.ceil((distance(a, b) / Math.abs(length)) * 24), 1, 64) : 1
      budget += n
      check(budget <= 1500000, 'This drawing has too many points to bend. Simplify it first.')
      for (let j = 0; j < n; j++) {
        const pt = j === 0 ? a : blendPoint(a, b, j / n)
        const [dx, dy] = delta(parameter(pt))
        points.push([pt[0] + dx * amount, pt[1] + dy * amount, pt[2]])
      }
    }
    return { ...s, tool: s.tool === 'line' ? 'brush' : s.tool, points }
  })
  return result
}
export function bakeStrip(p, index, frame, strip, count = 0, step = 1, loop = false) {
  const row = p.layers[index],
    start = heldAt(row.cels, frame)
  check(!row.locked, 'Unlock this drawing first.')
  check(
    start && Number.isInteger(count) && count >= 0 && count <= 48 && [1, 2, 4].includes(step),
    'Choose up to 48 drawings on ones, twos or fours.'
  )
  check(!loop || !count || count >= 2, 'A return to rest needs at least two drawings.')
  const source = row.cels[start]
  stripSpace(source, strip)
  const end = frame + step * count
  check(end <= p.length, 'The motion runs past the end of the shot.')
  check(
    !frames(row.cels).some(f => f > frame && f <= end),
    'This would overwrite another exposure. Shorten the motion.'
  )
  const next = editRow(p, index, r => {
    // Preserve the undeformed drawing. A linked source shares the editable recipe.
    const recipe = { ...source, strip: { ...strip } }
    for (const f of Object.keys(r.cels)) if (r.cels[f].id === source.id) r.cels[f] = recipe
    r.library = r.library.map(c => (c.id === source.id ? recipe : c))
    let budget = 0
    for (let n = 1; n <= count; n++) {
      const t = n / count
      const amount = loop ? Math.sin(Math.PI * t) ** 2 : t * t * (3 - 2 * t)
      const cel = loop && n === count ? copyCel(source) : bendCel(source, strip, amount)
      delete cel.strip
      budget += cel.strokes.reduce((a, s) => a + s.points.length, 0)
      check(budget <= 1500000, 'This bake generates too many points. Use fewer drawings.')
      r.cels[frame + step * n] = cel
    }
  })
  parseProject(serialize(next))
  return next
}
