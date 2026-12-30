import {
  createProject,
  layer,
  defaultPose,
  poseAt,
  drawing,
  editRow,
  parseProject,
  serialize,
  projectLimit
} from './model.js'
import { solveLimb, pinAt, wrapAngle } from './limb.js'
import { validateController, validateGaze, followPose } from './acting.js'
import { livePose } from './card-track.js'

import { templatePalette, importPalette } from './finish.js'
import { scaleParticles } from './particles.js'
import { opacityAt } from './opacity.js'
export const uid = () => crypto.randomUUID()
const identity = [1, 0, 0, 1, 0, 0]
const check = (ok, msg = 'Invalid rig data.') => {
  if (!ok) throw Error(msg)
}
const label = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 80
const validId = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s)
const coordinate = n => Number.isFinite(n) && Math.abs(n) <= 20000

// v1 stores no links. Two identical drawings in old files must stay independent.
export function migrateRigs(p) {
  for (const row of p.layers) {
    Object.assign(row, { id: uid(), parent: null, pivot: null, library: [] })
    for (const cel of Object.values(row.cels)) {
      cel.id = uid()
      delete cel.name
    }
  }
  return p
}

function lineage(p, i) {
  const chain = []
  while (i >= 0) {
    check(!chain.includes(i), 'A layer cannot parent itself or one of its ancestors.')
    chain.push(i)
    const parent = p.layers[i].parent
    if (parent == null) break
    i = p.layers.findIndex(row => row.id === parent)
    check(i >= 0, 'The parent layer is missing.')
  }
  return chain
}

// Only accept acyclic dependencies, including prop attachments on frames
// outside the current play range. Retiming can then never introduce a cycle.
const drivers = row =>
  new Set(
    [
      row.gaze?.target,
      row.pass?.from.id,
      row.pass?.to.id,
      ...(row.chain?.contacts || []).flatMap(c => [c.prop, c.handoff?.prop])
    ].filter(Boolean)
  )
function dependsOn(p, index, target, visited = new Set()) {
  if (index < 0 || visited.has(index)) return false
  if (index === target) return true
  visited.add(index)
  const r = p.layers[index]
  const dependencies = drivers(r)
  dependencies.add(r.parent)
  for (const id of dependencies) {
    if (
      id &&
      dependsOn(
        p,
        p.layers.findIndex(layer => layer.id === id),
        target,
        visited
      )
    )
      return true
  }
  return false
}
export const canParent = (p, index, candidate) => !dependsOn(p, candidate, index)
export const activeContact = (row, frame) =>
  row.chain?.contacts?.find(c => c.first <= frame && frame <= c.last)
export function targetAt(p, row, frame, active, cache = new Map()) {
  const base = pinAt(row, frame)
  const c = activeContact(row, frame)
  if (!c) return base
  const world = grip => {
    if (!grip.prop) return [grip.x, grip.y]
    const i = p.layers.findIndex(r => r.id === grip.prop)
    return transformPoint(matrix(p, i, frame, active, false, cache), [grip.x, grip.y])
  }
  let [x, y] = world(c)
  if (c.handoff) {
    const h = c.handoff
    const [dx, dy] = world(h)
    const t = Math.max(0, Math.min(1, (frame - h.first) / (h.last - h.first)))
    const influence = h.curve === 'smooth' ? t * t * (3 - 2 * t) : t
    x += (dx - x) * influence
    y += (dy - y) * influence
  }
  return { ...base, pole: base?.pole ?? c.pole, enabled: true, x, y }
}

function validateContacts(p) {
  p.layers.forEach(row => {
    if (row.pass !== undefined) validatePass(p, row, row.pass)
    if (row.cardTrack !== undefined) {
      const a = row.cardTrack
      check(
        typeof a?.name === 'string' &&
          a.name.length <= 90 &&
          Number.isInteger(a.slot) &&
          a.slot >= 0 &&
          a.slot < 192 &&
          (a.live === undefined || typeof a.live === 'boolean') &&
          (a.uid === undefined ? !a.live : validId(a.uid)) &&
          ['main', 'side', 'top'].includes(a.face) &&
          [a.u, a.v].every(n => Number.isFinite(n) && n >= 0 && n <= 100),
        'Invalid card tracking point.'
      )
    }
    if (row.gaze !== undefined) {
      validateGaze(row.gaze)
      check(!row.chain && !isPart(p, row.id), 'A gaze cannot drive an IK joint.')
      check(
        p.layers.some(r => r.id === row.gaze.target),
        'Missing gaze target.'
      )
    }
    if (row.controller !== undefined) validateController(row)
    if (!row.chain) return
    const { limits, contacts } = row.chain
    if (limits !== undefined) {
      check(
        Number.isFinite(limits?.min) &&
          Number.isFinite(limits?.max) &&
          limits.min >= 0 &&
          limits.max <= 180 &&
          limits.min <= limits.max,
        'Invalid joint limits.'
      )
    }
    if (contacts === undefined) return
    check(Array.isArray(contacts) && contacts.length <= p.length, 'Invalid contact list.')
    let prev = 0
    for (const c of contacts) {
      check(
        Number.isInteger(c?.first) &&
          Number.isInteger(c.last) &&
          c.first > prev &&
          c.first <= c.last &&
          c.last <= p.length &&
          coordinate(c.x) &&
          coordinate(c.y) &&
          [1, -1].includes(c.pole),
        'Invalid contact interval.'
      )
      prev = c.last
      if (c.prop !== undefined)
        check(validId(c.prop) && p.layers.some(r => r.id === c.prop), 'Missing contact prop.')
      if (c.handoff !== undefined) {
        const h = c.handoff
        check(
          validId(h?.prop) &&
            p.layers.some(r => r.id === h.prop) &&
            coordinate(h.x) &&
            coordinate(h.y) &&
            Number.isInteger(h.first) &&
            Number.isInteger(h.last) &&
            h.first >= -10000 &&
            h.last <= 10000 &&
            h.first < h.last &&
            ['linear', 'smooth'].includes(h.curve),
          'Invalid grip handoff.'
        )
      }
    }
  })
  for (const [i, row] of p.layers.entries()) {
    for (const id of drivers(row)) {
      check(
        canParent(
          p,
          i,
          p.layers.findIndex(r => r.id === id)
        ),
        'A contact or gaze cannot depend on its own chain.'
      )
    }
  }
}

