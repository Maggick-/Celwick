import { baseEyeAt, focal, initialEye, limits, viewPoint, worldCard } from './cards.js'

// Saved cameras reference this set's cards by UID and contain no textures.
// An empty cut explicitly hands the view back to the working camera.
export function takeAt(s, f) {
  if (!s.cuts) return s
  const from = Object.keys(s.cuts).findLast(n => +n <= f)
  const id = s.cuts[from]
  return (id && s.takes?.find(t => t.id === id)) || s
}
export function cutTo(s, f, id) {
  if (id !== '' && !s.takes?.some(t => t.id === id)) throw Error('Select an existing camera take.')
  return { ...s, cuts: { ...s.cuts, [f]: id } }
}
export function saveTake(s, name, id = crypto.randomUUID()) {
  name = name.trim()
  if (!name) throw Error('Name the camera take first.')
  const take = structuredClone({
    id,
    name,
    eye: s.eye,
    keys: s.keys,
    ...(s.optics && { optics: s.optics })
  })
  const takes = [...(s.takes || [])]
  const i = takes.findIndex(t => t.id === id)
  if (i === -1) takes.push(take)
  else takes[i] = take
  return { ...s, takes }
}
export function loadTake(s, id) {
  const take = s.takes?.find(t => t.id === id)
  if (!take) throw Error('Select an existing camera take.')
  const { eye, keys, optics } = structuredClone(take)
  return { ...s, eye, keys, optics }
}
export const lensDefaults = Object.freeze({
  focus: 6,
  blur: 0,
  haze: 0,
  near: 4,
  far: 18,
  mist: '#bccddf',
  tint: '#f59e67',
  grade: 0,
  shutter: 0
})
export const lensRanges = {
  focus: [0.03, 1000],
  blur: [0, 24],
  haze: [0, 100],
  near: [0, 1000],
  far: [0.01, 1100],
  grade: [0, 100],
  shutter: [0, 360]
}
const fields = Object.keys(lensDefaults)
const record = x => x && typeof x === 'object' && !Array.isArray(x)
const between = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi
const unit = t => Math.min(1, Math.max(0, t))
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const rad = Math.PI / 180
const smooth = s => s * s * (3 - 2 * s)

