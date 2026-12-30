import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, serialize, parseProject, resize, drawing, editRow, keyPose } from '../src/model.js'
import { firefly, doubleStrap } from '../src/acting-demo.js'
import { cableDemo } from '../src/cable.js'
import { layer, defaultPose } from '../src/model.js'
import { aimPose, exportRig, importRig, worldMatrix, removeLayer, copyLayer, reparent } from '../src/rig.js'
import { voiceLevels, levelCues } from '../src/levels.js'
import { trackCard } from '../src/card-track.js'
import { displayMatrix } from '../src/drawing.js'
import { transformPoint } from '../src/rig.js'
import { newStage, newCard, motionPreset, eyeAt, projectPoint } from '../src/cards.js'
import { blendedParts, followPose } from '../src/acting.js'
import {
  setGaze,
  setPass,
  bakePass,
  bakeGaze,
  mixPose,
  forgetPose,
  pivotWorld,
  contactRange,
  handoff,
  bakeLimb,
  groupLayers
} from '../src/character.js'
const round = p => parseProject(serialize(p))
test('card anchors meet an oblique wall through the full camera move with and without actor follow', () => {
  const p = createProject('Set', 960, 540, 48)
  p.stage = motionPreset(newStage(), 48, 'arc', 1)
  p.stage.images = ['data:image/png;base64,AAAA']
  p.stage.cards = [newCard('Wall', 0, { kind: 'wall', x: 0, y: 0, z: 12, w: 4, h: 3, yaw: 30 })]
  for (const follow of [true, false]) {
    p.stage.follow = follow
    const q = round(trackCard(p, 0, 0, { u: 75, v: 50, face: 'main' }))
    for (let f = 1; f <= 48; f++) {
      const screen = projectPoint([Math.cos(Math.PI / 6), 1.5, 11.5], eyeAt(q.stage, f), 960, 540)
      close(transformPoint(displayMatrix(q, 0, f), [480, 270]), screen)
    }
    const updated = trackCard(q, 0, 0, { u: 25, v: 40, face: 'main' })
    assert.equal(updated.layers.length, 2)
    assert.equal(updated.layers[0].id, q.layers[0].id)
    assert.throws(() => trackCard(q, 0, 0, { u: 25, v: 40, face: 'side' }), /surface/)
  }
})
function close(a, b, t = 1e-6) {
  const d = Math.hypot(...a.map((v, i) => v - b[i]))
  assert.ok(d < t, 'difference of ' + d + ' between ' + a + ' and ' + b)
}

test('one prop passes between animated hands while retaining its own orientation and parent', () => {
  const p = createProject('Exchange', 640, 480, 24)
  const [handle, left, right, parent] = (p.layers = ['Handle', 'Left hand', 'Right hand', 'Body'].map(
    layer
  ))
  handle.parent = left.parent = parent.id
  handle.pivot = { x: 178, y: 117 }
  handle.keys[1] = { ...defaultPose, angle: 22 }
  left.keys[1] = { ...defaultPose, x: -140, angle: 90 }
  left.keys[24] = { ...defaultPose, x: -40, angle: 90 }
  parent.keys[1] = { ...defaultPose, y: 70, scale: 90, angle: -25 }
  parent.keys[24] = { ...defaultPose, y: 90, scale: 110, angle: 45 }
  right.keys[1] = { ...defaultPose, x: 75 }
  right.keys[24] = { ...defaultPose, x: 35 }
  const data = {
    first: 11,
    last: 16,
    from: { id: left.id, x: 0, y: 0 },
    to: { id: right.id, x: 0, y: 0 },
    curve: 'linear'
  }
  const q = round(setPass(p, 0, data)),
    baked = round(bakePass(q, 0))
  for (let f = 1; f <= 24; f++) {
    const a = pivotWorld(q, 1, f),
      b = pivotWorld(q, 2, f),
      u = Math.max(0, Math.min(1, (f - 11) / 5))
    close(
      pivotWorld(q, 0, f),
      a.map((v, i) => v + (b[i] - v) * u)
    )
    close(worldMatrix(q, 0, f), worldMatrix(baked, 0, f))
    assert.equal(baked.layers[0].keys[f].angle, 22)
  }
  const revised = round(editRow(q, 2, r => keyPose(r, 16, { x: 55 })))
  close(pivotWorld(revised, 0, 16), pivotWorld(revised, 2, 16))
  assert.throws(() => setPass(q, 2, { ...data, to: { ...data.to, id: handle.id } }), /depends/)
  assert.throws(() => removeLayer(q, 1), /prop pass/)
  assert.throws(() => setPass(q, 0, { ...data, last: 11 }), /two or more/)
  assert.throws(() => setPass(q, 0, { ...data, last: 30 }), /shot/)
})

