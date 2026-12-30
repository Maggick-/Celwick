import test from 'node:test'
import assert from 'node:assert/strict'
import { cableDemo } from '../src/cable.js'
import { ravineDemo } from '../src/ravine.js'
import {
  defaultPose,
  parseProject,
  serialize,
  resize,
  editRow,
  keyPose,
  createProject
} from '../src/model.js'
import {
  contactRange,
  pivotWorld,
  chainPoints,
  groupLayers,
  jointLimits,
  switchFK,
  bakeLimb
} from '../src/character.js'
import {
  activeContact,
  canParent,
  worldMatrix,
  removeLayer,
  reparent,
  transformPoint,
  exportRig,
  importRig
} from '../src/rig.js'
import { onionSamples, tagList, defaultOnion } from '../src/onion.js'
const round = p => parseProject(serialize(p))
function near(a, b, epsilon = 1e-5) {
  const error = Math.hypot(...a.map((v, i) => v - b[i]))
  assert.ok(error < epsilon, 'error ' + error + ' between ' + a + ' and ' + b)
}
const moveStrap = p => editRow(p, 1, r => keyPose(r, 13, { x: 60, y: 19 }))
test('a live grip follows a retake of only the strap and still matches after baking and removing the prop', () => {
  const p = cableDemo(),
    q = moveStrap(p)
  assert.equal(q.layers[4], p.layers[4])
  const reopened = round(q),
    baked = round(bakeLimb(reopened, 4)),
    released = round(removeLayer(baked, 1))
  for (let f = 1; f <= 48; f++) {
    near(pivotWorld(reopened, 0, f), pivotWorld(reopened, 1, f))
    near(worldMatrix(released, 0, f), worldMatrix(q, 0, f))
  }
  near(pivotWorld(reopened, 0, 13), [919, 234])
  const ghost = worldMatrix(p, 0, 13, { index: 1, pose: { ...defaultPose, x: 60, y: 19 } })
  near(ghost, worldMatrix(q, 0, 13))
  assert.throws(() => removeLayer(q, 1), /tracked prop/)
})
test('scene pins split a prop range with exact outside poses, trim on resize and switch to FK at a single edit', () => {
  const p = cableDemo()
  const q = round(contactRange(p, 4, 13, 9, 17))
  assert.deepEqual(
    q.layers[4].chain.contacts.map(c => [c.first, c.last]),
    [
      [1, 8],
      [9, 17],
      [18, 48]
    ]
  )
  for (let f = 1; f <= 48; f++) near(pivotWorld(q, 0, f), pivotWorld(p, 0, f < 9 || f > 17 ? f : 13))
  const trimmed = round(resize(q, 15))
  assert.deepEqual(
    trimmed.layers[4].chain.contacts.map(c => c.last),
    [8, 15]
  )
  const r = switchFK(q, 4, 15)
  assert.equal(activeContact(r.layers[4], 15), undefined)
  near(worldMatrix(r, 0, 15), worldMatrix(q, 0, 15))
  assert.throws(() => contactRange(p, 4, 16, 23, 32), /playhead/)
  assert.throws(() => contactRange(p, 4, 13, 15, 12), /range/)
  const cleared = contactRange(q, 4, 13, 1, 48, null, true)
  assert.equal(cleared.layers[4].chain.contacts.length, 0)
  near(pivotWorld(cleared, 0, 11), pivotWorld(p, 0, 11))
})
test('binding retains the initial grip offset as a prop rotates and scales', () => {
  let p = cableDemo()
  p = contactRange(p, 4, 1, 1, 48, null, true)
  p = editRow(p, 1, r => {
    r.keys = { 1: { ...defaultPose, x: 30 }, 13: { ...defaultPose, x: 0, angle: 90, scale: 150 } }
  })
  const q = round(contactRange(p, 4, 1, 1, 48, p.layers[1].id))
  for (let f = 1; f <= 48; f++) near(pivotWorld(q, 0, f), transformPoint(worldMatrix(q, 1, f), [829, 215]))
})
test('live contacts reject direct, parent and imported dependency loops', () => {
  const p = cableDemo()
  assert.equal(canParent(p, 1, 0), false)
  assert.throws(() => reparent(p, 1, p.layers[4].id), /ancestor/)
  assert.throws(() => contactRange(p, 4, 15, 14, 16, p.layers[0].id), /depends/)
  for (const patch of [
    s => (s.prop = p.layers[3].id),
    s => (s.prop = 'missing'),
    s => (s.last = 49),
    s => (s.x = Infinity),
    s => (s.first = 0)
  ]) {
    const q = structuredClone(p)
    patch(q.layers[4].chain.contacts[0])
    assert.throws(() => round(q))
  }
  const q = structuredClone(p)
  q.layers[1].parent = q.layers[0].id
  assert.throws(() => round(q), /depend/)
})
test('two characters can share a contact but cannot drive each other in disjoint intervals', () => {
  const p = cableDemo()
  const pair = importRig(p, exportRig(p, 5), p.layers.length).project
  const secondArm = pair.layers.findIndex((r, i) => i >= p.layers.length && r.chain)
  const secondGlove = pair.layers.findIndex(r => r.id === pair.layers[secondArm].chain.tip)
  const q = round(contactRange(pair, secondArm, 1, 1, 12, p.layers[0].id))
  const moved = moveStrap(q)
  for (let frame = 1; frame <= 12; frame++)
    near(pivotWorld(moved, secondGlove, frame), pivotWorld(moved, 0, frame))
  assert.throws(() => contactRange(q, 4, 25, 25, 48, q.layers[secondGlove].id), /depends/)
  const released = contactRange(q, secondArm, 1, 1, 12, null, true)
  round(contactRange(released, 4, 25, 25, 48, q.layers[secondGlove].id))
})
test('a template retains internal prop links and samples external contacts without foreign references', () => {
  const p = moveStrap(cableDemo())
  p.layers[4].onion = { ...defaultOnion, mode: 'tag', tags: [1, 13, 25], shift: [-120, 0, 70, 8] }
  const q = groupLayers(p, 5, [p.layers[1].id], 'Car')
  const target = createProject('Square', 640, 640)
  const internal = round(importRig(target, exportRig(q, 5)).project)
  const arm = internal.layers.find(r => r.name === 'Upper arm'),
    strap = internal.layers.find(r => r.name === 'Strap')
  assert.equal(arm.chain.contacts[0].prop, strap.id)
  assert.deepEqual(arm.onion.shift, [-60, 0, 35, 4])
  assert.deepEqual(arm.onion.tags, [1, 13, 25])
  assert.notEqual(arm.chain.contacts[0].prop, p.layers[1].id)
  const external = round(importRig(target, exportRig(p, 5)).project)
  const detached = external.layers.find(r => r.name === 'Upper arm')
  assert.ok(detached.chain.contacts.every(c => !c.prop))
  for (const scene of [external, internal]) {
    const wrist = scene.layers.findIndex(r => r.name === 'Glove')
    for (let f = 1; f <= 48; f++) {
      const [x, y] = pivotWorld(p, 0, f)
      near(pivotWorld(scene, wrist, f), [x / 2, y / 2 + 140])
    }
  }
})
test('min and max flexion constrain the elbow angle without stretching either segment', () => {
  const p = cableDemo()
  const lengths = ([a, b, c]) => [
    Math.hypot(b[0] - a[0], b[1] - a[1]),
    Math.hypot(b[0] - c[0], b[1] - c[1])
  ]
  for (const [min, max, target] of [
    [0, 12, 12],
    [103, 180, 103],
    [45, 45, 45]
  ]) {
    const q = round(jointLimits(p, 4, min, max))
    const [a, b, c] = chainPoints(q, 4, 13),
      [u, v] = lengths([a, b, c])
    near(lengths(chainPoints(p, 4, 13)), [u, v])
    const bend =
      (Math.acos(((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (u * v)) * 180) / Math.PI
    near([bend], [target])
  }
  assert.throws(() => jointLimits(p, 4, 20, 10), /limits/)
  assert.throws(() => jointLimits(p, 4, 0, 182), /limits/)
  p.layers[4].chain.limits = { min: 0, max: 181 }
  assert.throws(() => round(p), /limits/)
})
test('onion skins sample distinct starts, exact frames or tagged holds with per-side shifts and opacity falloff', () => {
  const p = ravineDemo(),
    r = p.layers[1]
  const compare = (f, settings) =>
    onionSamples(r, f, p.length, settings)
      .map(x => x.frame)
      .sort((a, b) => a - b)
  assert.deepEqual(compare(22), [19, 23])
  assert.deepEqual(compare(22, { ...defaultOnion, mode: 'frame' }), [21, 23])
  assert.deepEqual(compare(1, { ...defaultOnion, mode: 'frame', after: 3 }), [2, 3, 4])
  r.onion = {
    ...defaultOnion,
    mode: 'tag',
    before: 2,
    shift: [-22, 0, 15, 3],
    tags: tagList('35, 9,11,11,23', 48)
  }
  const saved = round(p)
  const samples = onionSamples(saved.layers[1], 23, 48)
  assert.deepEqual(
    samples.map(s => s.frame).sort((a, b) => a - b),
    [9, 11, 35]
  )
  assert.deepEqual(
    samples.find(s => s.frame === 35),
    { frame: 35, tint: '#27daff', opacity: 0.3, x: 15, y: 3 }
  )
  assert.equal(samples.find(s => s.frame === 9).opacity, 0.15)
  assert.deepEqual(round(resize(p, 14)).layers[1].onion.tags, [9, 11])
  assert.throws(() => tagList('12, 52', 48))
  r.onion.shift = [0, 1]
  assert.throws(() => round(p), /offsets/)
})
