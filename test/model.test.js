import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  demo,
  createProject,
  editRow,
  heldAt,
  drawing,
  addStroke,
  moveKey,
  resize,
  keyPose,
  poseAt,
  toLocal,
  parseProject,
  serialize
} from '../src/model.js'

test('mixed exposures at 24 fps survive project round trip', () => {
  const p = demo()
  assert.deepEqual(parseProject(serialize(p)), p)
  assert.deepEqual(
    p.layers.map(row => heldAt(row.cels, 8)),
    [7, 7, 7, 5, 1, 1]
  )
})
test('drawing into a hold splits it without changing the original or other layers', () => {
  const p = demo(),
    stroke = { tool: 'brush', size: 4, color: '#130007', opacity: 100, points: [[0, 0, 1]] }
  const q = editRow(p, 1, row => addStroke(row, 2, stroke))
  assert.equal(q.layers[0], p.layers[0])
  assert.deepEqual(drawing(q.layers[1], 2).art, ['scarf', 1])
  assert.equal(drawing(q.layers[1], 2).strokes.length, 1)
  assert.equal(drawing(p.layers[1], 2).strokes.length, 0)
  assert.equal(drawing(q.layers[1], 3).strokes.length, 0)
  assert.deepEqual(parseProject(serialize(q)), q)
})
test('motion has an implicit origin, independent easing and inverse drawing coordinates', () => {
  const p = createProject(),
    row = p.layers[0]
  keyPose(row, 11, { x: 200, angle: 90, scale: 200 })
  assert.equal(poseAt(row, 6).x, 100)
  assert.equal(poseAt(row, 6).angle, 45)
  assert.deepEqual(toLocal([840, 380], poseAt(row, 11), p), [650, 360])
  keyPose(row, 1, { ease: 'smooth' })
  assert.ok(poseAt(row, 3).x < 40)
  keyPose(row, 1, { ease: 'hold' })
  assert.equal(poseAt(row, 10).x, 0)
  assert.equal(poseAt(row, 12).x, 200)
})
test('retiming cannot overwrite a drawing and shortening trims both tracks', () => {
  const p = demo(),
    row = p.layers[1]
  assert.equal(moveKey(row.cels, 1, 3), false)
  assert.equal(moveKey(row.cels, 1, 2), true)
  assert.equal(drawing(row, 1), undefined)
  keyPose(row, 10, { x: 80 })
  const q = resize(p, 4)
  assert.deepEqual(Object.keys(q.layers[1].cels), ['2', '3'])
  assert.equal(q.layers[1].keys[10], undefined)
  assert.equal(row.keys[10].x, 80)
})
test('reject unsupported formats, invalid frames, remote artwork and unsafe sizes', () => {
  for (const patch of [{ version: 3 }, { width: 1e8 }, { layers: [] }, { fps: 0 }])
    assert.throws(() => parseProject(JSON.stringify({ ...demo(), ...patch })))
  const p = demo()
  p.layers[0].cels[1].image = 'https://example.com/'
  assert.throws(() => parseProject(serialize(p)))
  p.layers[0].cels[0] = { strokes: [] }
  assert.throws(() => parseProject(serialize(p)))
})
