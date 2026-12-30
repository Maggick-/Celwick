import {
  editRow,
  keyPose,
  layer,
  poseAt,
  hasArt,
  drawing,
  frames,
  parseProject,
  serialize
} from './model.js'
import { blendedParts, validateGaze, validateController } from './acting.js'
import {
  inBranch,
  aimPose,
  validatePass,
  passPose,
  activeContact,
  canParent,
  inverse,
  targetAt,
  isPart,
  pivotOf,
  limbPose,
  worldMatrix,
  parentMatrix,
  transformPoint,
  removeLayer
} from './rig.js'
import { sideOf } from './limb.js'

const check = (test, message) => {
  if (!test) throw new Error(message)
}
const byId = (p, id) => p.layers.findIndex(r => r.id === id)
const unlocked = row => check(!row.locked, 'Unlock ' + row.name + ' first.')
const validLabel = name => check(name && name.length <= 80, 'Enter a name of 1 to 80 characters.')

// A group's initial transform is identity. Keeping siblings in their original
// positions preserves both the drawing stack and every local motion track.
export function groupLayers(p, index, ids, name) {
  check(p.layers.length < 48, 'This scene already has 48 layers.')
  name = name.trim()
  validLabel(name)
  const group = layer(name, index)
  group.isGroup = true
  group.parent = p.layers[index].parent
  const children = new Set([...ids, p.layers[index].id])
  const layers = p.layers.map(row => {
    if (!children.has(row.id)) return row
    unlocked(row)
    check(row.parent === group.parent, 'Choose layers with a common parent.')
    check(!isPart(p, row.id), 'Group the upper joint instead of splitting an IK chain.')
    return { ...row, parent: group.id }
  })
  layers.splice(index, 0, group)
  return { ...p, layers }
}

export function ungroup(p, index, frame) {
  const group = p.layers[index]
  check(group.isGroup, 'Select a group.')
  check(
    !group.library.length && !Object.values(group.cels).some(hasArt),
    'Move any artwork and saved drawings off this group before ungrouping.'
  )
  return removeLayer(p, index, frame)
}

export function pivotWorld(p, index, f) {
  const pivot = pivotOf(p, p.layers[index])
  return transformPoint(worldMatrix(p, index, f), [pivot.x, pivot.y])
}

export function chainPoints(p, index, f) {
  const { lower, tip } = p.layers[index].chain
  return [index, byId(p, lower), byId(p, tip)].map(i => pivotWorld(p, i, f))
}

function checkedChain(p, i) {
  const upper = p.layers[i]
  check(upper.chain, 'Connect a three-layer chain first.')
  unlocked(upper)
  const lower = byId(p, upper.chain.lower)
  unlocked(p.layers[lower])
  return lower
}
function solve(p, index, frame, pin) {
  const upper = p.layers[index]
  return limbPose(p, upper, frame, parentMatrix(p, index, frame), poseAt(upper, frame), pin)
}

function replaceContact(row, first, last, next) {
  const contacts = []
  for (const c of row.chain.contacts ?? []) {
    if (c.last < first || c.first > last) contacts.push(c)
    else {
      if (c.first < first) contacts.push({ ...c, last: first - 1 })
      if (c.last > last) contacts.push({ ...c, first: last + 1 })
    }
  }
  if (next) contacts.push(next)
  row.chain = { ...row.chain, contacts: contacts.sort((a, b) => a.first - b.first) }
}

export function contactRange(p, index, f, first, last, prop = null, clear = false) {
  checkedChain(p, index)
  const row = p.layers[index]
  unlocked(p.layers[byId(p, row.chain.tip)])
  check(
    Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last <= p.length && first <= last,
    'Choose an inclusive range inside the scene.'
  )
  if (clear) return editRow(p, index, r => replaceContact(r, first, last))
  check(f >= first && f <= last, 'Set the playhead inside the contact range first.')
  const [start, mid, tip] = chainPoints(p, index, f)
  let [x, y] = tip
  const pole = sideOf(start, mid, tip)
  check(solve(p, index, f, { x, y, pole }), 'Set distinct shoulder, elbow and wrist pivots first.')
  if (prop !== null) {
    const other = byId(p, prop)
    check(
      other >= 0 && canParent(p, index, other),
      'This prop depends on the same joint. Choose another layer.'
    )
    ;[x, y] = transformPoint(inverse(worldMatrix(p, other, f)), tip)
  }
  check(
    [x, y].every(n => Number.isFinite(n) && Math.abs(n) <= 20000),
    'The captured point exceeds the coordinate limit.'
  )
  return editRow(p, index, r =>
    replaceContact(r, first, last, { first, last, x, y, pole, ...(prop ? { prop } : {}) })
  )
}

