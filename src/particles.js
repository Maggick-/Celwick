import { blank, layer, drawing, clamp, parseProject, serialize } from './model.js'
import { copyPlane } from './space19.js'

const check = (ok, message) => {
  if (!ok) throw Error(message)
}
const presets = ['dust', 'petal', 'snow', 'art']
export const limits = {
  start: [1, 480],
  duration: [1, 120],
  count: [1, 64],
  seed: [0, 999999999],
  size: [1, 500],
  x: [-20000, 20000],
  y: [-20000, 20000],
  spread: [0, 5000],
  wind: [-5000, 5000],
  lift: [-5000, 5000],
  gravity: [-5000, 5000],
  spin: [-1440, 1440]
}

export function validateParticles(value) {
  if (value === undefined) return
  check(
    value &&
      presets.includes(value.kind) &&
      [1, 2, 4].includes(value.step) &&
      typeof value.color === 'string' &&
      /^#[0-9a-f]{6}$/i.test(value.color) &&
      Object.entries(limits).every(
        ([name, [min, max]]) => Number.isInteger(value[name]) && value[name] >= min && value[name] <= max
      ),
    'Invalid particle settings.'
  )
}

export function particlePreset(p, frame, kind = 'dust') {
  const { width: w, height: h } = p
  const drop = kind === 'snow' || kind === 'petal'
  return {
    kind,
    start: frame,
    duration: Math.min(p.length - frame + 1, drop ? Math.round(1.8 * p.fps) : Math.ceil(0.55 * p.fps), 120),
    count: kind === 'snow' ? 36 : drop ? 18 : 5,
    step: 1,
    seed: 173,
    x: Math.round(w * 0.5),
    y: Math.round(h * (drop ? 0.09 : 0.75)),
    size: kind === 'snow' ? 9 : 25,
    spread: Math.round(w * (drop ? 0.49 : 0.12)),
    wind: Math.round(w * (drop ? 0.18 : -0.03)),
    lift: Math.round(h * (drop ? -0.32 : 0.44)),
    gravity: Math.round(h * (drop ? 0.52 : 0.49)),
    spin: kind === 'snow' ? 20 : 310,
    color: kind === 'snow' ? '#e9f9ff' : kind === 'petal' ? '#ff98a4' : '#ffdfa1'
  }
}

export function scaleParticles(recipe, k, dx, dy) {
  const next = { ...recipe }
  for (const key of ['x', 'y', 'size', 'spread', 'wind', 'lift', 'gravity']) {
    next[key] = clamp(Math.round(next[key] * k + (key === 'x' ? dx : key === 'y' ? dy : 0)), ...limits[key])
  }
  return next
}

// These small local shapes are copied into ordinary, editable vector cels.
const shapes = {
  dust: [
    [-0.48, 0.17],
    [-0.39, -0.23],
    [0.14, -0.35],
    [0.52, -0.09],
    [0.32, 0.21],
    [-0.16, 0.36]
  ],
  petal: [
    [-0.51, 0.04],
    [-0.37, -0.18],
    [-0.19, -0.26],
    [0.19, -0.22],
    [0.48, -0.12],
    [0.33, 0.02],
    [0.48, 0.14],
    [0.14, 0.24],
    [-0.14, 0.24],
    [-0.35, 0.18]
  ],
  snow: Array.from({ length: 10 }, (_, i) => [
    0.5 * Math.cos((i * Math.PI) / 5),
    0.5 * Math.sin((i * Math.PI) / 5)
  ])
}
const checkArt = s => ['polygon', 'line', 'brush'].includes(s.tool)
export function particleSource(p, index, frame) {
  const row = p.layers[index]
  const cel = row.particles?.kind === 'art' ? row.library[0] : drawing(row, frame)
  return cel?.strokes.filter(checkArt) ?? []
}

function stamp(recipe, source) {
  if (recipe.kind !== 'art')
    return [
      {
        tool: 'polygon',
        size: 1,
        opacity: 100,
        color: recipe.color,
        points: shapes[recipe.kind].map(([x, y]) => [x, y, 1])
      }
    ]
  check(source?.length && source.every(checkArt), 'Use a drawing with a brush stroke, line or filled path.')
  const total = source.reduce((n, s) => n + s.points.length, 0)
  check(
    total <= 2048 && source.length <= 64,
    'Choose a simpler stamp with up to 64 strokes and 2,048 points.'
  )
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity,
    largest = 1
  for (const s of source) {
    largest = Math.max(largest, s.size)
    for (const [x, y] of s.points) {
      left = Math.min(x, left)
      right = Math.max(x, right)
      top = Math.min(y, top)
      bottom = Math.max(y, bottom)
    }
  }
  const width = Math.max(right - left, bottom - top, largest)
  return source.map(s => ({
    ...s,
    size: s.size / width,
    points: s.points.map(([x, y, p]) => [
      (x - (left + right) / 2) / width,
      (y - (top + bottom) / 2) / width,
      p
    ])
  }))
}

