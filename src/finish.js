import { clamp, editRow, frames, heldAt, serialize, parseProject } from './model.js'
import { copyCel, copyLayer, isPart, uid } from './rig.js'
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
// Landmark indices always address the original drawings. The traversal order
// is allowed to wrap once on a closed shape, anchored at its first pair.
export function landmarkPaths(a, b, pairs, reverse = false) {
  check(Array.isArray(pairs) && pairs.length > 0 && pairs.length <= 24, 'Choose one to 24 landmark pairs.')
  const closed = a.tool === 'polygon'
  const n = a.points.length,
    m = b.points.length
  const order = pairs.map(pair => {
    check(
      Array.isArray(pair) && pair.length === 2 && pair.every(Number.isInteger),
      'Choose two point numbers.'
    )
    const [i, j] = pair
    check(i >= 0 && i < n && j >= 0 && j < m, 'Point number outside the path.')
    return [i, reverse ? m - 1 - j : j]
  })
  let from = a.points,
    to = reverse ? [...b.points].reverse() : b.points
  if (closed) {
    const [x, y] = order[0]
    from = from.slice(x).concat(from.slice(0, x + 1))
    to = to.slice(y).concat(to.slice(0, y + 1))
    for (const pair of order) {
      pair[0] = (pair[0] - x + n) % n
      pair[1] = (pair[1] - y + m) % m
    }
    order.push([n, m])
  } else {
    check(
      order.every(([x, y]) => x > 0 && y > 0 && x < n - 1 && y < m - 1),
      'Open path endpoints already match. Choose inside points.'
    )
    order.unshift([0, 0])
    order.push([n - 1, m - 1])
  }
  order.sort((x, y) => x[0] - y[0])
  const x = [],
    y = []
  for (let i = 1; i < order.length; i++) {
    const [u, v] = order[i - 1],
      [s, t] = order[i]
    check(s > u && t > v, 'Landmarks must be distinct and in path order. Try reversing the target.')
    const count = Math.max(s - u, t - v) + 1
    check(x.length + count - 1 <= 16384, 'Choose shorter strokes.')
    // Match distances within each pair of landmarks. No global redistribution
    // can move a selected corner or its pressure along the path.
    x.push(...resample(from.slice(u, s + 1), count).slice(0, -1))
    y.push(...resample(to.slice(v, t + 1), count).slice(0, -1))
  }
  if (!closed) {
    x.push(from.at(-1))
    y.push(to.at(-1))
  }
  return [x, y]
}

export function suggestReverse(a, b) {
  if (a.tool === 'polygon' || a.points.length < 2 || b.points.length < 2) return false
  const first = resample(a.points, 16),
    last = resample(b.points, 16)
  const cost = reverse =>
    first.reduce((sum, pt, i) => sum + distance(pt, last[reverse ? 15 - i : i]) ** 2, 0)
  return cost(true) < cost(false)
}

