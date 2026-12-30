import { editRow, keyPose, layer, poseAt, hasArt } from './model.js'
import {
  inBranch,
  isPart,
  pivotOf,
  limbPose,
  worldMatrix,
  parentMatrix,
  transformPoint,
  removeLayer
} from './rig.js'
import { pinAt, sideOf } from './limb.js'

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

export function pinTarget(p, index, f, pin) {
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
  return editRow(p, index, r => keyPose(r, f, { ik }))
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
  const pin = pinAt(row, f)
  check(pin?.enabled, 'Pin the end layer first.')
  if (enabled) {
    const m = worldMatrix(p, tip, f)
    return pinTarget(p, index, f, { ...pin, angle: (Math.atan2(m[1], m[0]) * 180) / Math.PI })
  }
  const current = solve(p, index, f, pin)?.tip
  if (!current) return p
  const next = pinTarget(p, index, f, { ...pin, angle: undefined })
  return editRow(next, tip, r => keyPose(r, f, limitAngle(current)))
}

// IK → FK records both local rotations in the same undo step. Keep the last
// target on the switch key so interpolation up to it remains continuous.
export function switchFK(p, index, f) {
  const lower = checkedChain(p, index)
  const pin = pinAt(p.layers[index], f)
  if (!pin?.enabled) return p
  const angles = solve(p, index, f, pin)
  check(angles, 'The chain has coincident pivots.')
  const next = editRow(p, index, r =>
    keyPose(r, f, { ...limitAngle(angles.upper), ik: { ...pin, enabled: false } })
  )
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
    const pin = pinAt(p.layers[index], f)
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
    const pin = pinAt(row, f)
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
      const pin = pinAt(row, f)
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
    parts.push({ id: row.id, pose })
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
  let next = p
  for (const { id, pose } of item.parts) {
    const i = byId(p, id)
    check(i >= 0 && inBranch(p, i, index), 'A joint has moved to another branch. Reconnect it first.')
    unlocked(p.layers[i])
    next = editRow(next, i, r => {
      const copy = { ...pose }
      if (!r.chain) delete copy.ik
      keyPose(r, f, copy)
      r.keys[f] = copy
    })
  }
  return next
}

export function forgetPose(p, index, name) {
  unlocked(p.layers[index])
  return editRow(p, index, r => {
    r.poseBook = (r.poseBook ?? []).filter(x => x.name !== name)
  })
}
