import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createProject,
  layer,
  keyPose,
  poseAt,
  serialize,
  parseProject,
  editRow,
  defaultPose
} from '../src/model.js'
import {
  worldMatrix,
  reparent,
  removeLayer,
  groupOpacity,
  exportRig,
  importRig,
  copyLayer
} from '../src/rig.js'
import { pinAt, solveLimb } from '../src/limb.js'
import { timingPatch, pathPoints } from '../src/curve.js'
import { cableDemo } from '../src/cable.js'
import {
  groupLayers,
  ungroup,
  pinTarget,
  pinHere,
  connectLimb,
  switchFK,
  holdRotation,
  pivotWorld,
  savePose,
  recallPose,
  forgetPose,
  bakeLimb
} from '../src/character.js'

const reopen = p => parseProject(serialize(p))
function near(a, b, tolerance = 1e-6) {
  assert.equal(a.length, b.length)
  const error = Math.hypot(...a.map((v, i) => v - b[i]))
  assert.ok(
    error < tolerance,
    'Expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a) + ' (error ' + error + ')'
  )
}
function footRig() {
  const p = createProject()
  const [hips, thigh, shin, foot] = (p.layers = ['Hips', 'Thigh', 'Shin', 'Foot'].map(layer))
  thigh.parent = hips.id
  shin.parent = thigh.id
  foot.parent = shin.id
  hips.pivot = { x: 460, y: 242 }
  thigh.pivot = { x: 470, y: 245 }
  shin.pivot = { x: 502, y: 324 }
  foot.pivot = { x: 475, y: 404 }
  keyPose(hips, 1, { angle: -5, y: 18 })
  keyPose(hips, 24, { angle: 5, y: 22, x: 48, scale: 105 })
  keyPose(hips, 48, { angle: 0, y: 12, x: 8, scale: 99 })
  return connectLimb(p, 1, 1, shin.id, foot.id)
}

test('moving cable grip and gloved hand coincide for every frame and after template resizing', () => {
  const p = reopen(cableDemo())
  for (let f = 1; f <= 48; f++) near(pivotWorld(p, 0, f), pivotWorld(p, 1, f))
  const template = exportRig(p, 5, 1)
  const q = reopen(importRig(createProject('Square', 640, 640), template).project)
  const wrist = q.layers.findIndex(r => r.name === 'Glove')
  const arm = q.layers.find(r => r.name === 'Upper arm')
  assert.notEqual(arm.chain.tip, p.layers[0].id)
  assert.equal(arm.poseBook[0].parts.length, 3)
  for (let f = 1; f <= 48; f++) {
    const [x, y] = pivotWorld(p, 1, f)
    near(pivotWorld(q, wrist, f), [0.5 * x, 0.5 * y + 140])
  }
})

test('a planted foot stays within one pixel under an animated hip and tracks a moving platform', () => {
  let p = footRig()
  const planted = pivotWorld(p, 3, 1)
  p = editRow(p, 1, r => keyPose(r, 8, { scale: 106 }))
  for (let f = 1; f <= 48; f++) near(pivotWorld(p, 3, f), planted, 1)
  const pin = pinAt(p.layers[1], 1)
  const scroll = reopen(pinTarget(p, 1, 48, { ...pin, x: pin.x + 42 }))
  for (let f = 1; f <= 48; f++) near(pivotWorld(scroll, 3, f), [pin.x + (42 * (f - 1)) / 47, pin.y], 1)
  const flipped = pinTarget(p, 1, 1, { ...pin, pole: -pin.pole })
  near(pivotWorld(flipped, 3, 1), planted)
  assert.notDeepEqual(pivotWorld(flipped, 2, 1), pivotWorld(p, 2, 1))
})