export function interpolateStroke(a, b, t, reverse = false, pairs = []) {
  check(compatible(a, b), 'Choose two outlines or two filled paths on the same plane.')
  check(t >= 0 && t <= 1, 'Choose a proportion between the drawings.')
  const closed = a.tool === 'polygon'
  const count = Math.max(a.points.length, b.points.length, closed ? 24 : 2)
  const [from, to] = pairs.length
    ? landmarkPaths(a, b, pairs, reverse)
    : [
        resample(a.points, count, closed),
        resample(reverse ? [...b.points].reverse() : b.points, count, closed)
      ]
  return {
    ...a,
    tool: a.tool === 'line' && b.tool === 'brush' ? 'brush' : a.tool,
    points: from.map((pt, i) => blendPoint(pt, to[i], t)),
    size: mix(a.size, b.size, t),
    opacity: mix(a.opacity, b.opacity, t)
  }
}
export function breakdown(p, index, frame, source, dest, target, amount, reverse = false, pairs = []) {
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
  const next = interpolateStroke(a.strokes[source], b.strokes[dest], amount, reverse, pairs)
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
// Insert boundary samples so the feather radius survives sparse lines too.
function widthByLength(points, index, width, radius) {
  check(
    Number.isFinite(radius) && radius > 0 && radius <= 10000,
    'Choose a feather distance of 1 to 10,000 pixels.'
  )
  check(points[index], 'Choose a point on the path.')
  const d = [0]
  for (let i = 1; i < points.length; i++) d.push(d[i - 1] + distance(points[i], points[i - 1]))
  const result = [],
    center = d[index]
  for (const [i, pt] of points.entries()) {
    const a = points[i - 1]
    if (a)
      for (const edge of [center - radius, center + radius]) {
        if (d[i - 1] < edge && edge < d[i])
          result.push(blendPoint(a, pt, (edge - d[i - 1]) / (d[i] - d[i - 1])))
      }
    const w = clamp(1 - Math.abs(center - d[i]) / radius, 0, 1)
    result.push([pt[0], pt[1], mix(pt[2], clamp(width, 0, 1), w)])
  }
  return result
}
export function cleanStroke(
  stroke,
  op,
  { index = 0, width = 1, spread = 0, radius = 0, tolerance = 1 } = {}
) {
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
    if (op === 'width' && radius)
      return { ...stroke, tool, points: widthByLength(points, index, width, radius) }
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
export function templatePalette(p, layers, keep = false) {
  if (!keep && !p.keepSwatches && !p.variants?.length && !layers.some(r => r.overrides?.length)) return
  const used = new Set()
  for (const row of layers) for (const c of row.overrides || []) used.add(c.id)
  for (const row of layers)
    for (const cel of [...Object.values(row.cels), ...row.library]) {
      for (const stroke of cel.strokes) if (stroke.swatch) used.add(stroke.swatch)
    }
  if (!used.size) return
  const selected = c => used.has(c.id)
  return {
    palette: p.palette.filter(selected),
    variants: (p.variants || []).map(v => ({ ...v, colors: v.colors.filter(selected) }))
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
    remap,
    adapt: cel => ({
      ...cel,
      strokes: cel.strokes.map(s => (s.swatch ? { ...s, swatch: map.get(s.swatch) } : s))
    })
  }
}

export const defaultStrip = () => ({ axis: 'right', root: 10, middleX: 0, middleY: 0, tipX: 0, tipY: 0 })
const cells = 64
const stride = cells + 1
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
  for (const key of ['curlX', 'curlY'])
    if (strip[key] !== undefined)
      check(Number.isFinite(strip[key]) && Math.abs(strip[key]) <= 100000, 'Invalid strip curl.')
  if (strip.weights !== undefined)
    check(
      Array.isArray(strip.weights) &&
        strip.weights.length === stride * stride &&
        strip.weights.every(n => Number.isInteger(n) && n >= 0 && n <= 100),
      'Invalid strip weights.'
    )
  if (strip.timing !== undefined)
    check(
      Number.isInteger(strip.timing?.count) &&
        strip.timing.count > 0 &&
        strip.timing.count <= 48 &&
        [1, 2, 4].includes(strip.timing.step) &&
        typeof strip.timing.loop === 'boolean',
      'Invalid strip timing.'
    )
}

// The weights are in rest-space coordinates normalized to the artwork. The
// map follows a resized rig and can be sampled between original path points.
export function paintWeight(space, weights, point, radius, value) {
  check(
    Number.isFinite(radius) && radius > 0 && Number.isInteger(value) && value >= 0 && value <= 100,
    'Check weight brush settings.'
  )
  const next = weights ? [...weights] : Array(stride * stride).fill(100)
  const { left, right, top, bottom } = space
  for (let j = 0; j < stride; j++)
    for (let i = 0; i < stride; i++) {
      const x = mix(left, right, i / cells),
        y = mix(top, bottom, j / cells)
      const distance = Math.hypot(x - point[0], y - point[1])
      if (distance > radius) continue
      const t = clamp((1 - distance / radius) * 2, 0, 1)
      const k = i + j * stride
      next[k] = Math.round(mix(next[k], value, t * t * (3 - 2 * t)))
    }
  return next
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
  function weight([x, y]) {
    if (!strip.weights) return 1
    const u = clamp((x - left) / (right - left || 1), 0, 1) * cells,
      v = clamp((y - top) / (bottom - top || 1), 0, 1) * cells
    const i = Math.min(Math.floor(u), cells - 1),
      j = Math.min(Math.floor(v), cells - 1),
      k = i + j * stride
    const row = n => mix(strip.weights[n], strip.weights[n + 1], u - i)
    return mix(row(k), row(k + stride), v - j) / 100
  }
  // Curl contributes only on the outer half, preserving all earlier files
  // when zero. The pinned root takes precedence over the weight map.
  function delta(t) {
    const u = t < 0.5 ? 2 * t : 2 * t - 1
    const k = u * u * (3 - 2 * u)
    if (t < 0.5) return [strip.middleX * k, strip.middleY * k]
    const peak = 1 - Math.abs(2 * u - 1)
    const gain = peak * peak * (3 - 2 * peak)
    return [
      mix(strip.middleX, strip.tipX, k) + (strip.curlX || 0) * gain,
      mix(strip.middleY, strip.tipY, k) + (strip.curlY || 0) * gain
    ]
  }
  return { rest, parameter, delta, weight, left, right, top, bottom, horizontal, length }
}
export function bendCel(cel, strip, amount = 1) {
  const { parameter, delta, length, weight } = stripSpace(cel, strip)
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
      const n = hasNext
        ? clamp(Math.ceil((distance(a, b) / Math.abs(length)) * (strip.weights ? 64 : 24)), 1, 64)
        : 1
      budget += n
      check(budget <= 1500000, 'This drawing has too many points to bend. Simplify it first.')
      for (let j = 0; j < n; j++) {
        const pt = j === 0 ? a : blendPoint(a, b, j / n)
        const [dx, dy] = delta(parameter(pt))
        const force = amount * weight(pt)
        points.push([pt[0] + dx * force, pt[1] + dy * force, pt[2]])
      }
    }
    return { ...s, tool: s.tool === 'line' ? 'brush' : s.tool, points }
  })
  return result
}
// Revision takes keep all old drawings available on a hidden layer. Limit the
// command to ordinary drawing leaves so attachments and masks stay intact.
export function reviseStrip(p, index, frame, strip, count, step, loop) {
  const row = p.layers[index]
  check(!row.locked, 'Unlock the drawing layer first.')
  check(p.layers.length < 48, 'Remove a layer before creating a new take.')
  check(
    !row.isGroup &&
      !row.chain &&
      !isPart(p, row.id) &&
      !p.layers.some(r => r.parent === row.id || r.mask === row.id),
    'Choose a drawing layer without child layers, mask users or IK controls.'
  )
  const take = copyLayer(row)
  take.visible = true
  for (const f of frames(take.cels)) if (f > frame && f <= frame + count * step) delete take.cels[f]
  const layers = [...p.layers]
  layers.splice(index, 1, take, { ...row, visible: false })
  return bakeStrip({ ...p, layers }, index, frame, strip, count, step, loop)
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