// Target edits and FK switches release a held contact from that point on.
// A pole or rotation edit changes the posture without dropping the prop.
function releaseAt(row, frame) {
  const c = activeContact(row, frame)
  if (c) replaceContact(row, frame, c.last)
}

export function jointLimits(p, index, min, max) {
  checkedChain(p, index)
  check(
    Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max <= 180 && max >= min,
    'Bend limits must increase from 0° to 180°.'
  )
  return editRow(p, index, r => {
    r.chain = { ...r.chain, limits: { min, max } }
  })
}

export function pinTarget(p, index, f, pin, keepContact = false) {
  checkedChain(p, index)
  const { x, y, pole } = pin
  check(
    [x, y].every(n => Number.isFinite(n) && Math.abs(n) <= 20000) && [1, -1].includes(pole),
    'Choose a target within ±20,000 pixels.'
  )
  check(solve(p, index, f, pin), 'Set distinct shoulder, elbow and wrist pivots first.')
  const ik = { x, y, pole, enabled: true }
  if (pin.angle !== undefined) {
    unlocked(p.layers[byId(p, p.layers[index].chain.tip)])
    check(Number.isFinite(pin.angle) && Math.abs(pin.angle) <= 180, 'Invalid end rotation.')
    ik.angle = pin.angle
  }
  if (pin.polePoint) {
    check(
      pin.polePoint.length === 2 && pin.polePoint.every(n => Number.isFinite(n) && Math.abs(n) <= 20000),
      'Choose a pole within ±20,000 pixels.'
    )
    ik.polePoint = pin.polePoint
  }
  return editRow(p, index, r => {
    if (!keepContact) releaseAt(r, f)
    keyPose(r, f, { ik })
  })
}

// FK → IK uses the existing wrist and bend side, including any animated parent.
export function pinHere(p, index, f) {
  checkedChain(p, index)
  const [start, middle, tip] = chainPoints(p, index, f)
  return pinTarget(p, index, f, { x: tip[0], y: tip[1], pole: sideOf(start, middle, tip) })
}

export function connectLimb(p, index, f, lower, tip) {
  const root = p.layers[index],
    elbow = p.layers[byId(p, lower)],
    hand = p.layers[byId(p, tip)]
  check(
    elbow?.parent === root.id && hand?.parent === lower,
    'Choose a child and its child. Set the parent links in Rig first.'
  )
  for (const joint of [root, elbow, hand]) {
    unlocked(joint)
    check(
      !joint.gaze && !joint.pass,
      'Bake or remove gaze and prop constraints before connecting an IK chain.'
    )
    check(!joint.chain && !isPart(p, joint.id), 'These layers already belong to an IK chain.')
  }
  return pinHere(
    editRow(p, index, r => {
      r.chain = { lower, tip }
    }),
    index,
    f
  )
}

function limitAngle(pose) {
  return Math.abs(pose.angle) > 3600 ? { ...pose, angle: pose.angle % 360 } : pose
}

// A planted sole or gripping hand needs its own world angle when the
// forearm or calf turns. Capture the visible angle on both transitions.
export function holdRotation(p, index, f, enabled) {
  checkedChain(p, index)
  const row = p.layers[index],
    tip = byId(p, row.chain.tip)
  unlocked(p.layers[tip])
  const pin = targetAt(p, row, f)
  check(pin?.enabled, 'Pin the end layer first.')
  if (enabled) {
    const m = worldMatrix(p, tip, f)
    return pinTarget(p, index, f, { ...pin, angle: (Math.atan2(m[1], m[0]) * 180) / Math.PI }, true)
  }
  const current = solve(p, index, f, pin)?.tip
  if (!current) return p
  const next = pinTarget(p, index, f, { ...pin, angle: undefined }, true)
  return editRow(next, tip, r => keyPose(r, f, limitAngle(current)))
}

