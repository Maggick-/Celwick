import { cardAt } from './cards.js'

const id = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
const named = o => id(o?.id) && typeof o.name === 'string' && o.name.trim() && o.name.length <= 80
const number = (v, max = 500) => Number.isFinite(v) && Math.abs(v) <= max
const axes = ['x', 'y', 'z', 'yaw']
const pose = g => g && axes.every(k => number(g[k], k === 'yaw' ? 720 : 500))
const requireSet = (ok, message) => {
  if (!ok) throw Error(message)
}

export function validateSets(s, length = 480) {
  const list = (key, max) => {
    const rows = s[key] === undefined ? [] : s[key]
    requireSet(
      Array.isArray(rows) &&
        rows.length <= max &&
        rows.every(named) &&
        new Set(rows.map(r => r.id)).size === rows.length,
      'Invalid or duplicate set ' + key + '.'
    )
    return rows
  }
  const groups = list('groups', 192),
    contacts = list('contacts', 64)
  if (s.shared !== undefined) requireSet(named(s.shared), 'Invalid set library identity.')
  for (const g of groups) {
    requireSet(
      pose(g) &&
        number(g.pivot?.x) &&
        number(g.pivot?.z) &&
        g.keys &&
        typeof g.keys === 'object' &&
        !Array.isArray(g.keys),
      'Invalid set group or pivot.'
    )
    for (const [frame, k] of Object.entries(g.keys)) {
      requireSet(
        /^[1-9]\d{0,2}$/.test(frame) &&
          Number(frame) <= length &&
          pose(k) &&
          ['hold', 'linear', 'ease'].includes(k.ease),
        'Invalid group key.'
      )
    }
  }
  for (const line of contacts)
    requireSet(
      ['x', 'z'].includes(line.axis) && number(line.origin) && number(line.y) && number(line.slope, 10),
      'Invalid shelf or floor slope.'
    )
  for (const c of s.cards) {
    if (s.shared) requireSet(id(c.uid), 'Assign identifiers to all cards before sharing a set.')
    if (c.group !== undefined)
      requireSet(
        groups.some(g => g.id === c.group),
        'The card group is missing.'
      )
    if (c.snap !== undefined)
      requireSet(
        contacts.some(g => g.id === c.snap),
        'The snap surface is missing.'
      )
    if (c.local !== undefined) requireSet(typeof c.local === 'boolean', 'Invalid shot override.')
    if (c.sequenceOnce !== undefined)
      requireSet(typeof c.sequenceOnce === 'boolean', 'Invalid sequence repeat.')
    if (c.sequence !== undefined)
      requireSet(
        Array.isArray(c.sequence) &&
          c.sequence.length > 0 &&
          c.sequence.length <= 480 &&
          c.sequence.some(v => v !== null) &&
          c.sequence.every(v => v === null || (Number.isInteger(v) && v >= 0 && v < s.images.length)),
        'Invalid frame in numbered card sequence.'
      )
  }
}

export function trimSets(s, length) {
  if (!s.groups) return s
  return {
    ...s,
    groups: s.groups.map(g => ({
      ...g,
      keys: Object.fromEntries(Object.entries(g.keys).filter(([n]) => +n <= length))
    }))
  }
}

export function groupAt(group, f) {
  const frames = Object.keys(group.keys).map(Number)
  if (!frames.length) return group
  const a = frames.findLast(n => n <= f),
    b = frames.find(n => n > f)
  const p = group.keys[a ?? b]
  if (!a || !b || p.ease === 'hold' || a === f) {
    const { x, y, z, yaw, ease } = p
    return { ...group, x, y, z, yaw, ease }
  }
  const t = (f - a) / (b - a),
    u = p.ease === 'ease' ? t * t * (3 - 2 * t) : t
  const result = { ...group, ease: p.ease }
  for (const key of axes) result[key] = p[key] + u * (group.keys[b][key] - p[key])
  return result
}
const groupOf = (s, c, f) => {
  const g = c?.group && s.groups?.find(g => g.id === c.group)
  return g && groupAt(g, f)
}
// Group transforms are offsets about a rest-space pivot. Card curves always
// stay in that rest space. A snap evaluates after rotation and translation.
function rotate(g, p, inverse = false) {
  if (!g) return { x: p.x, y: p.y, z: p.z }
  const { x, z } = g.pivot
  const dx = p.x - x - (inverse ? g.x : 0),
    dz = p.z - z - (inverse ? g.z : 0)
  const a = ((g.yaw * Math.PI) / 180) * (inverse ? -1 : 1)
  return {
    x: x + dx * Math.cos(a) + dz * Math.sin(a) + (inverse ? 0 : g.x),
    y: p.y + (inverse ? -g.y : g.y),
    z: z + dz * Math.cos(a) - dx * Math.sin(a) + (inverse ? 0 : g.z)
  }
}
export const localPoint = (s, c, f, pt) => rotate(groupOf(s, c, f), pt, true)
export function sequencePicture(c, f) {
  const i = Math.max(0, Math.floor((f - 1) / c.step))
  return c.sequence[c.sequenceOnce ? Math.min(i, c.sequence.length - 1) : i % c.sequence.length]
}
export function worldCard(s, raw, f) {
  if (!raw) return
  const { keys, ...c } = cardAt(raw, f)
  const g = groupOf(s, c, f)
  if (g) Object.assign(c, rotate(g, c), { yaw: c.yaw + g.yaw })
  if (raw.snap) {
    const line = s.contacts.find(a => a.id === raw.snap)
    c.y = line.y + (c[line.axis] - line.origin) * line.slope
  }
  if (raw.sequence) {
    const ref = sequencePicture(raw, f)
    if (ref === null) c.opacity = 0
    else c.img = ref
    c.frames = 1
  }
  return c
}

