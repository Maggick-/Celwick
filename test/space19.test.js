import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  newStage,
  newCard,
  initialEye,
  stageFaces,
  surfaces,
  trimSet,
  validateStage,
  projectPoint
} from '../src/cards.js'
import {
  branchAt,
  branchProject,
  copyPlane,
  holdoutProblems,
  GRID,
  projectUV,
  scalarAt,
  surfacePoint,
  uncovered
} from '../src/space19.js'
import { createProject, layer } from '../src/model.js'
import { displayMatrix, dragDelta } from '../src/drawing.js'

const image = 'data:image/png;base64,AA=='
const stage = (values = {}) => ({
  ...newStage(),
  images: [image],
  cards: [newCard('Door', 0, { kind: 'wall', uid: 'door', ...values })]
})
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)
const eye = initialEye()

test('a moving branch inherits the parent plane while its hand keeps an independent holdout', () => {
  const p = createProject()
  p.stage = stage()
  p.stage.eye.x = 0.5
  const [root] = p.layers
  const hand = { ...layer('Hand'), parent: root.id }
  p.layers.push(hand)
  p.stage.branches = [
    { layer: root.id, z: 6, keys: { 1: 2, 5: 6 } },
    { layer: hand.id, holdout: 'door' }
  ]
  validateStage(p.stage, 5)
  assert.deepEqual(branchAt(p, 1, 3), { z: 4, holdout: 'door' })
  assert.equal(branchProject(p, 1, 3).stage.actorZ, 4)
  const baked = copyPlane(p, 1, 'bake')
  assert.deepEqual(baked.stage.branches.at(-1), {
    layer: 'bake',
    holdout: 'door',
    z: 6,
    keys: { 1: 2, 5: 6 }
  })
  assert.equal(p.stage.branches.length, 2)
  const fingers = { ...layer('Fingers'), parent: hand.id }
  const contact = {
    ...p,
    layers: [...p.layers, fingers],
    stage: { ...p.stage, branches: [...p.stage.branches, { layer: fingers.id, holdout: false }] }
  }
  validateStage(contact.stage, 5)
  assert.deepEqual(branchAt(contact, 2, 3), { z: 4, holdout: false })
  assert.deepEqual(holdoutProblems(p), [])
  const changed = { ...p, stage: { ...p.stage, cards: [] } }
  assert.match(holdoutProblems(changed)[0], /Hand.*Missing holdout/)
  assert.equal(p.stage.actorZ, 6)
  assert.deepEqual(displayMatrix(p, 0, 3), displayMatrix(p, 1, 3))
  p.stage.branches[1].z = 8
  assert.notDeepEqual(displayMatrix(p, 0, 3), displayMatrix(p, 1, 3))
  p.stage.eye.z = 1
  close(dragDelta(p, 1, 3, [8, 0], false)[0], 7)
  assert.deepEqual(trimSet(p.stage, 3).branches[0].keys, { 1: 2 })
  p.stage.enabled = false
  assert.equal(branchProject(p, 1, 3), p)
})
test('matte-only cards are excluded from beauty and included on request', () => {
  const s = stage({ matteOnly: true })
  assert.equal(stageFaces(s, eye, 1, false).length, 0)
  assert.equal(stageFaces(s, eye, 1, false, true).length, 1)
})
test('the depth mesh displaces the middle, preserves the rim and resolves UV attachments', () => {
  const values = Array((GRID + 1) ** 2).fill(0)
  values[144] = 255
  const s = validateStage(stage({ relief: { amount: 0.25, values } }))
  const [face] = stageFaces(s, eye, 1, false)
  assert.equal(face.mesh.triangles.length, 512)
  assert.deepEqual(surfacePoint(face, 1, 0), face.points[1])
  assert.deepEqual(surfacePoint(face, 1, 1), face.points[2])
  assert.deepEqual(surfacePoint(face, 0.5, 0.5), [0, 0.5, 5.75])
  assert.deepEqual(surfacePoint(face, 0.5 - 0.25 / GRID, 0.5), [-0.25 / GRID, 0.5, 5.8125])
  const floor = stageFaces(stage({ kind: 'floor', relief: { amount: 0.25, values } }), eye, 1, false)[0]
  assert.deepEqual(surfacePoint(floor, 0.5, 0.5), [0, 0.25, 6])
})
test('homogeneous UVs match the original lens across oblique planes and mark new regions', () => {
  const projector = { eye: { ...eye, x: 0.23, yaw: 3, pitch: 8 }, aspect: 16 / 9 }
  const [face] = stageFaces(stage({ y: 1, yaw: 39, projector }), eye, 1, false)
  assert.equal(uncovered(face).length, 0)
  for (const pt of [...face.points, surfacePoint(face, 0.38, 0.67)]) {
    const [x, y] = projectPoint(pt, projector.eye, 1280, 720)
    const [u, v, w] = projectUV(projector, pt)
    close(u / w, x / 1280)
    close(v / w, y / 720)
  }
  const [wide] = stageFaces(stage({ projector, w: 12, h: 3 }), eye, 1, false)
  assert.ok(uncovered(wide).length >= 2)
})
test('hinged lid rotates around its rear edge, respecting local yaw, keys and overhang', () => {
  const s = stage({
    kind: 'box',
    w: 2,
    h: 1,
    d: 1,
    yaw: 90,
    hinge: { angle: 0, keys: { 1: 0, 7: 90 }, lip: 0.1 }
  })
  const top = f => surfaces(s.cards[0], eye, f).find(face => face.mode === 'top')
  assert.deepEqual(top(1).points[0], top(7).points[0])
  assert.equal(surfaces(s.cards[0], eye, 7).find(face => face.mode === 'inside').shade, 0.2)
  close(top(7).points[2][1], 2.1)
  close(top(4).points[2][1], 1 + 1.1 / Math.sqrt(2))
  close(top(7).points[3][2] - top(7).points[2][2], 2.2)
  assert.deepEqual(trimSet(s, 6).cards[0].hinge.keys, { 1: 0 })
  assert.equal(scalarAt(30, {}, 15), 30)
})
test('the spill follows the source footprint, independent of its altitude and card orientation', () => {
  const spill = { floor: 0.2, radius: 1.5, power: 65, color: '#ff8000' }
  const s = validateStage(stage({ x: 1, y: 3, z: 7, yaw: 24, glow: 50, spill }))
  const face = stageFaces(s, eye, 1, false).find(a => a.mode === 'spill')
  assert.deepEqual(face.tint, [1, 128 / 255, 0])
  close(face.strength, 0.325)
  assert.deepEqual(surfacePoint(face, 0.5, 0.5), [1, 0.203, 7])
  s.cards[0].glow = 0
  assert.equal(
    stageFaces(s, eye, 1, false).find(a => a.mode === 'spill'),
    undefined
  )
})
test('bad geometry, duplicate branch IDs, invalid key counts and malformed projector fields are rejected', () => {
  for (const bad of [
    { projector: { aspect: 0, eye } },
    { projector: { aspect: 1, eye: { ...eye, fov: 0 } } },
    { relief: { values: [1], amount: 0 } },
    { hinge: { angle: 0, lip: 0, keys: { 9: 10 } } },
    { spill: { floor: 0, radius: 1, power: 1, color: 'red' } },
    { matteOnly: 'yes' }
  ])
    assert.throws(() => validateStage(stage(bad), 8), /stage/)
  const s = stage()
  s.branches = [{ layer: 'same' }, { layer: 'same' }]
  assert.throws(() => validateStage(s), /branch/)
  s.branches = [{ layer: 'same', keys: { 3: -2 } }]
  assert.throws(() => validateStage(s), /key/)
})
