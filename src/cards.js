import { worldCard, validateSets, trimSets } from './sets18.js'
import { shapeFaces, validateSpace, trimSpace } from './space19.js'
import { cameraAt, validateCamera, trimCamera } from './camera20.js'
import { validateTemplates } from './templates21.js'
export { worldCard }
export const identify = s =>
  s.cards.every(c => c.uid)
    ? s
    : { ...s, cards: s.cards.map(c => (c.uid ? c : { ...c, uid: crypto.randomUUID() })) }
// Metres. +X right, +Y up, +Z away from the reference camera.
// A plate is registered by its bottom centre. Re-depth preserves the
// reference composition by scaling position and size along the view ray.
const rad = Math.PI / 180
export const initialEye = () => ({ x: 0, y: 1.5, z: 0, yaw: 0, pitch: 0, fov: 54 })
export const newStage = () => ({
  eye: initialEye(),
  keys: {},
  cards: [],
  images: [],
  follow: true,
  actorZ: 6,
  enabled: true
})
export const newCard = (name, img, params = {}) => ({
  name,
  img,
  x: 0,
  y: 0,
  z: 6,
  w: 1,
  h: 1,
  d: 0.7,
  yaw: 0,
  kind: 'face',
  front: false,
  visible: true,
  shadow: 0,
  glow: 100,
  opacity: 100,
  frames: 1,
  step: 2,
  ...params
})
export const limits = {
  x: [-250, 250],
  y: [-250, 250],
  z: [-250, 250],
  yaw: [-720, 720],
  pitch: [-85, 85],
  fov: [15, 120],
  w: [0.001, 500],
  h: [0.001, 500],
  d: [0.001, 500],
  actorZ: [0.1, 200],
  glow: [0, 300],
  shadow: [0, 100],
  opacity: [0, 100],
  frames: [1, 64],
  step: [1, 48]
}
export function validateStage(s, length = 480) {
  const check = (v, msg = 'Invalid card stage.') => {
    if (!v) throw Error(msg)
  }
  const range = (obj, keys) => {
    for (const key of keys) {
      const [lo, hi] = limits[key],
        v = obj[key]
      check(Number.isFinite(v) && v >= lo && v <= hi, 'Invalid card stage value for ' + key + '.')
    }
  }
  check(s && typeof s.follow === 'boolean' && typeof s.enabled === 'boolean')
  range(s, ['actorZ'])
  check(
    Array.isArray(s.images) &&
      s.images.length <= 384 &&
      s.images.every(
        url => typeof url === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(url)
      ),
    'Only embedded PNG artwork is supported in a set.'
  )
  check(Array.isArray(s.cards) && s.cards.length <= 192, 'A stage can hold up to 192 cards.')
  check(s.eye && s.keys && typeof s.keys === 'object' && !Array.isArray(s.keys))
  const eyeKeys = Object.keys(initialEye())
  range(s.eye, eyeKeys)
  for (const [k, v] of Object.entries(s.keys)) {
    check(/^[1-9]\d{0,2}$/.test(k) && Number(k) <= length)
    range(v, eyeKeys)
    check(['linear', 'ease', 'hold'].includes(v.ease))
  }
  for (const card of s.cards) {
    check(card && typeof card.name === 'string' && card.name.length <= 90 && card.name.trim())
    check(
      ['wall', 'face', 'floor', 'box'].includes(card.kind) &&
        typeof card.front === 'boolean' &&
        typeof card.visible === 'boolean'
    )
    for (const ref of ['img', 'side', 'top', 'emit']) {
      const i = card[ref]
      if (ref !== 'img' && i === undefined) continue
      check(Number.isInteger(i) && i >= 0 && i < s.images.length, 'Missing card texture.')
    }
    range(card, ['x', 'y', 'z', 'w', 'h', 'd', 'yaw', 'glow', 'shadow', 'opacity', 'frames', 'step'])
    if (card.keys !== undefined) {
      check(card.keys && typeof card.keys === 'object' && !Array.isArray(card.keys))
      for (const [frame, key] of Object.entries(card.keys)) {
        check(/^[1-9]\d{0,2}$/.test(frame) && Number(frame) <= length)
        check(key && ['linear', 'ease', 'hold'].includes(key.ease))
        range(key, cardAxes)
      }
    }
    check(Number.isInteger(card.frames) && Number.isInteger(card.step))
  }
  const ids = new Set()
  for (const c of s.cards)
    if (c.uid !== undefined) {
      check(
        typeof c.uid === 'string' && /^[\w-]{1,80}$/.test(c.uid) && !ids.has(c.uid),
        'Invalid or duplicate card identifier.'
      )
      ids.add(c.uid)
    }
  validateSets(s, length)
  validateSpace(s, length)
  validateCamera(s, length)
  validateTemplates(s)
  return s
}
export function remapCard(c, remap) {
  const next = { ...c }
  for (const k of ['img', 'side', 'top', 'emit']) if (c[k] !== undefined) next[k] = remap(c[k])
  if (c.sequence) next.sequence = c.sequence.map(ref => (ref === null ? null : remap(ref)))
  return next
}
export function cleanStage(s) {
  const idx = new Map(),
    images = []
  const cards = s.cards.map(c =>
    remapCard(c, i => {
      if (!idx.has(i)) {
        idx.set(i, images.length)
        images.push(s.images[i])
      }
      return idx.get(i)
    })
  )
  return { ...s, cards, images }
}
export const cardAxes = ['x', 'y', 'z', 'yaw', 'opacity', 'glow', 'w', 'h', 'd']
export function cardPose(c, ease = 'ease') {
  return Object.fromEntries([['ease', ease], ...cardAxes.map(k => [k, c[k]])])
}
export function cardAt(c, f) {
  if (!c?.keys || !Object.keys(c.keys).length) return c
  return { ...c, ...sample(c, f, cardAxes) }
}
export function trimSet(stage, length) {
  const trim = keys => Object.fromEntries(Object.entries(keys).filter(([k]) => Number(k) <= length))
  stage = trimCamera(trimSpace(trimSets(stage, length), length), length)
  return {
    ...stage,
    keys: trim(stage.keys),
    ...(stage.marks ? { marks: stage.marks.filter(m => m.frame <= length) } : {}),
    cards: stage.cards.map(c => (c.keys ? { ...c, keys: trim(c.keys) } : c))
  }
}
export const eyeAt = cameraAt
export function baseEyeAt(s, f) {
  return sample(s, f, Object.keys(initialEye()))
}
function sample(s, f, axes) {
  const frames = Object.keys(s.keys).map(Number)
  if (!frames.length) return s.eye
  const a = frames.findLast(n => n <= f),
    b = frames.find(n => n > f)
  if (!a) return s.keys[b]
  const p = s.keys[a]
  if (!b || p.ease === 'hold' || a === f) return p
  const t = (f - a) / (b - a),
    u = p.ease === 'ease' ? t * t * (3 - 2 * t) : t
  const eye = { ease: p.ease }
  for (const k of axes) eye[k] = p[k] + u * (s.keys[b][k] - p[k])
  return eye
}
export const focal = (width, fov = 54) => width / (2 * Math.tan((rad * fov) / 2))