// Preserve the current world pose and the local animation when joining or
// leaving a moving group. Future group movement is intentionally independent.
export function regroup(s, c, f, group) {
  if (c.group === group) return c
  const next = { ...c }
  if (group) next.group = group
  else delete next.group
  const src = groupOf(s, c, f),
    dst = groupOf(s, next, f)
  const convert = k => ({
    ...k,
    ...rotate(dst, rotate(src, k), true),
    yaw: k.yaw + (src?.yaw || 0) - (dst?.yaw || 0)
  })
  if (c.keys) next.keys = Object.fromEntries(Object.entries(c.keys).map(([n, k]) => [n, convert(k)]))
  return convert(next)
}

export function snapCard(s, c, f, snap) {
  if (snap) return { ...c, snap }
  if (!c.snap) return c
  const { snap: old, ...rest } = c
  const point = localPoint(s, c, f, worldCard(s, c, f))
  const dy = point.y - cardAt(c, f).y
  rest.y += dy
  if (c.keys)
    rest.keys = Object.fromEntries(Object.entries(c.keys).map(([n, k]) => [n, { ...k, y: k.y + dy }]))
  return rest
}

export function numbered(files, gap = 'hold') {
  requireSet(
    ['hold', 'blank'].includes(gap) && files.length > 0 && files.length <= 384,
    'Choose 1–384 numbered pictures.'
  )
  const byNumber = new Map()
  let base, family
  for (const file of files) {
    const match = /^(.*?)(\d{1,9})\.(png|webp|jpg|jpeg)$/i.exec(file.name)
    requireSet(match && !/\d$/.test(match[1]), 'Choose one numbered PNG, WebP or JPEG sequence.')
    const [, stem, num, extension] = match
    const key = (stem + '.' + extension).toLowerCase()
    family ??= key
    base ??=
      stem
        .replace(/[ ._-]+$/, '')
        .trim()
        .slice(0, 90) || 'Image sequence'
    requireSet(
      family === key && !byNumber.has(+num),
      'Choose one sequence with no duplicate frame numbers.'
    )
    byNumber.set(+num, file)
  }
  const start = Math.min(...byNumber.keys()),
    end = Math.max(...byNumber.keys())
  requireSet(end - start < 480, 'Numbered sequences may span up to 480 frames.')
  const order = [],
    missing = []
  for (let n = start; n <= end; n++) {
    if (!byNumber.has(n)) missing.push(n)
    order.push(byNumber.get(n) ?? (gap === 'hold' ? order.at(-1) : null))
  }
  return { base, start, end, missing, order }
}

// Classify transparent edge defects separately from enclosed holes. The
// maximal inset over edge-connected pixels is the exact smallest uniform
// whole-pixel crop that removes that region. Interior holes require repainting.
export function alphaReport(rgba, width, height, threshold = 254) {
  const pixels = width * height
  const open = new Uint8Array(pixels)
  let count = 0,
    first = -1
  for (let i = 0; i < pixels; i++) {
    if (rgba[4 * i + 3] >= threshold) continue
    if (first < 0) first = i
    open[i] = 1
    count++
  }
  if (!count) return { edge: 0, holes: 0, margin: 0, first: null }
  const queue = new Uint32Array(count)
  let tail = 0,
    margin = 0
  function visit(i) {
    if (open[i]) {
      open[i] = 0
      queue[tail++] = i
    }
  }
  for (let x = 0; x < width; x++) {
    visit(x)
    visit(pixels - width + x)
  }
  for (let y = 0; y < height; y++) {
    visit(y * width)
    visit((y + 1) * width - 1)
  }
  for (let pos = 0; pos < tail; pos++) {
    const i = queue[pos],
      x = i % width,
      y = (i / width) | 0
    margin = Math.max(margin, Math.min(x + 1, width - x, y + 1, height - y))
    if (x > 0) visit(i - 1)
    if (x + 1 < width) visit(i + 1)
    if (y > 0) visit(i - width)
    if (y + 1 < height) visit(i + width)
  }
  return { edge: tail, holes: count - tail, margin, first: [first % width, Math.floor(first / width)] }
}