// Each particle owns a deterministic random stream. Position at time t is
// evaluated from birth conditions rather than integrated from a prior frame.
function stream(seed, id) {
  let n = (seed + Math.imul(id + 1, 0x9e3779b9)) | 0
  return () => {
    n = (n + 0x6d2b79f5) | 0
    let v = Math.imul(n ^ (n >>> 15), 1 | n)
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v)
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}
const round = value => Math.round(value * 1000) / 1000
export function particleDrawing(recipe, source, elapsed) {
  validateParticles(recipe)
  check(
    Number.isInteger(elapsed) && elapsed >= 0 && elapsed < recipe.duration,
    'Choose a frame in the particle pass.'
  )
  const marks = stamp(recipe, source)
  const time = (Math.floor(elapsed / recipe.step) * recipe.step) / Math.max(1, recipe.duration - 1)
  const falling = recipe.kind === 'snow' || recipe.kind === 'petal'
  const strokes = []
  for (let i = 0; i < recipe.count; i++) {
    const r = stream(recipe.seed, i)
    const side = r() * 2 - 1
    const drift = 0.7 + r() * 0.6
    const lift = 0.58 + r() * 0.67
    const size = recipe.size * (0.45 + r() * 0.76) * (falling ? 1 : 1 - 0.45 * time)
    const angle = (r() - 0.5 + ((time * recipe.spin) / 180) * (r() * 2 - 1)) * Math.PI
    const u = Math.cos(angle) * size,
      v = Math.sin(angle) * size
    const x =
      recipe.x +
      recipe.spread * side * (falling ? 1 : 0.06 + time) +
      recipe.wind * drift * time +
      (falling ? recipe.size * Math.sin(time * 7 + r() * 5) * 1.5 : 0)
    const y =
      recipe.y +
      (falling ? recipe.size * (r() - 0.5) * 6 : recipe.size * (r() - 0.5) * 0.27) -
      recipe.lift * lift * time +
      recipe.gravity * time * time
    for (const mark of marks) {
      strokes.push({
        ...mark,
        size: mark.tool === 'polygon' ? 1 : clamp(round(mark.size * size), 1, 150),
        opacity: clamp(Math.round(mark.opacity * clamp((1.05 - time) * 3, 0, 1)), 1, 100),
        points: mark.points.map(([a, b, p]) => [round(x + a * u - b * v), round(y + a * v + b * u), p])
      })
    }
  }
  return { ...blank(), strokes }
}
export function bakeParticles(p, index, recipe, source, hidePrevious = false) {
  validateParticles(recipe)
  check(p.layers.length < 48, 'Remove a layer before adding a particle pass.')
  const origin = p.layers[index]
  check(origin, 'Choose a source layer.')
  check(
    recipe.start + recipe.duration - 1 <= p.length,
    'The pass ends after this shot. Shorten the duration.'
  )
  const vertices = stamp(recipe, source).reduce((sum, s) => sum + s.points.length, 0)
  check(
    vertices * recipe.count * Math.ceil(recipe.duration / recipe.step) <= 320000,
    'Reduce the count or duration, or use a larger frame step.'
  )
  const row = layer('Particles · ' + recipe.kind, index)
  row.depth = origin.depth
  row.particles = { ...recipe }
  row.cels = {}
  if (recipe.kind === 'art')
    row.library = [{ ...blank(), name: 'Particle source', strokes: structuredClone(source) }]
  for (let offset = 0; offset < recipe.duration; offset += recipe.step)
    row.cels[recipe.start + offset] = particleDrawing(recipe, source, offset)
  if (recipe.start + recipe.duration <= p.length) row.cels[recipe.start + recipe.duration] = blank()
  const layers = [...p.layers]
  if (hidePrevious && !origin.locked) layers[index] = { ...origin, visible: false }
  layers.splice(index, 0, row)
  const next = { ...copyPlane(p, index, row.id), layers }
  parseProject(serialize(next))
  return next
}
