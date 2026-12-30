import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, blank, defaultPose, layer, frames } from '../src/model.js'
import { advanceCel, holdAt, moveRange, planMove, selection } from '../src/timing.js'

function windowScene() {
  const p = createProject('Window', 1280, 720, 24, 24)
  p.layers = ['Torso', 'Curtain', 'Bird'].map(layer)
  for (let i = 1; i <= 24; i += 2) p.layers[1].cels[i] = { ...blank(), art: ['scarf', i] }
  for (let i = 1; i <= 24; i += 4) p.layers[2].cels[i] = { ...blank(), art: ['birds', i] }
  p.layers[1].keys = { 5: { ...defaultPose }, 7: { ...defaultPose, x: 30 }, 9: { ...defaultPose, x: 55 } }
  return p
}

test('a range of drawings moves as one immutable edit without changing motion, the torso or bird', () => {
  const p = windowScene(),
    r = selection(1, 'cels', 9, 5)
  const plan = planMove(p, r, 1)
  assert.deepEqual(plan.starts, [5, 7, 9])
  assert.deepEqual(plan.destination, selection(1, 'cels', 6, 10))
  const { project: q, destination } = moveRange(p, r, 1)
  for (const n of [5, 7, 9]) {
    assert.equal(q.layers[1].cels[n + 1], p.layers[1].cels[n])
    assert.equal(q.layers[1].cels[n], undefined)
  }
  assert.equal(p.layers[1].cels[6], undefined)
  assert.equal(q.layers[0], p.layers[0])
  assert.equal(q.layers[2], p.layers[2])
  assert.equal(q.layers[1].keys, p.layers[1].keys)
  assert.deepEqual(moveRange(q, destination, -1).project, p)
})

test('overlapping moves handle adjacent keys, an intentional blank and frame 24', () => {
  const p = windowScene()
  const row = p.layers[0]
  row.cels = { 21: blank(), 22: blank(), 23: blank() }
  const { project: q, destination } = moveRange(p, selection(0, 'cels', 21, 23), 1)
  assert.deepEqual(frames(q.layers[0].cels), [22, 23, 24])
  assert.equal(q.layers[0].cels[23], row.cels[22])
  assert.deepEqual(moveRange(q, destination, -1).project, p)
  assert.throws(() => moveRange(q, destination, 1), /outside/)
})

test('reject collisions, empty selections, locked layers and out-of-bounds moves without mutation', () => {
  const p = windowScene(),
    r = selection(1, 'cels', 5, 9)
  const before = structuredClone(p)
  assert.throws(() => moveRange(p, r, 2), /already/)
  assert.throws(() => moveRange(p, r, -2), /already/)
  assert.throws(() => moveRange(p, r, -5), /outside/)
  assert.throws(() => moveRange(p, selection(1, 'cels', 6), 1), /at least one/)
  assert.deepEqual(p, before)
  p.layers[1].locked = true
  assert.throws(() => moveRange(p, r, 1), /Unlock/)
  assert.throws(() => advanceCel(p, 1, 7, 'blank', 1), /Unlock/)
})

test('motion and camera edits preserve exposure and other transform tracks', () => {
  const p = windowScene()
  p.camera = { keys: { 1: { ...defaultPose } } }
  const { project: q } = moveRange(p, selection(1, 'keys', 5, 9), 1)
  assert.equal(q.layers[1].cels, p.layers[1].cels)
  assert.deepEqual(frames(q.layers[1].keys), [6, 8, 10])
  assert.equal(q.camera, p.camera)
  const { project: v } = moveRange(q, selection(-1, 'keys', 1), 23)
  assert.equal(v.camera.keys[24], q.camera.keys[1])
  assert.equal(v.layers, q.layers)
})

test('one-, two- and four-frame advances use independent drawings and never cross an occupied key', () => {
  const p = windowScene()
  p.layers[0].cels[1] = { ...blank(), art: ['wind', 1] }
  for (const step of [1, 2, 4]) {
    const { project: q, frame } = advanceCel(p, 0, 1, 'duplicate', step)
    const row = q.layers[0]
    assert.equal(frame, 1 + step)
    assert.notEqual(row.cels[frame].id, row.cels[1].id)
    assert.deepEqual(row.cels[frame].art, row.cels[1].art)
    assert.equal(holdAt(row, 1, p.length).duration, step)
    assert.throws(() => advanceCel(q, 0, 1, 'blank', 4), /blocked/)
    assert.throws(() => advanceCel(q, 0, 1, 'duplicate', step), /blocked/)
  }
  const { project: q, frame } = advanceCel(p, 0, 23, 'blank', 4)
  assert.equal(frame, 24)
  assert.deepEqual(q.layers[0].cels[24].strokes, [])
  assert.equal(q.layers[0].cels[24].art, undefined)
  assert.deepEqual(holdAt(q.layers[0], 23, 24), { start: 1, end: 23, duration: 23 })
  assert.throws(() => advanceCel(q, 0, 24, 'blank', 1), /last frame/)
})