// Run on parsed data after ordinary cel, point and embedded media checks.
// Rehydrate shared references so linked drawings also share one raster cache slot.
export function validateRigs(p) {
  const ids = new Set()
  for (const row of p.layers) {
    check(validId(row.id) && !ids.has(row.id), 'Invalid or duplicate layer ID.')
    ids.add(row.id)
    check(row.parent === null || validId(row.parent))
    check(row.pivot === null || (coordinate(row.pivot?.x) && coordinate(row.pivot?.y)))
    check(Array.isArray(row.library) && row.library.length <= 480, 'Invalid drawing library.')
    const seen = new Map(),
      names = new Set()
    for (const item of row.library) {
      check(
        validId(item.id) && !ids.has(item.id) && label(item.name) && !names.has(item.name),
        'Invalid or duplicate library entry.'
      )
      seen.set(item.id, item)
      names.add(item.name)
      ids.add(item.id)
    }
    for (const [frame, cel] of Object.entries(row.cels)) {
      check(validId(cel.id), 'Invalid drawing ID.')
      const other = seen.get(cel.id)
      if (other) {
        // Shared image media can be large. Compare it separately, without
        // serializing the full PNG once for every exposure in a long shot.
        check(
          other === cel ||
            (other.image === cel.image &&
              JSON.stringify({ ...other, image: null }) === JSON.stringify({ ...cel, image: null })),
          'Conflicting copies of a linked drawing.'
        )
        row.cels[frame] = other
      } else {
        check(!ids.has(cel.id) && cel.name === undefined, 'Invalid drawing reference.')
        seen.set(cel.id, cel)
        ids.add(cel.id)
      }
    }
  }
  p.layers.forEach((_, i) => lineage(p, i))
  validateContacts(p)
  const joints = new Set()
  for (const row of p.layers) {
    if (row.isGroup !== undefined) check(typeof row.isGroup === 'boolean')
    if (row.chain !== undefined) {
      const lower = p.layers.find(r => r.id === row.chain?.lower)
      const tip = p.layers.find(r => r.id === row.chain?.tip)
      check(lower?.parent === row.id && tip && tip.parent === lower.id, 'Broken IK chain.')
      for (const joint of [row, lower, tip]) {
        check(!joints.has(joint.id), 'IK chains cannot share joints.')
        joints.add(joint.id)
      }
    }
    const names = new Set()
    for (const preset of row.poseBook ?? []) {
      const parts = preset.parts.map(x => x.id)
      check(
        !names.has(preset.name) &&
          preset.parts.every(part => part.drawing === undefined || label(part.drawing)) &&
          new Set(parts).size === parts.length &&
          parts.includes(row.id) &&
          parts.every(id => p.layers.some(r => r.id === id)),
        'Invalid pose preset.'
      )
      names.add(preset.name)
    }
  }
  return p
}

// Canvas transforms are [a,b,c,d,e,f]. Multiplication applies right before left.
export function multiply([a, b, c, d, e, f], [g, h, i, j, k, l]) {
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f]
}
export function inverse([a, b, c, d, e, f]) {
  const det = a * d - b * c
  check(Number.isFinite(det) && det !== 0, 'Cannot invert this transform.')
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det]
}
export function transformPoint([a, b, c, d, e, f], [x, y]) {
  return [a * x + c * y + e, b * x + d * y + f]
}
export function pivotOf(p, row) {
  return row.pivot || { x: p.width / 2, y: p.height / 2 }
}
function localMatrix(p, row, pose) {
  const { x, y } = pivotOf(p, row)
  const t = (pose.angle * Math.PI) / 180,
    a = (Math.cos(t) * pose.scale) / 100,
    b = (Math.sin(t) * pose.scale) / 100
  return [a, b, -b, a, pose.x + x - a * x + b * y, pose.y + y - b * x - a * y]
}
const pivotPoint = (p, row, mat) => {
  const { x, y } = pivotOf(p, row)
  return transformPoint(mat, [x, y])
}

export function limbPose(p, row, frame, parent, upper, pin, read = r => poseAt(r, frame)) {
  const lower = p.layers.find(r => r.id === row.chain.lower)
  const tip = p.layers.find(r => r.id === row.chain.tip)
  const elbow = read(lower)
  const m1 = multiply(parent, localMatrix(p, row, upper))
  const m2 = multiply(m1, localMatrix(p, lower, elbow))
  const end = read(tip)
  const m3 = multiply(m2, localMatrix(p, tip, end))
  const delta = solveLimb(
    pivotPoint(p, row, m1),
    pivotPoint(p, lower, m2),
    pivotPoint(p, tip, m3),
    pin,
    row.chain.limits
  )
  if (!delta) return null
  const endAngle = (Math.atan2(m3[1], m3[0]) * 180) / Math.PI + delta.upper + delta.lower
  return {
    upper: { ...upper, angle: upper.angle + delta.upper },
    lower: { ...elbow, angle: elbow.angle + delta.lower },
    tip: pin.angle === undefined ? null : { ...end, angle: end.angle + wrapAngle(pin.angle - endAngle) },
    error: delta.error
  }
}