test('pinning a sole holds its world angle through a hip rotation and matches both release and bake', () => {
  const p = reopen(holdRotation(footRig(), 1, 1, true))
  const angle = (p, f) => {
    const m = worldMatrix(p, 3, f)
    return Math.atan2(m[1], m[0])
  }
  const baked = reopen(bakeLimb(p, 1))
  for (let f = 1; f <= 48; f++) {
    near([angle(p, f)], [angle(p, 1)])
    near(worldMatrix(baked, 3, f), worldMatrix(p, 3, f))
  }
  const released = holdRotation(p, 1, 22, false)
  near(worldMatrix(released, 3, 22), worldMatrix(p, 3, 22))
  near(worldMatrix(switchFK(p, 1, 22), 3, 22), worldMatrix(p, 3, 22))
  assert.ok(Math.abs(angle(released, 40) - angle(p, 40)) > 0.001)
})

test('FK switch, repin and full bake preserve visible poses and eliminate stale constraints', () => {
  const p = cableDemo(),
    f = 19
  const q = reopen(switchFK(p, 4, f))
  assert.ok(!pinAt(q.layers[4], f).enabled)
  const r = pinHere(q, 4, f)
  for (const index of [0, 3, 4]) {
    near(worldMatrix(q, index, f), worldMatrix(p, index, f))
    near(worldMatrix(r, index, f), worldMatrix(p, index, f))
  }
  const baked = reopen(bakeLimb(p, 4))
  assert.equal(baked.layers[4].chain, undefined)
  for (let n = 1; n <= 48; n++)
    for (const i of [0, 3, 4]) near(worldMatrix(p, i, n), worldMatrix(baked, i, n))
  assert.doesNotThrow(() => removeLayer(baked, 3))
  assert.throws(() => removeLayer(p, 3), /Bake/)
  assert.throws(() => reparent(p, 0, null), /Bake/)
  assert.equal(copyLayer(p.layers[4]).chain, undefined)
})

test('unreachable targets stop at full extension and zero lengths cannot be bound', () => {
  const p = footRig(),
    pin = pinAt(p.layers[1], 1)
  const q = pinTarget(p, 1, 1, { ...pin, x: 12000 })
  assert.ok(Math.abs(pivotWorld(q, 3, 1)[0]) < 1000)
  assert.equal(solveLimb([0, 0], [0, 0], [0, 1], pin), null)
  const folded = solveLimb([0, 0], [0, 1], [0, 0], { x: 0, y: 0, pole: 1 })
  assert.ok(Number.isFinite(folded.lower))
  assert.throws(() => connectLimb(p, 0, 1, p.layers[1].id, p.layers[2].id), /belong/)
  assert.throws(() => pinTarget(p, 1, 1, { ...pin, pole: 0 }))
})

test('keyed pole points guide the elbow, interpolate and preserve the moving pin', () => {
  let p = cableDemo()
  const start = pinAt(p.layers[4], 1)
  const end = pinAt(p.layers[4], 13)
  p = pinTarget(p, 4, 1, { ...start, polePoint: [220, 220] })
  p = pinTarget(p, 4, 13, { ...end, polePoint: [180, 130] })
  p = reopen(p)
  near(pinAt(p.layers[4], 7).polePoint, [200, 175])
  const before = cableDemo()
  for (let f = 1; f <= 13; f++) {
    near(pivotWorld(p, 0, f), pivotWorld(before, 0, f))
    assert.ok(pivotWorld(p, 3, f)[0] < pivotWorld(before, 3, f)[0])
  }
  const scaled = importRig(createProject('Square', 640, 640), exportRig(p, 5)).project
  const arm = scaled.layers.find(r => r.name === 'Upper arm')
  near(pinAt(arm, 7).polePoint, [100, 227.5])
})

