import { uid, migrateRigs, validateRigs, writeCel } from './rig.js'
import { validateAudio } from './audio.js'
import { validateEffects } from './effects.js'
import { validateVariants, validateStrip } from './finish.js'
import { validateParticles } from './particles.js'
import { validateStage, trimSet } from './cards.js'
import { validateOpacity } from './opacity.js'
import { validateMarks } from './retakes.js'
import { planes, validateGrain, validateInk } from './ink.js'

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
export const inks = [
  '#202431',
  '#485577',
  '#78959e',
  '#c3d8cc',
  '#f8edda',
  '#ffffff',
  '#9c383e',
  '#dd5544',
  '#f28a54',
  '#ffc15e',
  '#8db6a0',
  '#468999'
]
export const tints = ['#a99ae2', '#ed8878', '#e9ba69', '#71b8a9', '#79a9dc', '#b0b9c9']
export const parts = ['wind', 'scarf', 'ranger', 'birds', 'peaks', 'sky']
export const brushTools = ['brush', 'eraser', 'line', 'rect', 'ellipse', 'fill', 'polygon']
export const blends = {
  'source-over': 'Normal',
  multiply: 'Multiply',
  screen: 'Screen',
  overlay: 'Overlay',
  darken: 'Darken',
  lighten: 'Lighten',
  'soft-light': 'Soft light',
  difference: 'Difference',
  lighter: 'Add'
}
export const defaultPalette = () =>
  inks.map((color, i) => ({
    id: 'sw' + i,
    color,
    name: ['Ink', 'Slate', 'Mist', 'Foam', 'Paper', 'White', 'Wine', 'Poppy', 'Clay', 'Sun', 'Sage', 'Sea'][
      i
    ]
  }))
export const defaultPose = { x: 0, y: 0, scale: 100, angle: 0, ease: 'linear' }
export const blank = () => ({ id: uid(), strokes: [] })
export const layer = (name, index = 0) => ({
  id: uid(),
  parent: null,
  pivot: null,
  library: [],
  mask: null,
  invert: false,
  blend: 'source-over',
  depth: 100,
  name,
  color: tints[index % tints.length],
  visible: true,
  locked: false,
  opacity: 100,
  cels: { 1: blank() },
  keys: {}
})

export function createProject(
  name = 'Untitled',
  width = 1280,
  height = 720,
  length = 48,
  fps = 24,
  background = '#ffffff'
) {
  return {
    version: 6,
    name,
    width,
    height,
    length,
    fps,
    background,
    layers: [layer('Drawing 1')],
    palette: defaultPalette(),
    camera: { keys: {} }
  }
}

export function demo() {
  const project = createProject('Windward', 1280, 720, 48, 24, '#ffe3b4')
  const names = ['Wind', 'Scarf', 'Ranger', 'Birds', 'Mountains', 'Sky']
  project.layers = parts.map((part, i) => {
    const row = layer(names[i], i)
    for (let f = 1; f <= 48; f++) {
      if (
        f === 1 ||
        (i <= 1 && f % 2 === 1) ||
        (i === 2 && (f % 3 === 1 || [25, 26, 28, 29].includes(f))) ||
        (i === 3 && f % 4 === 1)
      )
        row.cels[f] = { ...blank(), art: [part, f] }
    }
    row.locked = i > 3
    return row
  })
  return project
}

export const frames = track => Object.keys(track).map(Number)
export const heldAt = (track, f) => frames(track).findLast(n => n <= f)
export const drawing = (row, f) => row.cels[heldAt(row.cels, f)]
export const hasArt = cel => Boolean(cel && (cel.art || cel.image || cel.strokes.length))

export const defaultCurve = [0.33, 0.05, 0.67, 0.95]
const cubic = (a, b, t) => 3 * t * (1 - t) * ((1 - t) * a + t * b) + t * t * t
// Invert the time coordinate before evaluating the value coordinate.
export function curveValue([x1, y1, x2, y2], time) {
  if (time <= 0 || time >= 1) return clamp(time, 0, 1)
  let left = 0,
    right = 1
  for (let n = 0; n < 20; n++) {
    const middle = (left + right) / 2
    if (cubic(x1, x2, middle) < time) left = middle
    else right = middle
  }
  return cubic(y1, y2, (left + right) / 2)
}