test('the nine grid stops reproduce branch motion, including the two named mouth shapes', () => {
  const p = round(firefly()),
    head = p.layers[3]
  for (let i = 0; i < 9; i++) {
    const c = { ...head.controller, x: (i % 3) * 50, y: Math.floor(i / 3) * 50 }
    const q = round(mixPose(p, 3, 3, c))
    for (const part of head.poseBook[i].parts) {
      const row = q.layers.find(r => r.id === part.id)
      assert.deepEqual(row.keys[3], part.pose)
      if (part.drawing) assert.equal(drawing(row, 3).name, part.drawing)
    }
  }
  const c = { ...head.controller, x: 68, y: 81 }
  const a = round(mixPose(p, 3, 4, c))
  const b = round(mixPose(mixPose(p, 3, 4, { ...c, x: 20, y: 4 }), 3, 4, c))
  for (const i of [0, 1, 2, 3]) close(worldMatrix(a, i, 4), worldMatrix(b, i, 4))
  assert.equal(drawing(a.layers[2], 4).name, 'Reply')
  assert.equal(drawing(p.layers[2], 4).name, 'Rest')
  assert.equal(drawing(mixPose(p, 3, 4, { ...c, threshold: 80 }).layers[2], 4).name, 'Rest')
  const pinned = editRow(p, 2, r => (r.cuePins = [6]))
  assert.throws(() => mixPose(pinned, 3, 4, c), /pinned/)
  assert.equal(drawing(mixPose(pinned, 3, 4, { ...c, drawings: false }).layers[2], 4).name, 'Rest')
})

test('slider blends angles across the seam, preserves explicit endpoint values and switches IK channels', () => {
  const q = round(cableDemo()),
    arm = q.layers[4]
  const c = { mode: 'pair', poses: ['Reach', 'Sway'], x: 50, y: 0, drawings: false, threshold: 55 }
  const angles = [174, -178]
  arm.poseBook.forEach((s, i) => (s.parts.find(d => d.id === arm.id).pose.angle = angles[i]))
  const pin = blendedParts(arm, c).find(d => d.id === arm.id).pose
  assert.equal(pin.angle, 178)
  assert.equal(pin.ik.x, 880)
  assert.equal(pin.ik.y, 220)
  for (const [x, angle] of [
    [0, 174],
    [100, -178]
  ])
    assert.equal(blendedParts(arm, { ...c, x }).find(d => d.id === arm.id).pose.angle, angle)
  const next = round(mixPose(q, 4, 9, c))
  assert.equal(next.layers[4].chain.contacts[0].last, 8)
  const removed = round(forgetPose(next, 4, 'Sway'))
  assert.equal(removed.layers[4].controller, undefined)
  assert.equal(copyLayer(arm).controller, undefined)
  assert.throws(() => mixPose(q, 4, 1, { ...c, poses: ['Reach', 'Other'] }), /saved poses/)
  assert.throws(() => mixPose(q, 4, 1, { ...c, x: -1 }), /saved poses/)
})

test('live gaze tracks delayed movement in parent space and bakes exactly for head and pupils', () => {
  const p = round(firefly())
  const baked = round(bakeGaze(bakeGaze(p, 0), 3))
  for (let f = 1; f <= p.length; f++) {
    for (const i of [0, 1, 2, 3]) close(worldMatrix(p, i, f), worldMatrix(baked, i, f))
    const q = aimPose(p, 0, f)
    close([Math.hypot(q.x, q.y)], [6])
  }
  const target = { ...p.layers[3].gaze, mode: 'turn', axis: 0, weight: 100, limit: 25 }
  assert.equal(followPose(target, { angle: 0 }, 0, -200).angle, -25)
  assert.equal(followPose(target, { angle: -5 }, 0, 200).angle, 20)
  close(worldMatrix(p, 0, 1), worldMatrix(round(p), 0, 1))
  const latest = setGaze(p, 3, { ...p.layers[3].gaze, lag: 0 })
  assert.notEqual(aimPose(latest, 3, 13).angle, aimPose(p, 3, 13).angle)
})

test('gaze prevents missing or recursive dependencies, including IK contacts and reparenting', () => {
  const p = firefly(),
    g = p.layers[3].gaze
  assert.throws(() => setGaze(p, 3, { ...g, target: p.layers[0].id }), /dependency/)
  assert.throws(() => setGaze(p, 3, { ...g, lag: 25 }), /delay/)
  assert.throws(() => removeLayer(p, 5), /gaze/)
  assert.throws(() => reparent(p, 5, p.layers[3].id), /ancestor/)
  assert.throws(() => exportRig(p, 3), /gaze target/)
  const d = doubleStrap()
  assert.throws(() => setGaze(d, 5, { ...g, target: d.layers[2].id }), /IK chain/)
  assert.throws(() => setGaze(d, 2, { ...g, target: d.layers[0].id }), /dependency/)
  assert.throws(() => round(editRow(p, 3, r => (r.gaze = { ...g, target: 'missing' }))), /gaze target/)
  assert.throws(() => round(editRow(p, 5, r => (r.gaze = { ...g, target: p.layers[3].id }))), /depend/)
})