test('layer groups preserve the stack, inherit opacity and restore children on release', () => {
  const p = cableDemo()
  const q = reopen(groupLayers(p, 5, [p.layers[1].id], 'Car'))
  assert.equal(q.layers[1].parent, q.layers[5].id)
  assert.equal(q.layers[6].parent, q.layers[5].id)
  near(pivotWorld(p, 1, 17), pivotWorld(q, 1, 17))
  const dim = editRow(q, 5, g => {
    g.opacity = 40
  })
  assert.equal(groupOpacity(dim, 0), 0.4)
  assert.equal(groupOpacity(dim, 7), 1)
  const hidden = editRow(q, 5, g => {
    g.visible = false
  })
  assert.equal(groupOpacity(hidden, 0), 0)
  assert.equal(groupOpacity(hidden, 4), 0)
  const released = reopen(ungroup(q, 5, 17))
  assert.equal(released.layers[1].parent, null)
  assert.equal(released.layers[5].parent, null)
  assert.throws(() => groupLayers(p, 1, [p.layers[2].id], 'Mismatch'), /common parent/)
  assert.throws(() => groupLayers(p, 0, [], 'Glove'), /IK/)
})

test('pose presets restore every descendant in one immutable edit and respect locks', () => {
  const p = cableDemo()
  const withPose = reopen(savePose(p, 5, 13, 'Swing'))
  const copied = reopen(recallPose(withPose, 5, 37, 'Swing'))
  for (const i of [0, 2, 3, 4, 5]) near(worldMatrix(copied, i, 37), worldMatrix(p, i, 13))
  const locked = editRow(withPose, 2, r => {
    r.locked = true
  })
  assert.throws(() => recallPose(locked, 5, 24, 'Swing'), /Unlock/)
  assert.ok(!withPose.layers[4].keys[24])
  assert.equal(forgetPose(withPose, 5, 'Swing').layers[5].poseBook.length, 0)
  assert.equal(withPose.layers[5].poseBook.length, 1)
})

test('camera channel overrides move a pan during a held zoom and reset independently', () => {
  const p = createProject()
  const key = { ...defaultPose, ease: 'hold' }
  const pan = timingPatch(key, 'x', { ease: 'linear' })
  const roll = timingPatch({ ...key, ...pan }, 'angle', { ease: 'curve', curve: [0.1, 0.6, 0.2, 0.8] })
  p.camera.keys = { 1: { ...key, ...roll }, 11: { ...defaultPose, scale: 150, x: 100, y: 42, angle: 80 } }
  const pose = poseAt(reopen(p).camera, 6)
  assert.equal(pose.x, 50)
  assert.equal(pose.scale, 100)
  assert.equal(pose.y, 0)
  assert.ok(pose.angle > 40)
  Object.assign(p.camera.keys[1], timingPatch(pose, 'x', { ease: 'shared' }))
  assert.equal(poseAt(p.camera, 6).x, 0)
  assert.equal(poseAt(p.camera, 6).angle, pose.angle)
})

test('screen-space paths account for the camera at each sample and world paths stay in one view', () => {
  const p = createProject()
  p.camera.keys = { 1: defaultPose, 48: { ...defaultPose, x: 160, y: 10 } }
  p.layers[0].depth = 50
  const screen = pathPoints(p, 0, 1, false, true)
  const world = pathPoints(p, 0, 1, false, false)
  near(world[0], [640, 360])
  near(world.at(-1), world[0])
  near(screen.at(-1), [560, 355])
  near(pathPoints(p, 0, 48, false, false)[0], screen.at(-1))
  near(pathPoints(p, 0, 1, true, false).at(-1), [800, 370])
})

test('broken references and malformed targets, channels and poses fail during import', () => {
  for (const patch of [
    r => {
      r.chain.tip = 'missing'
    },
    r => {
      r.keys[1].ik.x = 1e30
    },
    r => {
      r.keys[1].ik.enabled = 2
    },
    r => {
      r.keys[1].channels = { x: { ease: 'curve', curve: [0, 1, 0, 5] } }
    },
    r => {
      r.keys[1].channels = { z: { ease: 'hold' } }
    },
    r => {
      r.poseBook[0].parts[0].id = 'deleted'
    },
    r => {
      r.poseBook[0].parts[1].pose.scale = 0
    }
  ]) {
    const p = cableDemo()
    patch(p.layers[4])
    assert.throws(() => reopen(p))
  }
})