// IK → FK records both local rotations in the same undo step. Keep the last
// target on the switch key so interpolation up to it remains continuous.
export function switchFK(p, index, f) {
  const lower = checkedChain(p, index)
  const pin = targetAt(p, p.layers[index], f)
  if (!pin?.enabled) return p
  const angles = solve(p, index, f, pin)
  check(angles, 'The chain has coincident pivots.')
  const next = editRow(p, index, r => {
    releaseAt(r, f)
    keyPose(r, f, { ...limitAngle(angles.upper), ik: { ...pin, enabled: false } })
  })
  const keyed = editRow(next, lower, r => keyPose(r, f, limitAngle(angles.lower)))
  if (!angles.tip) return keyed
  const tip = byId(p, p.layers[index].chain.tip)
  unlocked(p.layers[tip])
  return editRow(keyed, tip, r => keyPose(r, f, limitAngle(angles.tip)))
}

export function bakeLimb(p, index) {
  const lower = checkedChain(p, index)
  const tip = byId(p, p.layers[index].chain.tip)
  const upperKeys = {},
    lowerKeys = {},
    tipKeys = {}
  let orient = false
  for (let f = 1; f <= p.length; f++) {
    const pin = targetAt(p, p.layers[index], f)
    const solved = pin?.enabled ? solve(p, index, f, pin) : null
    const { ik, ...upper } = solved?.upper ?? poseAt(p.layers[index], f)
    upperKeys[f] = limitAngle(upper)
    lowerKeys[f] = limitAngle(solved?.lower ?? poseAt(p.layers[lower], f))
    if (solved?.tip) orient = true
    tipKeys[f] = limitAngle(solved?.tip ?? poseAt(p.layers[tip], f))
  }
  const next = editRow(p, index, r => {
    delete r.chain
    r.keys = upperKeys
  })
  const keyed = editRow(next, lower, r => {
    r.keys = lowerKeys
  })
  if (!orient) return keyed
  unlocked(p.layers[tip])
  return editRow(keyed, tip, r => {
    r.keys = tipKeys
  })
}

export function savePose(p, index, f, name) {
  unlocked(p.layers[index])
  name = name.trim()
  validLabel(name)
  const parts = []
  const overrides = new Map()
  for (let i = 0; i < p.layers.length; i++) {
    const row = p.layers[i]
    if (!row.chain || !inBranch(p, i, index)) continue
    const pin = targetAt(p, row, f)
    const angles = pin?.enabled ? solve(p, i, f, pin) : null
    if (angles) {
      overrides.set(row.id, limitAngle(angles.upper))
      overrides.set(row.chain.lower, limitAngle(angles.lower))
      if (angles.tip) overrides.set(row.chain.tip, limitAngle(angles.tip))
    }
  }
  p.layers.forEach((row, i) => {
    if (!inBranch(p, i, index)) return
    const pose = { ...(overrides.get(row.id) ?? poseAt(row, f)) }
    if (row.chain) {
      const pin = targetAt(p, row, f)
      if (pin) pose.ik = pin
      else {
        const [x, y] = pivotWorld(p, byId(p, row.chain.tip), f)
        pose.ik = { x, y, pole: 1, enabled: false }
      }
    }
    check(
      [pose.x, pose.y, pose.ik?.x ?? 0, pose.ik?.y ?? 0].every(n => Math.abs(n) <= 20000),
      'A position exceeds the scene limits.'
    )
    const name = drawing(row, f)?.name
    parts.push({ id: row.id, pose, ...(name ? { drawing: name } : {}) })
  })
  return editRow(p, index, r => {
    const book = r.poseBook ?? []
    check(book.length < 80, 'This layer already holds 80 poses.')
    check(!book.some(x => x.name === name), 'Choose a different name or remove the existing pose.')
    r.poseBook = [...book, { name, parts }]
  })
}

export function recallPose(p, index, f, name) {
  const item = p.layers[index].poseBook?.find(x => x.name === name)
  check(item, 'Choose a saved pose.')
  return applyParts(p, index, f, item.parts, false)
}

function applyParts(p, index, f, parts, drawings) {
  let next = p
  for (const { id, pose, drawing } of parts) {
    const i = byId(p, id)
    check(i >= 0 && inBranch(p, i, index), 'A joint has moved to another branch. Reconnect it first.')
    unlocked(p.layers[i])
    next = editRow(next, i, r => {
      const copy = { ...pose }
      if (!r.chain) delete copy.ik
      else releaseAt(r, f)
      keyPose(r, f, copy)
      r.keys[f] = copy
      if (drawings && drawing) {
        const link = r.library.find(c => c.name === drawing)
        check(
          link,
          'The saved drawing “' +
            drawing +
            '” is missing on ' +
            r.name +
            '. Turn off drawing switches or restore it.'
        )
        const until = frames(r.cels).find(n => n > f) ?? p.length + 1
        check(
          !r.cuePins?.some(n => n >= f && n < until),
          'This would replace a pinned hold on ' + r.name + '. Turn off drawing switches.'
        )
        r.cels[f] = link
      }
    })
  }
  return next
}