// A held exposure and an interpolated transform have independent clocks.
export function eased(key, prop, t) {
  const channel = key.channels?.[prop] ?? key
  if (channel.ease === 'hold') return 0
  if (channel.ease === 'smooth') return t * t * (3 - 2 * t)
  if (channel.ease === 'curve') return curveValue(channel.curve || defaultCurve, t)
  return t
}

export function poseAt(row, f) {
  const prev = heldAt(row.keys, f)
  if (!prev) return defaultPose
  const a = row.keys[prev]
  const next = frames(row.keys).find(n => n > f)
  if (prev === f || !next || (a.ease === 'hold' && !a.channels)) return a
  const b = row.keys[next]
  const t = (f - prev) / (next - prev)
  const pose = { ease: a.ease }
  if (a.curve) pose.curve = a.curve
  if (a.channels) pose.channels = a.channels
  for (const prop of ['x', 'y', 'scale', 'angle']) {
    const u = eased(a, prop, t)
    pose[prop] = a[prop] + (b[prop] - a[prop]) * u
    if (prop === 'y' && a.bend) pose.y += 4 * u * (1 - u) * a.bend
  }
  return pose
}

export function keyPose(row, f, patch) {
  const pose = poseAt(row, f)
  const inheritedPin = !row.keys[f] && pose.ik && (!patch.ik || patch.ik === pose.ik)
  if (f !== 1 && !row.keys[1]) row.keys[1] = { ...defaultPose }
  row.keys[f] = { ...pose, ...patch }
  if (inheritedPin) delete row.keys[f].ik
}

export function toLocal([x, y], pose, { width, height }) {
  const dx = x - width / 2 - pose.x,
    dy = y - height / 2 - pose.y
  const theta = (pose.angle * Math.PI) / 180
  const a = (Math.cos(theta) * 100) / pose.scale,
    b = (Math.sin(theta) * 100) / pose.scale
  return [a * dx + b * dy + width / 2, -b * dx + a * dy + height / 2]
}

// Edits replace the changed cel, keeping earlier holds, copies and history immutable.
export function editRow(project, i, update) {
  const layers = [...project.layers]
  const row = layers[i]
  const draft = { ...row, cels: { ...row.cels }, keys: { ...row.keys }, library: [...row.library] }
  update(draft)
  layers[i] = draft
  return { ...project, layers }
}

export function addStroke(row, frame, stroke) {
  const cel = drawing(row, frame) || blank()
  writeCel(row, frame, { ...cel, strokes: [...cel.strokes, stroke] })
}

export function moveKey(track, from, to) {
  if (!track[from] || track[to]) return false
  track[to] = track[from]
  delete track[from]
  return true
}

export function resize(project, length) {
  const trim = track => Object.fromEntries(Object.entries(track).filter(([f]) => Number(f) <= length))
  const next = {
    ...project,
    length,
    camera: { keys: trim(project.camera.keys) },
    ...(project.stage ? { stage: trimSet(project.stage, length) } : {}),
    layers: project.layers.map(r => ({
      ...r,
      ...(r.cuePins ? { cuePins: r.cuePins.filter(n => n <= length) } : {}),
      ...(r.opacityKeys
        ? { opacityKeys: Object.keys(trim(r.opacityKeys)).length ? trim(r.opacityKeys) : undefined }
        : {}),
      ...(r.marks ? { marks: trim(r.marks) } : {}),
      ...(r.onion ? { onion: { ...r.onion, tags: r.onion.tags.filter(n => n <= length) } } : {}),
      ...(r.chain?.contacts
        ? {
            chain: {
              ...r.chain,
              contacts: r.chain.contacts
                .filter(c => c.first <= length)
                .map(c => ({ ...c, last: Math.min(length, c.last) }))
            }
          }
        : {}),
      cels: trim(r.cels),
      keys: trim(r.keys)
    }))
  }
  for (const key of ['audio', 'audio2']) {
    const lane = project[key]
    if (lane) next[key] = { ...lane, markers: lane.markers.filter(n => n <= length) }
  }
  return next
}