function matrix(p, index, frame, active, parentOnly, cache = new Map()) {
  const cacheKey = frame + ':' + index
  if (!parentOnly && cache.has(cacheKey)) return cache.get(cacheKey)
  const path = lineage(p, index)
  let result = identity
  let lowerId, tipId, solved
  const read = r => {
    if (active?.index !== undefined && p.layers[active.index] === r && active.pose) return active.pose
    if (active?.angle !== undefined && p.layers[index] === r) return active
    return livePose(p, r, frame, poseAt(r, frame))
  }
  for (let n = path.length - 1; n >= (parentOnly ? 1 : 0); n--) {
    const i = path[n],
      row = p.layers[i]
    let pose = row.id === lowerId ? solved.lower : row.id === tipId ? solved.tip : read(row)
    if (row.gaze) pose = aimPose(p, i, frame, result, pose, active, cache)
    if (row.pass) pose = passPose(p, i, frame, result, pose, active, cache)
    const pin = targetAt(p, row, frame, active, cache)
    if (pin?.enabled) {
      solved = limbPose(p, row, frame, result, pose, pin, read)
      lowerId = solved && row.chain.lower
      tipId = solved?.tip && row.chain.tip
      if (solved) pose = solved.upper
    }
    result = multiply(result, localMatrix(p, row, pose))
  }
  if (!parentOnly) cache.set(cacheKey, result)
  return result
}
export const worldMatrix = (p, index, frame, active) => matrix(p, index, frame, active, false)
export const parentMatrix = (p, index, frame, active) => matrix(p, index, frame, active, true)

export function validatePass(p, row, data) {
  const anchor = a =>
    validId(a?.id) && p.layers.some(r => r.id === a.id) && coordinate(a.x) && coordinate(a.y)
  check(
    !row.chain && !row.gaze && !isPart(p, row.id),
    'Bake the existing constraint before setting up a pass.'
  )
  check(
    anchor(data?.from) && anchor(data.to) && data.from.id !== data.to.id,
    'Choose distinct hand layers with valid offsets.'
  )
  check(
    Number.isInteger(data.first) &&
      Number.isInteger(data.last) &&
      data.first >= 1 &&
      data.first < data.last &&
      data.last <= 480 &&
      ['smooth', 'linear'].includes(data.curve),
    'Choose two or more frames and a blend curve.'
  )
}

export function passPose(
  p,
  index,
  frame,
  parent = parentMatrix(p, index, frame),
  pose = poseAt(p.layers[index], frame),
  active,
  cache = new Map()
) {
  const row = p.layers[index],
    { from, to, first, last, curve } = row.pass
  const anchor = a => {
    const i = p.layers.findIndex(r => r.id === a.id)
    const m = matrix(p, i, frame, active, false, cache)
    const { x, y } = pivotOf(p, p.layers[i])
    return transformPoint(m, [x + a.x, y + a.y])
  }
  const a = anchor(from),
    b = anchor(to)
  const t = Math.max(0, Math.min(1, (frame - first) / (last - first)))
  const u = curve === 'smooth' ? t * t * (3 - 2 * t) : t
  const [px, py] = transformPoint(
    inverse(parent),
    a.map((v, i) => v + (b[i] - v) * u)
  )
  const { x, y } = pivotOf(p, row)
  return { ...pose, x: px - x, y: py - y }
}

export function aimPose(
  p,
  index,
  frame,
  parent = parentMatrix(p, index, frame),
  pose = poseAt(p.layers[index], frame),
  active,
  cache = new Map()
) {
  const row = p.layers[index],
    gaze = row.gaze
  const i = p.layers.findIndex(r => r.id === gaze.target)
  const position = matrix(p, i, Math.max(1, frame - gaze.lag), gaze.lag ? undefined : active, false, cache)
  const world = pivotPoint(p, p.layers[i], position)
  const local = transformPoint(inverse(parent), world)
  const { x, y } = pivotOf(p, row)
  return followPose(gaze, pose, local[0] - x - pose.x, local[1] - y - pose.y)
}

export const isPart = (p, id) => p.layers.some(r => r.chain && [r.chain.lower, r.chain.tip].includes(id))
export const inBranch = (p, index, root) => lineage(p, index).includes(root)

export function groupOpacity(p, index, frame = 1) {
  let weight = 1
  if (!p.layers[index].parent) return weight
  for (const i of lineage(p, index).slice(1)) {
    const r = p.layers[i]
    if (r.isGroup) weight *= r.visible ? opacityAt(r, frame) / 100 : 0
  }
  return weight
}

function writable(row) {
  check(!row.locked, 'Unlock this layer to edit it.')
}
function adjustKeys(row, change) {
  // Before a first explicit key the pose is the identity. Preserve this interval
  // when a change of basis moves the origin, without baking a key every frame.
  const keys = { ...row.keys }
  if (!keys[1]) keys[1] = { ...defaultPose, ease: Object.keys(keys).length ? 'hold' : 'linear' }
  for (const [f, pose] of Object.entries(keys)) {
    const next = change(pose)
    check(
      coordinate(next.x) &&
        coordinate(next.y) &&
        next.scale >= 1 &&
        next.scale <= 1000 &&
        Math.abs(next.angle) <= 3600,
      'The new local pose would exceed the motion limits.'
    )
    keys[f] = next
  }
  row.keys = keys
}