test('a rig carries grid settings, drawing links and proportional pupil travel into a smaller shot', () => {
  const p = firefly(),
    rig = groupLayers(p, 3, [p.layers[5].id], 'Look')
  const q = round(importRig(createProject('Square', 640, 640), exportRig(rig, 3)).project)
  const i = q.layers.findIndex(r => r.name === 'Head'),
    head = q.layers[i]
  const pupil = q.layers.find(r => r.name === 'Pupils')
  assert.deepEqual(head.controller, p.layers[3].controller)
  assert.equal(pupil.gaze.radius, 3)
  assert.equal(head.gaze.target, q.layers.find(r => r.name === 'Firefly').id)
  assert.notEqual(head.gaze.target, p.layers[5].id)
  const posed = round(mixPose(q, i, 1, { ...head.controller, x: 60, y: 90 }))
  assert.equal(
    drawing(
      posed.layers.find(r => r.name === 'Mouth'),
      1
    ).name,
    'Reply'
  )
})

test('moving grip drivers blend at the requested frames and both respond to retakes after reopening', () => {
  let p = doubleStrap()
  p = editRow(p, 1, r => keyPose(r, 13, { x: 33 }))
  p = editRow(p, 2, r => keyPose(r, 13, { x: -133 }))
  p = round(p)
  for (let f = 1; f <= 48; f++) {
    const a = pivotWorld(p, 1, f),
      b = pivotWorld(p, 2, f)
    const t = f < 11 ? 0 : f <= 16 ? (f - 11) / 5 : f < 29 ? 1 : f <= 36 ? (36 - f) / 7 : 0
    const u = t * t * (3 - 2 * t)
    close(
      pivotWorld(p, 0, f),
      a.map((v, i) => v + u * (b[i] - v))
    )
  }
  const clipped = round(resize(p, 13))
  close(pivotWorld(p, 0, 13), pivotWorld(clipped, 0, 13))
  const masked = round(contactRange(p, 5, 13, 12, 13, null, true))
  for (const f of [11, 14, 15, 16]) close(pivotWorld(p, 0, f), pivotWorld(masked, 0, f))
  const baked = round(bakeLimb(p, 5))
  for (let f = 1; f <= 48; f++) close(worldMatrix(p, 0, f), worldMatrix(baked, 0, f))
  const detached = round(importRig(createProject(), exportRig(p, 6)).project)
  for (let f = 1; f <= 48; f++) close(pivotWorld(detached, 0, f), pivotWorld(p, 0, f))
})

test('grip edits reject invalid drivers and intervals and permit explicit local-space offsets', () => {
  const p = doubleStrap()
  assert.throws(() => removeLayer(p, 2), /tracked prop/)
  assert.throws(() => handoff(p, 5, { first: 10, last: 12, target: p.layers[0].id }), /depends/)
  assert.throws(() => handoff(p, 5, { first: 10, last: 10, target: p.layers[2].id }), /two frames/)
  assert.throws(() => handoff(p, 5, { first: 13, last: 19, target: p.layers[2].id }), /contact/)
  const q = round(
    handoff(p, 5, {
      first: 19,
      last: 24,
      target: p.layers[1].id,
      dx: -15,
      dy: 10,
      hold: false,
      curve: 'linear'
    })
  )
  const [x, y] = pivotWorld(q, 1, 24)
  close(pivotWorld(q, 0, 24), [x - 15, y + 10])
  close(pivotWorld(q, 0, 25), pivotWorld(q, 2, 25))
  p.layers[5].chain.contacts.find(c => c.handoff).handoff.prop = p.layers[0].id
  assert.throws(() => round(p), /depend/)
})

test('local cue analysis honors sample offsets, stereo polarity, thresholds and pinned boundaries', () => {
  const p = createProject('Cues', 180, 120, 12, 24)
  const samples = new Int16Array(4000 * 10)
  for (let n = 4000 * 2; n < 4000 * 8; n++) samples[n] = (n % 2 ? -1 : 1) * (n < 4000 * 6 ? 1800 : 9400)
  p.audio = {
    offset: 2000,
    pcm: Buffer.from(samples.buffer).toString('base64'),
    channels: 2,
    name: 'Test',
    markers: [],
    muted: false
  }
  const row = p.layers[0]
  row.cuePins = [5]
  const { cues } = levelCues(round(p), row)
  assert.deepEqual(
    cues.map(c => [c.start, c.duration, c.label]),
    [
      [2, 2, 'Rest'],
      [4, 1, 'Open'],
      [5, 1, 'Open'],
      [6, 2, 'Open'],
      [8, 2, 'Wide'],
      [10, 2, 'Rest']
    ]
  )
  assert.equal(voiceLevels(p).length, 10)
  assert.equal(
    levelCues(p, row, { wide: null }).cues.some(c => c.label === 'Wide'),
    false
  )
  assert.throws(() => levelCues(p, row, { wide: -70 }), /rest below wide/)
  assert.throws(() => levelCues(p, row, { lane: 'audio2' }), /WAV/)
  p.audio.offset = -2000
  assert.equal(voiceLevels(p).length, 9)
  p.audio.offset = 48000
  assert.throws(() => levelCues(p, row), /outside/)
})