export const projectLimit = 32 * 1024 * 1024
export function serialize(project) {
  // Repeated holds and template instances reference a single embedded PNG.
  const media = new Map()
  const layers = project.layers.map(row => {
    const pack = cel => {
      if (!cel.image) return cel
      if (!media.has(cel.image)) media.set(cel.image, media.size)
      return { ...cel, image: media.get(cel.image) }
    }
    const cels = Object.fromEntries(Object.entries(row.cels).map(([f, c]) => [f, pack(c)]))
    return { ...row, cels, library: row.library?.map(pack) }
  })
  const text = JSON.stringify({ ...project, layers, media: Array.from(media.keys()) })
  if (new Blob([text]).size > projectLimit)
    throw new Error('Project exceeds 32 MiB. Remove large images or shorten the scene.')
  return text
}

// Only accept versioned drawing data. Imported projects can never specify a URL or code.
export function parseProject(text) {
  const check = (ok, msg = 'Invalid Celwick project data.') => {
    if (!ok) throw new Error(msg)
  }
  check(
    typeof text === 'string' && new Blob([text]).size <= projectLimit,
    'Project must be 32 MiB or smaller.'
  )
  let p
  try {
    p = JSON.parse(text)
  } catch {
    throw new Error('Cannot read this file as a Celwick project.')
  }
  check([1, 2, 3, 4, 5, 6].includes(p?.version), 'Unsupported project. Open a version 1–6 .celwick file.')
  const integer = (n, a, b) => Number.isInteger(n) && n >= a && n <= b
  const num = (n, a, b) => Number.isFinite(n) && n >= a && n <= b
  const label = n => typeof n === 'string' && n.trim().length > 0 && n.length <= 80
  const color = s => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s)
  const object = o => o !== null && typeof o === 'object' && !Array.isArray(o)
  check(label(p.name) && integer(p.width, 64, 2560) && integer(p.height, 64, 2560))
  check(
    integer(p.fps, 1, 60) && integer(p.length, 1, 480) && (p.background === null || color(p.background))
  )
  check(Array.isArray(p.layers) && integer(p.layers.length, 1, 48))
  const media = p.media ?? []
  check(Array.isArray(media) && media.length <= 4800)
  delete p.media
  const isPng = s => typeof s === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(s)
  check(media.every(isPng))
  if (p.version === 1) {
    check(
      p.layers.every(
        r => object(r) && object(r.cels) && object(r.keys) && Object.values(r.cels).every(object)
      )
    )
    migrateRigs(p)
    p.palette = defaultPalette()
    p.camera = { keys: {} }
    for (const r of p.layers)
      Object.assign(r, { mask: null, blend: 'source-over', invert: false, depth: 100 })
  }
  p.version = 6
  if (p.stage !== undefined) validateStage(p.stage, p.length)
  validateAudio(p)
  check(Array.isArray(p.palette) && integer(p.palette.length, 1, 60))
  const swatches = new Set()
  for (const s of p.palette) {
    check(object(s) && label(s.name) && label(s.id) && color(s.color) && !swatches.has(s.id))
    swatches.add(s.id)
  }
  validateVariants(p)
  const validTrack = track =>
    object(track) && Object.keys(track).every(k => integer(+k, 1, p.length) && String(+k) === k)
  function validateKeys(track) {
    check(validTrack(track))
    for (const key of Object.values(track)) {
      check(
        object(key) && num(key.x, -20000, 20000) && num(key.y, -20000, 20000) && num(key.scale, 1, 1000)
      )
      check(num(key.angle, -3600, 3600) && ['hold', 'linear', 'smooth', 'curve'].includes(key.ease))
      if (key.curve !== undefined)
        check(Array.isArray(key.curve) && key.curve.length === 4 && key.curve.every(c => num(c, 0, 1)))
      if (key.bend !== undefined) check(num(key.bend, -5000, 5000))
      if (key.channels !== undefined) {
        check(object(key.channels))
        for (const [channel, value] of Object.entries(key.channels)) {
          check(['x', 'y', 'angle', 'scale'].includes(channel) && object(value))
          check(['linear', 'smooth', 'hold', 'curve'].includes(value.ease))
          if (value.curve !== undefined)
            check(
              Array.isArray(value.curve) && value.curve.length === 4 && value.curve.every(c => num(c, 0, 1))
            )
        }
      }
      if (key.ik !== undefined) {
        const pin = key.ik
        check(object(pin) && num(pin.x, -20000, 20000) && num(pin.y, -20000, 20000))
        check([1, -1].includes(pin.pole) && typeof pin.enabled === 'boolean')
        if (pin.angle !== undefined) check(num(pin.angle, -180, 180))
        if (pin.polePoint !== undefined)
          check(
            Array.isArray(pin.polePoint) &&
              pin.polePoint.length === 2 &&
              pin.polePoint.every(c => num(c, -20000, 20000))
          )
      }
    }
  }
  check(object(p.camera))
  validateKeys(p.camera.keys)
  let points = 0
  for (const row of p.layers) {
    check(object(row) && label(row.name) && color(row.color) && num(row.opacity, 0, 100))
    validateOpacity(row, p.length)
    check(typeof row.visible === 'boolean' && typeof row.locked === 'boolean')
    validateParticles(row.particles)
    validateMarks(row, p.length)
    validateInk(row, swatches)
    if (row.onion !== undefined) {
      const o = row.onion
      if (o?.shift !== undefined)
        check(
          Array.isArray(o.shift) && o.shift.length === 4 && o.shift.every(n => integer(n, -5000, 5000)),
          'Invalid onion skin offsets.'
        )
      check(
        object(o) &&
          ['frame', 'drawing', 'tag', 'contact', 'key', 'extreme', 'breakdown'].includes(o.mode) &&
          integer(o.before, 0, 6) &&
          integer(o.after, 0, 6) &&
          integer(o.opacity, 1, 100) &&
          Array.isArray(o.tags) &&
          o.tags.length <= p.length &&
          o.tags.every((n, i) => integer(n, 1, p.length) && n > (o.tags[i - 1] ?? 0)),
        'Invalid onion skin settings.'
      )
    }
    if (row.cuePins !== undefined)
      check(
        Array.isArray(row.cuePins) &&
          row.cuePins.length <= p.length &&
          row.cuePins.every((n, i) => integer(n, 1, p.length) && n > (row.cuePins[i - 1] ?? 0)),
        'Invalid cue pin frames.'
      )
    check(validTrack(row.cels) && Array.isArray(row.library))
    validateKeys(row.keys)
    if (row.poseBook !== undefined) {
      check(Array.isArray(row.poseBook) && row.poseBook.length <= 80)
      for (const preset of row.poseBook) {
        check(
          object(preset) &&
            label(preset.name) &&
            Array.isArray(preset.parts) &&
            integer(preset.parts.length, 1, 48)
        )
        for (const part of preset.parts) {
          check(object(part) && label(part.id))
          validateKeys({ 1: part.pose })
        }
      }
    }
    check(Object.hasOwn(blends, row.blend) && num(row.depth, 0, 300) && typeof row.invert === 'boolean')
    check(row.mask === null || (row.mask !== row.id && p.layers.some(r => r?.id === row.mask)))
    for (const cel of [...Object.values(row.cels), ...row.library]) {
      check(object(cel) && Array.isArray(cel.strokes))
      validateStrip(cel.strip)
      if (cel.art !== undefined)
        check(Array.isArray(cel.art) && parts.includes(cel.art[0]) && integer(cel.art[1], 1, 48))
      if (cel.image !== undefined) {
        if (integer(cel.image, 0, media.length - 1)) cel.image = media[cel.image]
        else check(isPng(cel.image))
      }
      if (cel.width !== undefined || cel.height !== undefined)
        check(
          integer(cel.width, 1, 8192) && integer(cel.height, 1, 8192) && cel.width * cel.height <= 16777216
        )
      for (const s of cel.strokes) {
        check(
          object(s) &&
            brushTools.includes(s.tool) &&
            color(s.color) &&
            num(s.size, 1, 150) &&
            num(s.opacity, 1, 100)
        )
        if (s.swatch !== undefined) check(swatches.has(s.swatch))
        if (s.plane !== undefined) check(planes.includes(s.plane))
        validateGrain(s)
        if (s.tolerance !== undefined) check(integer(s.tolerance, 0, 255))
        if (s.gap !== undefined) check(s.tool === 'fill' && integer(s.gap, 0, 20))
        check(Array.isArray(s.points) && s.points.length > 0)
        points += s.points.length
        check(points <= 1500000, 'Project exceeds the point limit.')
        for (const pt of s.points)
          check(
            Array.isArray(pt) &&
              pt.length === 3 &&
              num(pt[0], -1e7, 1e7) &&
              num(pt[1], -1e7, 1e7) &&
              num(pt[2], 0, 1)
          )
      }
    }
  }
  validateRigs(p)
  validateEffects(p)
  return p
}