export function reparent(p, index, parent, frame = 1) {
  const src = p.layers[index]
  writable(src)
  if (src.parent === parent) return p
  check(!isPart(p, src.id), 'Bake the IK chain before reparenting this joint.')
  const dest = p.layers.findIndex(r => r.id === parent)
  check(parent === null || dest >= 0, 'The parent layer is missing.')
  check(canParent(p, index, dest), 'A layer cannot be its own ancestor.')
  const target = parent === null ? identity : worldMatrix(p, dest, frame)
  const delta = multiply(inverse(target), parentMatrix(p, index, frame))
  const scale = Math.hypot(delta[0], delta[1])
  const angle = (Math.atan2(delta[1], delta[0]) * 180) / Math.PI
  const { x, y } = pivotOf(p, src)
  return editRow(p, index, row => {
    row.parent = parent
    if (delta.every((n, i) => Math.abs(n - identity[i]) < 1e-12)) return
    const convert = pose => {
      const [u, v] = transformPoint(delta, [pose.x + x, pose.y + y])
      return { ...pose, x: u - x, y: v - y, angle: pose.angle + angle, scale: pose.scale * scale }
    }
    adjustKeys(row, convert)
    // A bent motion path bows in the new parent's local Y axis. Correct the
    // offset at the current frame without adding an extra interpolation key.
    const goal = convert(poseAt(src, frame)),
      actual = poseAt(row, frame)
    const dx = goal.x - actual.x,
      dy = goal.y - actual.y
    if (Math.abs(dx) + Math.abs(dy) > 1e-9) adjustKeys(row, k => ({ ...k, x: k.x + dx, y: k.y + dy }))
  })
}

export function movePivot(p, index, pivot, frame = 1) {
  const src = p.layers[index]
  writable(src)
  check(
    pivot === null || (coordinate(pivot?.x) && coordinate(pivot?.y)),
    'Pivot must be within ±20,000 pixels.'
  )
  const pose = poseAt(src, frame)
  const before = localMatrix(p, src, pose),
    after = localMatrix(p, { pivot }, pose)
  const dx = before[4] - after[4],
    dy = before[5] - after[5]
  return editRow(p, index, row => {
    row.pivot = pivot
    if (dx || dy) adjustKeys(row, key => ({ ...key, x: key.x + dx, y: key.y + dy }))
  })
}

export function removeLayer(p, index, frame = 1) {
  const removed = p.layers[index]
  writable(removed)
  check(
    !p.fxStacks?.some(s => s.matte === removed.id),
    'Change the lighting matte before removing this layer.'
  )
  check(!removed.chain && !isPart(p, removed.id), 'Bake the IK chain before deleting this joint.')
  check(
    !p.layers.some(r =>
      r.chain?.contacts?.some(c => c.prop === removed.id || c.handoff?.prop === removed.id)
    ),
    'Clear contact ranges or bake the limb before deleting a tracked prop.'
  )
  check(p.layers.length > 1, 'The last layer cannot be removed.')
  check(
    !p.layers.some(r => r.gaze?.target === removed.id),
    'Remove or bake the gaze before deleting its target.'
  )
  check(
    !p.layers.some(r => r.pass && (r.pass.from.id === removed.id || r.pass.to.id === removed.id)),
    'Remove or bake the prop pass before deleting its target.'
  )
  let next = p
  p.layers.forEach((row, i) => {
    if (row.parent === removed.id) next = reparent(next, i, removed.parent, frame)
    if (row.mask === removed.id) {
      writable(row)
      next = editRow(next, i, d => {
        d.mask = null
        d.invert = false
      })
    }
  })
  return {
    ...next,
    layers: next.layers
      .filter((_, i) => i !== index)
      .map(row =>
        row.poseBook
          ? {
              ...row,
              poseBook: row.poseBook.map(item => ({
                ...item,
                parts: item.parts.filter(part => part.id !== removed.id)
              }))
            }
          : row
      )
  }
}

export function copyCel(cel) {
  const { name, ...contents } = cel
  return { ...contents, id: uid() }
}

// Remap each ID once per instance, retaining links inside the copy only.
function remap(row, id, remapCel = cel => cel) {
  const copies = new Map()
  function duplicate(cel) {
    if (!copies.has(cel.id)) copies.set(cel.id, { ...remapCel(cel), id: uid() })
    return copies.get(cel.id)
  }
  return {
    ...row,
    id,
    library: row.library.map(duplicate),
    cels: Object.fromEntries(Object.entries(row.cels).map(([f, c]) => [f, duplicate(c)]))
  }
}

export function copyLayer(row) {
  const { chain, poseBook, controller, ...copy } = remap(row, uid())
  if (chain)
    copy.keys = Object.fromEntries(Object.entries(row.keys).map(([f, { ik, ...pose }]) => [f, pose]))
  return { ...copy, name: row.name.slice(0, 75) + ' copy', locked: false }
}
export const linkCount = (row, cel) => Object.values(row.cels).filter(c => c.id === cel?.id).length

// The operations below act on editRow drafts. Never modify the source project.
function replaceDrawing(row, cel) {
  for (const f in row.cels) if (row.cels[f].id === cel.id) row.cels[f] = cel
  row.library = row.library.map(c => (c.id === cel.id ? cel : c))
}