export function forgetPose(p, index, name) {
  unlocked(p.layers[index])
  return editRow(p, index, r => {
    r.poseBook = (r.poseBook ?? []).filter(x => x.name !== name)
    if (r.controller?.poses.includes(name)) delete r.controller
  })
}

export function mixPose(p, index, f, c, apply = true) {
  unlocked(p.layers[index])
  validateController(p.layers[index], c)
  const next = editRow(p, index, r => {
    r.controller = { ...c, poses: [...c.poses] }
  })
  if (!apply) return next
  return applyParts(next, index, f, blendedParts(next.layers[index], c), c.drawings)
}

export function setGaze(p, index, gaze) {
  const row = p.layers[index]
  unlocked(row)
  if (gaze === null) return editRow(p, index, r => delete r.gaze)
  validateGaze(gaze)
  check(!row.pass, 'Bake the prop pass before adding a gaze.')
  const target = byId(p, gaze.target)
  check(
    target >= 0 && canParent(p, index, target),
    'Choose a target outside this layer’s dependency chain.'
  )
  check(!row.chain && !isPart(p, row.id), 'Bake the IK chain before adding a gaze to a joint.')
  return editRow(p, index, r => {
    r.gaze = { ...gaze }
  })
}

export function setPass(p, index, data) {
  const row = p.layers[index]
  unlocked(row)
  if (data === null) return editRow(p, index, r => delete r.pass)
  validatePass(p, row, data)
  check(data.last <= p.length, 'End the pass inside the shot.')
  check(
    [data.from, data.to].every(a => canParent(p, index, byId(p, a.id))),
    'This hand depends on the prop. Choose another layer.'
  )
  return editRow(p, index, r => {
    r.pass = structuredClone(data)
  })
}
export const bakeGaze = (p, index) => bakeDriver(p, index, 'gaze', aimPose)
export const bakePass = (p, index) => bakeDriver(p, index, 'pass', passPose)
function bakeDriver(p, index, prop, solve) {
  const row = p.layers[index]
  unlocked(row)
  check(row[prop], 'Choose a target first.')
  const keys = {}
  for (let f = 1; f <= p.length; f++) keys[f] = limitAngle(solve(p, index, f))
  const out = editRow(p, index, r => {
    delete r[prop]
    r.keys = keys
  })
  parseProject(serialize(out))
  return out
}

// The old driver continues moving throughout the handoff. Its first sample
// and the new driver's last sample remain exact, even after trimming the shot.
export function continuedGrip(row, c) {
  const h = c?.handoff
  if (!h) return
  const next = activeContact(row, c.last + 1)
  if (next && !next.handoff && next.prop === h.prop && next.x === h.x && next.y === h.y) return next
}

export function handoff(p, index, { first, last, target, dx = 0, dy = 0, curve = 'smooth', hold = true }) {
  checkedChain(p, index)
  const row = p.layers[index],
    other = byId(p, target)
  unlocked(p.layers[byId(p, row.chain.tip)])
  check(
    Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last > first && last <= p.length,
    'Choose at least two frames within the shot.'
  )
  check(other >= 0 && canParent(p, index, other), 'The new grip target depends on this joint.')
  const c = activeContact(row, first)
  check(
    c && (!c.handoff || (c.first === first && c.first === c.handoff.first && c.last === c.handoff.last)),
    'Start on an existing contact or on the first frame of an untrimmed transfer.'
  )
  const pivot = pivotOf(p, p.layers[other])
  const x = pivot.x + dx,
    y = pivot.y + dy
  check(
    [x, y].every(n => Number.isFinite(n) && Math.abs(n) <= 20000) && ['smooth', 'linear'].includes(curve),
    'Check the target offset and timing.'
  )
  const blend = { prop: target, x, y, first, last, curve }
  const oldEnd = continuedGrip(row, c)?.last ?? c.last
  const ext = hold ? Math.max(last, oldEnd) : last
  return editRow(p, index, r => {
    if (c.handoff) {
      const { handoff, ...rest } = c
      replaceContact(r, first, oldEnd, { ...rest, last: oldEnd })
    }
    replaceContact(r, first, ext, { ...c, first, last, handoff: blend })
    if (ext > last)
      replaceContact(r, last + 1, ext, { prop: target, x, y, first: last + 1, last: ext, pole: c.pole })
  })
}