// Intersect the four image-corner rays with a fixed backdrop at each sampled
// frame. This catches intermediate extremes on an arcing or tilting move.
export function coverMove(stage, card, { width, height, length }) {
  if (card.group || card.snap)
    throw Error('In Sets, choose Independent and Free height before fitting a backdrop.')
  if (Object.keys(card.keys || {}).length) throw Error('Choose a static picture for a backdrop.')
  let left = Infinity,
    right = -Infinity,
    low = Infinity,
    high = -Infinity
  for (let f = 1; f <= length; f++) {
    const e = eyeAt(stage, f),
      yaw = e.yaw * rad,
      pitch = e.pitch * rad
    const focus = focal(width, e.fov),
      dz = card.z - e.z
    if (dz <= 0.03) throw Error('Move the backdrop beyond the camera at frame ' + f + '.')
    for (const v of [-height / 2, height / 2]) {
      const up = (v / focus) * Math.cos(pitch) - Math.sin(pitch)
      const ahead = (v / focus) * Math.sin(pitch) + Math.cos(pitch)
      for (const u of [-width / 2, width / 2]) {
        const j = ahead * Math.cos(yaw) - (u / focus) * Math.sin(yaw)
        if (j <= 0)
          throw Error('The camera looks past a single wall at frame ' + f + '. Use surrounding panels.')
        const x = e.x + (dz * ((u / focus) * Math.cos(yaw) + ahead * Math.sin(yaw))) / j
        const y = e.y + (dz * up) / j
        left = Math.min(x, left)
        right = Math.max(x, right)
        low = Math.min(y, low)
        high = Math.max(y, high)
      }
    }
  }
  const k = 1.04 * Math.max((right - left) / card.w, (high - low) / card.h)
  if (Math.max(card.w * k, card.h * k) > 500)
    throw Error('The field is too wide. Move the wall closer or use more than one panel.')
  return {
    x: (left + right) / 2,
    y: (low + high - card.h * k) / 2,
    w: card.w * k,
    h: card.h * k,
    kind: 'wall',
    yaw: 0,
    front: false,
    shadow: 0
  }
}
export function registered(name, img, z, bounds, W, H) {
  const [l, t, r, b] = bounds,
    k = z / focal(W)
  return newCard(name, img, {
    x: ((l + r - W) * k) / 2,
    y: 1.5 + (H / 2 - b) * k,
    z,
    w: (r - l) * k,
    h: (b - t) * k
  })
}
export function moveDepth(c, z) {
  if (z <= 0 || c.z <= 0 || c.kind === 'floor')
    throw Error('Choose a vertical card in front of the reference camera.')
  const k = z / c.z
  return { ...c, z, x: c.x * k, y: 1.5 + (c.y - 1.5) * k, w: c.w * k, h: c.h * k, d: c.d * k }
}
export function viewPoint([x, y, z], eye) {
  const a = eye.yaw * rad,
    b = eye.pitch * rad
  const right = (x - eye.x) * Math.cos(a) - (z - eye.z) * Math.sin(a)
  const ahead = (x - eye.x) * Math.sin(a) + (z - eye.z) * Math.cos(a)
  const up = y - eye.y
  return [right, up * Math.cos(b) + ahead * Math.sin(b), ahead * Math.cos(b) - up * Math.sin(b)]
}
export function projectPoint(pt, eye, W, H) {
  const [x, y, z] = viewPoint(pt, eye)
  if (z < 0.03) return null
  const k = focal(W, eye.fov) / z
  return [W / 2 + x * k, H / 2 - y * k, z]
}
export function actorMatrix(p, f) {
  const s = p.stage
  if (!s?.enabled || !s.follow) return [1, 0, 0, 1, 0, 0]
  const eye = eyeAt(s, f),
    mid = projectPoint([0, 1.5, s.actorZ], eye, p.width, p.height)
  if (!mid) return [1, 0, 0, 1, -1e6, -1e6]
  const k = ((focal(p.width, eye.fov) / focal(p.width)) * s.actorZ) / mid[2]
  return [k, 0, 0, k, mid[0] - (p.width * k) / 2, mid[1] - (p.height * k) / 2]
}
export function surfaces(c, eye, f) {
  c = cardAt(c, f)
  const a = (c.kind === 'face' ? eye.yaw : c.yaw) * rad,
    cs = Math.cos(a),
    sn = Math.sin(a)
  const at = (x, y, z) => [c.x + cs * x + sn * z, c.y + y, c.z + cs * z - sn * x]
  const w = c.w / 2,
    h = c.h,
    d = c.d / 2
  const out = []
  function face(tex, points, mode = 'main') {
    const count = mode === 'main' ? c.frames : 1
    const tile = Math.floor((f - 1) / c.step) % count
    const q = points.map(p => viewPoint(p, eye))
    if (q.every(p => p[2] < 0.03)) return
    out.push({
      tex,
      points,
      q,
      depth: c.kind === 'floor' ? Infinity : q.reduce((n, p) => n + p[2] / 4, 0),
      tile,
      count,
      mode,
      emit: mode === 'main' ? c.emit : undefined,
      glow: c.glow / 100,
      alpha: (c.opacity / 100) * (mode === 'shadow' ? c.shadow / 100 : 1)
    })
  }
  const floor = (w, d, y) => [at(-w, y, d), at(w, y, d), at(w, y, -d), at(-w, y, -d)]
  if (c.kind === 'floor') face(c.img, floor(w, h / 2, 0))
  else {
    if (c.shadow) face(null, floor(w * 1.23, c.kind === 'box' ? d * 1.4 : w * 0.43, 0.002), 'shadow')
    if (c.kind === 'box') {
      const x = (eye.x - c.x) * cs - (eye.z - c.z) * sn
      const z = (eye.z - c.z) * cs + (eye.x - c.x) * sn
      if (Math.abs(z) > d) {
        const sign = Math.sign(z)
        face(c.img, [
          at(sign * w, h, sign * d),
          at(-sign * w, h, sign * d),
          at(-sign * w, 0, sign * d),
          at(sign * w, 0, sign * d)
        ])
      }
      if (Math.abs(x) > w) {
        const r = Math.sign(x)
        face(
          c.side ?? c.img,
          [at(r * w, h, -r * d), at(r * w, h, r * d), at(r * w, 0, r * d), at(r * w, 0, -r * d)],
          'side'
        )
      }
      if (eye.y > c.y + h || eye.y < c.y) face(c.top ?? c.img, floor(w, d, eye.y > c.y + h ? h : 0), 'top')
    } else face(c.img, [at(-w, h, 0), at(w, h, 0), at(w, 0, 0), at(-w, 0, 0)])
  }
  return shapeFaces(out, c, eye, f)
}
export function stageFaces(s, eye, f, front, includeMattes = false) {
  return s.cards
    .flatMap((raw, index) => {
      if (!raw.visible || raw.front !== front || (raw.matteOnly && !includeMattes)) return []
      const c = worldCard(s, raw, f)
      return c?.visible ? surfaces(c, eye, f).map(face => ({ ...face, index })) : []
    })
    .filter(a => a.alpha > 0)
    .sort((a, b) => b.depth - a.depth)
}
export function motionPreset(s, length, type, frame) {
  const cam = baseEyeAt(s, frame)
  const key = values => ({ ...cam, ...values, ease: 'ease' })
  if (type === 'still') return { ...s, eye: { ...cam }, keys: {} }
  if (length < 2) throw Error('Increase the scene duration for a moving camera.')
  const keys =
    type === 'truck'
      ? { 1: key({ x: cam.x - 0.52 }), [length]: key({ x: cam.x + 0.52 }) }
      : type === 'push'
        ? { 1: key({ z: cam.z - 0.55 }), [length]: key({ z: cam.z + 1.1 }) }
        : {
            1: key({ x: cam.x - 1.15, yaw: cam.yaw + 11 }),
            [length]: key({ x: cam.x + 1.15, yaw: cam.yaw - 11 })
          }
  return validateStage({ ...s, keys }, length)
}