export function writeCel(row, frame, next) {
  writable(row)
  const prev = drawing(row, frame)
  if (!prev || (!row.cels[frame] && !prev.name && linkCount(row, prev) === 1)) {
    row.cels[frame] = copyCel(next)
    return
  }
  replaceDrawing(row, { ...prev, ...next, id: prev.id })
}
export function nameDrawing(row, frame, name) {
  writable(row)
  const cel = drawing(row, frame)
  check(cel, 'Create a drawing first.')
  name = name.trim()
  check(label(name), 'Enter a drawing name of 1 to 80 characters.')
  check(
    !row.library.some(c => c.id !== cel.id && c.name === name),
    'That name is already in use on this layer.'
  )
  check(cel.name || row.library.length < 480, 'This layer already has 480 saved drawings.')
  const next = { ...cel, name }
  replaceDrawing(row, next)
  if (!cel.name) row.library = [...row.library, next]
}
export function expose(row, frame, id, linked = true) {
  writable(row)
  const cel = row.library.find(c => c.id === id)
  check(cel, 'Choose a drawing from this layer’s library.')
  row.cels[frame] = linked ? cel : copyCel(cel)
}
export function detach(row, frame) {
  writable(row)
  const cel = drawing(row, frame)
  check(cel, 'Create a drawing first.')
  row.cels[frame] = copyCel(cel)
}
export function forget(row, id) {
  writable(row)
  const item = row.library.find(c => c.id === id)
  check(item, 'Choose a drawing to remove from the library.')
  row.library = row.library.filter(c => c.id !== id)
  // Keep artwork in the timeline even when its library entry is deleted.
  const { name, ...cel } = item
  replaceDrawing(row, cel)
}

function literalColors(cel, palette) {
  const strokes = cel.strokes.map(stroke => {
    if (stroke.swatch === undefined) return stroke
    const { swatch, ...ink } = stroke
    return { ...ink, color: palette.find(c => c.id === swatch)?.color || stroke.color }
  })
  return { ...cel, strokes }
}

function remapControls(row, ids, k = 1, dx = 0, dy = 0) {
  if (row.pass) {
    const move = a => {
      check(ids.has(a.id), 'Include both hands or bake the prop pass before exporting this rig.')
      return { id: ids.get(a.id), x: a.x * k, y: a.y * k }
    }
    row.pass = { ...row.pass, from: move(row.pass.from), to: move(row.pass.to) }
  }
  if (row.gaze) {
    check(ids.has(row.gaze.target), 'Include the gaze target or bake gaze before exporting this rig.')
    row.gaze = { ...row.gaze, target: ids.get(row.gaze.target), radius: row.gaze.radius * k }
  }
  if (row.onion?.shift && k !== 1) {
    // Offsets are displacement vectors. Scale them without the centering translation.
    const shift = row.onion.shift.map(v => Math.max(-5000, Math.min(5000, Math.round(k * v))))
    row.onion = { ...row.onion, shift }
  }
  if (row.chain) {
    row.chain = { ...row.chain, lower: ids.get(row.chain.lower), tip: ids.get(row.chain.tip) }
    if (row.chain.contacts)
      row.chain.contacts = row.chain.contacts.map(c => ({
        ...c,
        ...(c.prop ? { prop: ids.get(c.prop) } : {}),
        ...(c.handoff
          ? {
              handoff: {
                ...c.handoff,
                prop: ids.get(c.handoff.prop),
                x: k * c.handoff.x + dx,
                y: k * c.handoff.y + dy
              }
            }
          : {}),
        x: k * c.x + dx,
        y: k * c.y + dy
      }))
  }
  if (row.poseBook)
    row.poseBook = row.poseBook.map(item => ({
      ...item,
      parts: item.parts
        .filter(part => ids.has(part.id))
        .map(part => ({
          ...part,
          id: ids.get(part.id),
          pose: scaleKey(part.pose, k, dx, dy)
        }))
    }))
}
function scaleKey(key, k, dx, dy) {
  const posed = { ...key, x: k * key.x, y: k * key.y }
  if (key.bend !== undefined) posed.bend = k * key.bend
  if (key.ik) posed.ik = { ...key.ik, x: k * key.ik.x + dx, y: k * key.ik.y + dy }
  if (key.ik?.polePoint) posed.ik.polePoint = key.ik.polePoint.map((n, i) => k * n + (i ? dy : dx))
  return posed
}

// The template uses the project codec, including PNG deduplication and all
// project safety checks. Do not take along camera, audio or unrelated layers.
export function exportRig(p, index, frame = 1, keepSwatches = false) {
  const root = p.layers[index]
  const selected = p.layers.filter((_, i) => lineage(p, i).includes(index))
  const temp = createProject(root.name, p.width, p.height, p.length, p.fps, null)
  const free = editRow(p, index, r => (r.locked = false))
  const base = reparent(free, index, null, frame).layers[index]
  const ids = new Map(selected.map(row => [row.id, uid()]))
  temp.rigVersion = 1
  if (p.fxStacks)
    temp.fxStacks = p.fxStacks
      .filter(s => selected.some(r => r.fxStack === s.id))
      .map(s => {
        check(
          !s.matte || ids.has(s.matte),
          'Include the lighting matte in the rig or disconnect it before export.'
        )
        return s.matte ? { ...s, matte: ids.get(s.matte) } : s
      })
  const variants = templatePalette(p, selected, keepSwatches)
  if (keepSwatches) temp.keepSwatches = true
  if (variants) Object.assign(temp, variants)
  temp.rigRoot = ids.get(root.id)
  temp.layers = selected.map(source => {
    const row = source === root ? { ...base, locked: root.locked } : source
    const result = remap(row, ids.get(row.id), c => (variants ? c : literalColors(c, p.palette)))
    result.parent = ids.get(row.parent) ?? null
    // When an external prop lies outside the exported branch, preserve its
    // sampled targets as world pins. Never carry unresolved layer IDs.
    if (row.chain?.contacts)
      result.chain = {
        ...row.chain,
        contacts: row.chain.contacts.flatMap(c => {
          if ((!c.prop || ids.has(c.prop)) && (!c.handoff || ids.has(c.handoff.prop))) return [c]
          return Array.from({ length: c.last - c.first + 1 }, (_, j) => {
            const f = c.first + j
            const { x, y, pole } = targetAt(p, source, f)
            return { first: f, last: f, x, y, pole }
          })
        })
      }
    remapControls(result, ids)
    result.mask = ids.get(row.mask) ?? null
    if (!result.mask) result.invert = false
    return result
  })
  const text = serialize(temp)
  parseProject(text)
  return text
}