export function validateCamera(s, length = 480) {
  const check = (ok, msg = 'Check camera takes, framing, focus or shake settings.') => {
    if (!ok) throw Error(msg)
  }
  const validateTrack = (track, validate) => {
    check(record(track))
    for (const [n, v] of Object.entries(track)) {
      check(/^[1-9]\d{0,2}$/.test(n) && +n <= length)
      validate(v)
    }
  }
  function eye(v) {
    check(record(v) && Object.keys(initialEye()).every(k => between(v[k], ...limits[k])))
  }
  function ease(v) {
    check(record(v) && ['linear', 'hold', 'ease'].includes(v.ease))
  }
  function lens(v) {
    check(record(v))
    for (const [k, range] of Object.entries(lensRanges)) check(between(v[k], ...range))
    for (const k of ['mist', 'tint']) check(typeof v[k] === 'string' && /^#[a-f\d]{6}$/i.test(v[k]))
    check(v.near < v.far, 'Place the end of the haze farther away than its start.')
  }
  function validateOptics(o) {
    if (o === undefined) return
    check(record(o))
    lens({ ...lensDefaults, ...o })
    if (o.keys !== undefined)
      validateTrack(o.keys, v => {
        ease(v)
        lens(v)
      })
    if (o.aim !== undefined) {
      const a = o.aim
      check(
        record(a) &&
          typeof a.uid === 'string' &&
          a.uid.length > 0 &&
          a.uid.length <= 128 &&
          between(a.lift, 0, 1) &&
          between(a.x, 0, 1) &&
          between(a.y, 0, 1) &&
          between(a.aspect, 1 / 40, 40)
      )
    }
    if (o.shakes !== undefined)
      validateTrack(o.shakes, v => {
        check(
          record(v) &&
            Number.isInteger(v.frames) &&
            between(v.frames, 1, 240) &&
            Number.isInteger(v.seed) &&
            between(v.seed, 0, 999999) &&
            between(v.pixels, 0, 80)
        )
      })
  }
  validateOptics(s.optics)
  for (const c of s.cards) check(c.motionBlur === undefined || typeof c.motionBlur === 'boolean')
  const ids = new Set()
  if (s.takes !== undefined) {
    check(Array.isArray(s.takes) && s.takes.length <= 24, 'A set can hold up to 24 camera takes.')
    for (const t of s.takes) {
      check(record(t) && typeof t.id === 'string' && /^[\w-]{1,80}$/.test(t.id) && !ids.has(t.id))
      check(typeof t.name === 'string' && t.name.trim() && t.name.length <= 64)
      ids.add(t.id)
      eye(t.eye)
      validateTrack(t.keys, v => {
        eye(v)
        ease(v)
      })
      validateOptics(t.optics)
    }
  }
  if (s.cuts !== undefined)
    validateTrack(s.cuts, id => check(id === '' || ids.has(id), 'A camera cut refers to a missing take.'))
  return s
}
export function trimCamera(stage, length) {
  const trim = track => Object.fromEntries(Object.entries(track).filter(([n]) => +n <= length))
  function trimOptics(c) {
    if (!c.optics) return c
    const optics = { ...c.optics }
    if (optics.keys) optics.keys = trim(optics.keys)
    if (optics.shakes) optics.shakes = trim(optics.shakes)
    return { ...c, optics }
  }
  const s = trimOptics(stage)
  if (!s.cuts && !s.takes) return s
  return {
    ...s,
    ...(s.cuts && { cuts: trim(s.cuts) }),
    ...(s.takes && { takes: s.takes.map(t => ({ ...trimOptics(t), keys: trim(t.keys) })) })
  }
}

function colorMix(a, b, t) {
  return (
    '#' +
    [1, 3, 5]
      .map(i =>
        Math.round((1 - t) * parseInt(a.slice(i, i + 2), 16) + t * parseInt(b.slice(i, i + 2), 16))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}
export function lensAt(optics, f) {
  if (!optics) return lensDefaults
  const keys = optics.keys || {},
    frames = Object.keys(keys).map(Number)
  if (!frames.length) return Object.fromEntries(fields.map(k => [k, optics[k] ?? lensDefaults[k]]))
  const a = frames.findLast(n => n <= f),
    b = frames.find(n => n > f)
  if (!a) return keys[b]
  const first = keys[a]
  if (!b || f === a || first.ease === 'hold') return first
  const pos = (f - a) / (b - a),
    t = first.ease === 'ease' ? smooth(pos) : pos
  const v = { ease: first.ease }
  for (const k of fields) {
    const x = first[k],
      y = keys[b][k]
    v[k] = typeof x === 'string' ? colorMix(x, y, t) : x + (y - x) * t
  }
  return v
}
export const effectAt = (s, f) => lensAt(takeAt(s, f).optics, f)
export function changeLens(s, f, values, addKey = false) {
  const o = s.optics || {}
  if (!addKey && !Object.keys(o.keys || {}).length) return { ...s, optics: { ...o, ...values } }
  const key = { ease: 'ease', ...lensAt(o, f), ...values }
  return { ...s, optics: { ...o, keys: { ...o.keys, [f]: key } } }
}
export function removeLensKey(s, f) {
  const o = s.optics,
    keys = { ...o.keys }
  const { ease, ...values } = keys[f]
  delete keys[f]
  return { ...s, optics: { ...o, ...(!Object.keys(keys).length && values), keys } }
}

// Invert the perspective camera for the desired screen ray. An independent
// pan/tilt offset misses the requested point when both axes are off-centre.
export function aimAt(s, f, base, aim) {
  const raw = s.cards.find(c => c.uid === aim.uid)
  if (!raw) return { eye: base, warning: 'Target missing. Relock to a card.' }
  const c = worldCard(s, raw, f)
  const y = c.y + (c.kind === 'floor' ? 0 : aim.lift * c.h)
  const [dx, dy, dz] = [c.x - base.x, y - base.y, c.z - base.z]
  const ahead = viewPoint([c.x, y, c.z], base)[2]
  // Release at the near plane, without a 180 degree whip when an actor
  // travels straight past the camera. Never retain stale preview state.
  if (ahead <= 0.03) return { eye: base, warning: 'Target behind lens. Lock released.' }
  const blend = smooth(unit((ahead - 0.03) / 0.25))
  const k = 1 / focal(1, base.fov),
    u = (aim.x - 0.5) * k,
    v = ((0.5 - aim.y) * k) / aim.aspect
  const length = Math.hypot(dx, dy, dz),
    dist = length / Math.hypot(u, v, 1)
  const right = u * dist,
    forwardSq = dx * dx + dz * dz - right * right
  const lean = Math.atan2(right, Math.sqrt(Math.max(0, forwardSq)))
  const yaw = (Math.atan2(dx, dz) - lean) / rad
  const pitch = (Math.atan(v) - Math.asin(clamp(dy / (dist * Math.hypot(1, v)), -1, 1))) / rad
  const delta = yaw - base.yaw
  const eye = {
    ...base,
    yaw: base.yaw + blend * (delta - 360 * Math.round(delta / 360)),
    pitch: base.pitch + blend * (clamp(pitch, -85, 85) - base.pitch)
  }
  const warning =
    blend < 1
      ? 'Near lens. Lock fading.'
      : Math.abs(pitch) > 85 || forwardSq < 0
        ? 'Framing limit reached. Move the camera.'
        : ''
  return { eye, warning }
}

// One seeded sample per frame. The scale is measured at a reference width
// of 1280 px so that a shot retains its apparent intensity at any resolution.
function impulse(seed, step) {
  let h = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(step + 1, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return ((h ^ (h >>> 16)) >>> 0) / 0x80000000 - 1
}
export function cameraAt(s, f) {
  const camera = takeAt(s, f),
    o = camera.optics
  const base = baseEyeAt(camera, f)
  let eye = o?.aim ? aimAt(s, f, base, o.aim).eye : base
  if (!o?.shakes) return eye
  for (const [from, shake] of Object.entries(o.shakes)) {
    const n = Math.floor(f) - Number(from)
    if (n < 0 || n >= shake.frames) continue
    const limit = (1 - n / shake.frames) ** 2 * shake.pixels
    const offset = Math.atan(limit / focal(1280, eye.fov)) / rad
    eye = {
      ...eye,
      yaw: eye.yaw + offset * impulse(shake.seed, 2 * n),
      pitch: clamp(eye.pitch + offset * impulse(shake.seed, 2 * n + 1), -85, 85)
    }
  }
  return eye
}
export function focusAt(s, f, raw) {
  const c = worldCard(s, raw, f)
  return viewPoint([c.x, c.y + (c.kind === 'floor' ? 0 : c.h / 2), c.z], cameraAt(s, f))[2]
}

// One focal plane per card or character. All faces of a folded prop stay
// together. Contact shadows keep the same softness as their caster.
export function treatment(o, z, width) {
  const fog = (unit((z - o.near) / (o.far - o.near)) * o.haze) / 100
  const amount = unit(Math.abs(o.focus - z) / Math.max(0.03, z))
  return { fog: Math.round(fog * 100) / 100, blur: Math.round(((o.blur * amount * width) / 1280) * 4) / 4 }
}