export function importRig(p, text, at = 0) {
  check(
    typeof text === 'string' && new Blob([text]).size <= projectLimit,
    'Choose a rig template up to 32 MiB.'
  )
  const tpl = parseProject(text)
  const root = tpl.layers.findIndex(r => r.id === tpl.rigRoot)
  check(
    tpl.rigVersion === 1 &&
      root >= 0 &&
      tpl.layers[root].parent === null &&
      tpl.layers.every((_, i) => lineage(tpl, i).includes(root)),
    'Choose a Celwick rig template with one root.'
  )
  check(p.layers.length + tpl.layers.length <= 48, 'Adding this rig would exceed 48 layers.')
  check(Number.isInteger(at) && at >= 0 && at <= p.layers.length, 'Choose an insertion layer.')
  const ids = new Map(tpl.layers.map(r => [r.id, uid()]))
  const fit = p.width !== tpl.width || p.height !== tpl.height
  const k = Math.min(p.width / tpl.width, p.height / tpl.height)
  const dx = (p.width - tpl.width * k) / 2,
    dy = (p.height - tpl.height * k) / 2
  const colors = importPalette(p, tpl)
  function adapt(original) {
    const cel = colors ? colors.adapt(original) : literalColors(original, tpl.palette)
    if (!fit) return cel
    check(
      !cel.image && !cel.art,
      'Templates with image or stock artwork need a ' + tpl.width + ' × ' + tpl.height + ' scene.'
    )
    return {
      ...cel,
      ...(cel.strip && {
        strip: {
          ...cel.strip,
          middleX: cel.strip.middleX * k,
          middleY: cel.strip.middleY * k,
          ...(cel.strip.curlX !== undefined && { curlX: cel.strip.curlX * k }),
          ...(cel.strip.curlY !== undefined && { curlY: cel.strip.curlY * k }),
          tipX: cel.strip.tipX * k,
          tipY: cel.strip.tipY * k
        }
      }),
      strokes: cel.strokes.map(s => ({
        ...s,
        ...(s.gap && { gap: Math.max(1, Math.min(20, Math.round(k * s.gap))) }),
        size: Math.max(1, Math.min(150, k * s.size)),
        points: s.points.map(([x, y, pressure]) => [x * k + dx, y * k + dy, pressure])
      }))
    }
  }
  const added = tpl.layers.map(source => {
    const row = remap(source, ids.get(source.id), adapt)
    if (colors && row.overrides) row.overrides = row.overrides.map(colors.remap)
    row.parent = ids.get(source.parent) ?? null
    remapControls(row, ids, k, dx, dy)
    row.mask = ids.get(source.mask) ?? null
    if (fit) {
      if (row.pivot) row.pivot = { x: k * row.pivot.x + dx, y: k * row.pivot.y + dy }
      if (row.particles) row.particles = scaleParticles(row.particles, k, dx, dy)
      row.keys = Object.fromEntries(
        Object.entries(row.keys).map(([f, key]) => {
          return [f, scaleKey(key, k, dx, dy)]
        })
      )
    }
    return row
  })
  const layers = [...p.layers]
  layers.splice(at, 0, ...added)
  const project = { ...(colors?.project || p), length: Math.max(p.length, tpl.length), layers }
  if (tpl.fxStacks?.length) {
    const map = new Map(tpl.fxStacks.map(s => [s.id, uid()]))
    project.fxStacks = [
      ...(project.fxStacks || []),
      ...tpl.fxStacks.map(s => ({ ...s, id: map.get(s.id), ...(s.matte && { matte: ids.get(s.matte) }) }))
    ]
    for (const row of added) if (row.fxStack) row.fxStack = map.get(row.fxStack)
  }
  parseProject(serialize(project))
  return { project, index: at + root }
}

// Sidelong Glance is a normal project. Every mark can be edited with the
// point tools, every mouth or eyelid drawing is a regular exposure.
export function expressionDemo() {
  const p = createProject('Sidelong Glance', 1280, 720, 48, 24, '#ffc784')
  const [eyes, mouth, head, coat, back] = (p.layers = [
    'Eyes',
    'Mouth',
    'Head',
    'Jacket',
    'Night train'
  ].map(layer))
  head.pivot = { x: 614, y: 510 }
  eyes.parent = mouth.parent = head.id
  head.keys = Object.fromEntries(
    [
      [1, 0],
      [10, 0],
      [18, -8],
      [30, -6],
      [39, 3],
      [48, 0]
    ].map(([f, angle]) => [f, { ...defaultPose, angle, ease: 'smooth' }])
  )
  function shape(tool, color, xy, size = 2) {
    const points = []
    for (let i = 0; i < xy.length; i += 2) points.push([xy[i], xy[i + 1], 1])
    return { tool, color, size, opacity: 100, points }
  }
  const poly = (color, ...xy) => shape('polygon', color, xy)
  const pen = (color, size, ...xy) => shape('brush', color, xy, size)
  const disc = (color, x, y, r) => pen(color, r * 2, x, y)
  const dark = '#191b30',
    blue = '#313650',
    sky = '#74c4be',
    gold = '#ffbc4d',
    paper = '#fff1cf'
  const skin = '#dc7858',
    light = '#ffb674',
    shade = '#944347'
  const ruby = '#c83b37',
    red = '#fe6a3f',
    turq = '#397986'
  back.locked = true
  back.cels[1].strokes = [
    poly('#ed8564', 0, 0, 1280, 0, 1280, 225, 0, 344),
    poly('#ffb478', 0, 195, 1280, 130, 1280, 356, 0, 391),
    poly('#ffe1a4', 0, 283, 512, 248, 292, 274, 349, 277, 0, 318),
    poly('#ffe1a4', 862, 177, 1280, 138, 1280, 152, 1094, 174, 1184, 171, 843, 206),
    disc('#fff3b9', 236, 239, 75),
    poly(
      '#b96962',
      0,
      431,
      168,
      353,
      241,
      381,
      377,
      305,
      498,
      391,
      750,
      408,
      1010,
      275,
      1072,
      312,
      1201,
      245,
      1280,
      277,
      1280,
      720,
      0,
      720
    ),
    poly(
      '#6f5264',
      0,
      408,
      87,
      359,
      214,
      401,
      302,
      394,
      424,
      450,
      826,
      434,
      996,
      389,
      1067,
      341,
      1178,
      389,
      1280,
      315,
      1280,
      720,
      0,
      720
    ),
    poly(
      blue,
      0,
      460,
      115,
      441,
      178,
      417,
      395,
      488,
      728,
      483,
      926,
      450,
      1023,
      463,
      1280,
      402,
      1280,
      720,
      0,
      720
    ),
    poly('#294655', 0, 484, 1280, 434, 1280, 720, 0, 720),
    poly('#618a91', 162, 492, 312, 484, 276, 498, 392, 500, 184, 515, 236, 506),
    pen('#fcaf68', 5, 1022, 498, 1192, 489),
    pen('#fb9163', 4, 153, 536, 284, 531)
  ]
  for (const x of [86, 1176])
    back.cels[1].strokes.push(
      poly(dark, x - 31, 0, x + 31, 0, x + 19, 654, x - 20, 654),
      poly(turq, x + 7, 0, x + 27, 0, x + 16, 651, x, 651),
      pen(sky, 4, x + 10, 0, x + 2, 619)
    )
  back.cels[1].strokes.push(
    poly(dark, 0, 586, 1280, 530, 1280, 720, 0, 720),
    poly(turq, 0, 600, 1280, 544, 1280, 617, 0, 683),
    poly('#80b4b0', 0, 600, 1280, 544, 1280, 552, 0, 615),
    poly(dark, 0, 0, 1280, 0, 1280, 42, 0, 75),
    poly(turq, 0, 0, 1280, 0, 1280, 18, 0, 55),
    pen(gold, 3, 0, 44, 1280, 8)
  )
  coat.cels[1].strokes = [
    poly(
      dark,
      224,
      720,
      264,
      635,
      309,
      593,
      452,
      536,
      490,
      454,
      543,
      423,
      702,
      418,
      772,
      463,
      797,
      535,
      953,
      584,
      994,
      616,
      1057,
      720
    ),
    poly(
      ruby,
      236,
      720,
      272,
      636,
      319,
      598,
      464,
      542,
      501,
      459,
      547,
      434,
      708,
      434,
      763,
      480,
      786,
      542,
      951,
      591,
      987,
      622,
      1045,
      720
    ),
    poly(
      red,
      248,
      720,
      281,
      638,
      328,
      600,
      465,
      546,
      499,
      478,
      531,
      458,
      505,
      521,
      567,
      604,
      413,
      555,
      372,
      598,
      404,
      594,
      337,
      619,
      301,
      675,
      337,
      653
    ),
    poly('#7f2c3f', 344, 720, 410, 631, 398, 693, 457, 608, 469, 652, 492, 584, 550, 590, 628, 720),
    poly('#7f2c3f', 745, 479, 789, 546, 857, 569, 805, 577, 757, 651, 794, 643, 773, 720, 680, 720),
    poly(dark, 490, 527, 530, 461, 544, 372, 695, 407, 703, 506, 771, 535, 679, 720, 611, 720),
    poly(shade, 518, 524, 557, 442, 694, 412, 696, 515, 719, 564, 626, 639),
    poly(skin, 519, 524, 555, 441, 570, 447, 549, 515, 587, 574),
    poly(paper, 521, 541, 617, 580, 713, 550, 737, 569, 675, 720, 627, 720, 587, 643),
    poly('#d79770', 557, 575, 617, 602, 687, 586, 630, 617, 684, 622, 671, 657, 648, 635, 643, 675),
    poly(dark, 434, 553, 548, 592, 627, 708, 516, 625, 546, 618),
    poly(dark, 730, 635, 803, 559, 769, 583, 819, 584, 744, 658, 757, 620),
    poly(gold, 862, 617, 940, 647, 903, 659, 879, 682),
    poly(paper, 862, 617, 892, 647, 940, 647, 905, 660, 880, 658),
    pen(dark, 6, 277, 720, 296, 674, 345, 629),
    pen(gold, 6, 328, 601, 446, 553)
  ]
  head.cels[1].strokes = [
    poly(
      dark,
      490,
      363,
      442,
      289,
      438,
      199,
      478,
      137,
      453,
      142,
      509,
      105,
      557,
      99,
      602,
      64,
      702,
      61,
      759,
      91,
      781,
      119,
      842,
      114,
      823,
      160,
      771,
      194,
      799,
      255,
      796,
      309,
      810,
      357,
      792,
      430,
      751,
      492,
      712,
      525,
      665,
      525,
      590,
      489,
      538,
      434,
      522,
      395
    ),
    poly(
      skin,
      526,
      304,
      565,
      179,
      727,
      139,
      789,
      244,
      787,
      311,
      801,
      357,
      784,
      426,
      745,
      484,
      709,
      517,
      663,
      516,
      594,
      483,
      542,
      430
    ),
    poly(
      light,
      594,
      277,
      634,
      187,
      733,
      172,
      789,
      244,
      787,
      311,
      801,
      357,
      784,
      426,
      745,
      484,
      713,
      508,
      662,
      486,
      621,
      439,
      641,
      452,
      613,
      405,
      595,
      380
    ),
    poly(
      shade,
      524,
      364,
      530,
      310,
      554,
      309,
      560,
      372,
      588,
      367,
      573,
      404,
      608,
      462,
      652,
      498,
      605,
      475,
      550,
      424
    ),
    poly(shade, 575, 315, 589, 253, 648, 244, 702, 263, 664, 274, 626, 272, 596, 290),
    poly(skin, 585, 312, 618, 284, 666, 283, 686, 310, 656, 339, 595, 334, 626, 325),
    poly(skin, 732, 268, 768, 249, 787, 258, 790, 328, 751, 321),
    poly(dark, 720, 313, 738, 350, 760, 374, 747, 390, 726, 392, 749, 376, 735, 360),
    poly(skin, 716, 332, 702, 381, 718, 394, 739, 380, 712, 380),
    poly(shade, 701, 383, 710, 378, 718, 385, 710, 384),
    poly(skin, 642, 346, 669, 348, 636, 362, 609, 361),
    pen(shade, 3, 645, 366, 649, 361),
    pen(shade, 3, 656, 363, 660, 358),
    poly(light, 532, 313, 511, 293, 477, 306, 475, 348, 498, 381, 527, 396, 549, 376),
    poly(shade, 523, 330, 507, 311, 488, 320, 490, 344, 503, 332, 517, 353, 510, 367, 527, 366),
    disc(dark, 516, 385, 15),
    disc(gold, 516, 385, 10),
    disc(paper, 514, 382, 4),
    poly(
      dark,
      468,
      287,
      504,
      158,
      638,
      112,
      743,
      150,
      775,
      173,
      747,
      201,
      653,
      231,
      714,
      204,
      638,
      204,
      562,
      241,
      547,
      348,
      529,
      331,
      519,
      292
    ),
    poly(
      blue,
      465,
      255,
      459,
      206,
      511,
      145,
      606,
      119,
      524,
      112,
      615,
      77,
      700,
      80,
      766,
      125,
      811,
      133,
      759,
      171,
      630,
      195,
      711,
      161,
      584,
      185,
      526,
      225,
      507,
      276,
      524,
      207
    ),
    poly(
      '#475372',
      484,
      190,
      556,
      144,
      634,
      133,
      590,
      151,
      685,
      118,
      665,
      144,
      717,
      124,
      645,
      171,
      656,
      150,
      536,
      183,
      561,
      164
    ),
    poly('#ff9050', 457, 207, 476, 152, 528, 125, 491, 155, 511, 149),
    pen('#f5a668', 4, 562, 103, 608, 79, 677, 72)
  ]
  function eyeCel(look, closed = false) {
    const s = [
      poly(dark, 579, 279, 600, 258, 661, 247, 688, 262, 650, 258, 600, 274),
      poly(dark, 737, 263, 765, 240, 782, 240, 789, 253, 768, 252)
    ]
    if (closed)
      s.push(pen(dark, 7, 601, 307, 631, 314, 667, 308), pen(dark, 6, 746, 306, 772, 310, 786, 303))
    else {
      s.push(
        poly(dark, 589, 294, 610, 286, 649, 280, 673, 289, 683, 308, 652, 319, 621, 315),
        poly(paper, 600, 297, 621, 289, 648, 287, 669, 296, 678, 307, 651, 313, 622, 310),
        poly(dark, 738, 300, 752, 283, 779, 279, 791, 286, 790, 300, 774, 311, 746, 309),
        poly(paper, 744, 301, 756, 289, 778, 285, 787, 290, 786, 301, 769, 307, 749, 305)
      )
      for (const [x, y, r] of [
        [638 + look * 17, 300, 13],
        [766 + look * 9, 296, 11]
      ]) {
        s.push(
          disc(dark, x, y, r),
          disc(turq, x, y + 3, r - 4),
          disc(dark, x, y - 1, r - 5),
          disc(paper, x + 4, y - 5, 3)
        )
      }
    }
    return { id: uid(), strokes: s }
  }
  const forward = { ...eyeCel(1), name: 'Window' }
  const aside = { ...eyeCel(-1), name: 'Side glance' }
  const blink = { ...eyeCel(0, true), name: 'Blink' }
  eyes.library = [forward, aside, blink]
  eyes.cels = { 1: forward, 10: blink, 12: aside, 33: blink, 35: forward }
  const rest = {
    id: uid(),
    name: 'Rest',
    strokes: [
      poly(dark, 650, 421, 681, 423, 724, 420, 741, 423, 709, 430, 674, 429),
      poly(skin, 681, 437, 723, 436, 708, 446)
    ]
  }
  const reply = {
    id: uid(),
    name: 'Reply',
    strokes: [
      poly(dark, 648, 419, 681, 418, 714, 413, 744, 419, 732, 443, 708, 457, 687, 452),
      poly(paper, 661, 421, 710, 419, 737, 421, 726, 431, 674, 432),
      poly(ruby, 684, 443, 701, 438, 722, 443, 712, 452, 699, 451)
    ]
  }
  const smile = {
    id: uid(),
    strokes: [
      poly(dark, 636, 409, 669, 419, 710, 422, 737, 418, 710, 429, 671, 426),
      pen(shade, 3, 632, 415, 638, 407, 646, 406)
    ]
  }
  mouth.library = [rest, reply]
  mouth.cels = { 1: rest, 14: reply, 18: rest, 20: reply, 25: rest, 28: smile, 39: rest }
  return p
}
