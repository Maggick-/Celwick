import { test } from 'node:test'
import assert from 'node:assert/strict'
import { petalDemo } from '../src/petal.js'
import { createProject, serialize, parseProject, drawing } from '../src/model.js'
import { exportRig, importRig } from '../src/rig.js'
import {
  cleanStroke,
  interpolateStroke,
  suggestReverse,
  stripSpace,
  paintWeight,
  bakeStrip,
  defaultStrip,
  reviseStrip
} from '../src/finish.js'
import { particlePreset, particleSource, particleDrawing, bakeParticles } from '../src/particles.js'

const roundTrip = p => parseProject(serialize(p))
const path = (points, tool = 'brush') => ({ tool, opacity: 100, size: 12, color: '#775566', points })
const a = path([
  [0, 0, 1],
  [10, 20, 0.5],
  [100, 0, 0.2]
])
const b = path([
  [100, 100, 1],
  [90, 120, 0.25],
  [50, 100, 1],
  [0, 100, 0.2]
])

test('Petal keeps the lantern seam fixed locally and the falling pass repeatable', () => {
  const p = roundTrip(petalDemo())
  const pass = p.layers[0]
  const ribbon = p.layers.find(r => r.name === 'Ribbon')
  for (let f = 1; f <= 48; f++) {
    assert.deepEqual(drawing(pass, f).strokes, particleDrawing(pass.particles, [], f - 1).strokes)
    assert.deepEqual(drawing(ribbon, f).strokes[0].points[0], [225, 328, 1])
  }
  assert.deepEqual(drawing(ribbon, 48).strokes, ribbon.cels[1].strokes)
  assert.notDeepEqual(drawing(ribbon, 23).strokes, ribbon.cels[1].strokes)
})

test('a new ribbon take retains the hidden loop and follows the same parent', () => {
  const p = petalDemo()
  const i = p.layers.findIndex(r => r.name === 'Ribbon')
  const row = p.layers[i],
    strip = row.cels[1].strip
  const next = roundTrip(reviseStrip(p, i, 1, { ...strip, curlX: -55 }, 23, 2, true))
  assert.equal(next.layers[i + 1].visible, false)
  assert.deepEqual(next.layers[i + 1].cels, row.cels)
  assert.equal(next.layers[i].parent, row.parent)
  assert.notEqual(next.layers[i].id, row.id)
  assert.notDeepEqual(next.layers[i].cels[23].strokes, row.cels[23].strokes)
  for (const cel of Object.values(next.layers[i].cels))
    assert.deepEqual(cel.strokes[0].points[0], [225, 328, 1])
  assert.equal(row.visible, true)
})

test('a paired crease and its width meet exactly even with reverse point order and different spacing', () => {
  const before = structuredClone([a, b])
  assert.equal(suggestReverse(a, b), true)
  const stroke = interpolateStroke(a, b, 0.5, true, [[1, 1]])
  assert.deepEqual(stroke.points[0], [0, 50, 0.6])
  assert.deepEqual(stroke.points.at(-1).slice(0, 2), [100, 50])
  assert.ok(Math.abs(stroke.points.at(-1)[2] - 0.6) < 1e-9)
  assert.ok(stroke.points.some(p => p[0] === 50 && p[1] === 70 && p[2] === 0.375))
  assert.deepEqual([a, b], before)
  assert.throws(() => interpolateStroke(a, b, 0.3, true, [[0, 1]]), /endpoints/)
  assert.throws(() => interpolateStroke(a, b, 0.3, true, [[1, 4]]), /outside/)
  assert.throws(
    () =>
      interpolateStroke(b, b, 0.4, false, [
        [1, 2],
        [2, 1]
      ]),
    /order/
  )
})

test('closed contours wrap around a paired corner exactly once and reject twists', () => {
  const tri = path(
    [
      [0, 0, 1],
      [50, 50, 1],
      [100, 0, 1]
    ],
    'polygon'
  )
  const other = path(
    [
      [100, 30, 1],
      [0, 30, 1],
      [50, 80, 1]
    ],
    'polygon'
  )
  assert.deepEqual(
    interpolateStroke(tri, other, 0.5, false, [
      [0, 1],
      [2, 0],
      [1, 2]
    ]).points,
    [
      [0, 15, 1],
      [50, 65, 1],
      [100, 15, 1]
    ]
  )
  assert.deepEqual(
    interpolateStroke(tri, other, 0.5, false, [
      [2, 0],
      [0, 1],
      [1, 2]
    ]).points[0],
    [100, 15, 1]
  )
  assert.throws(
    () =>
      interpolateStroke(tri, other, 0.5, false, [
        [0, 1],
        [1, 0],
        [2, 2]
      ]),
    /order/
  )
})

test('distance falloff respects actual drawing length, inserts missing boundaries and retains original geometry', () => {
  const trace = path([
    [0, 0, 1],
    [20, 0, 1],
    [25, 0, 1],
    [40, 0, 1],
    [120, 0, 1]
  ])
  const result = cleanStroke(trace, 'width', { index: 1, radius: 10, width: 0 })
  assert.deepEqual(result.points, [
    [0, 0, 1],
    [10, 0, 1],
    [20, 0, 0],
    [25, 0, 0.5],
    [30, 0, 1],
    [40, 0, 1],
    [120, 0, 1]
  ])
  assert.equal(trace.points.length, 5)
  assert.throws(() => cleanStroke(trace, 'width', { index: 1, radius: -1 }), /distance/)
})

test('painted influence survives a template resize, pins the seam and limits an outer curl', () => {
  const p = createProject('Cloth', 200, 100)
  const cel = p.layers[0].cels[1]
  cel.strokes = [
    path([
      [0, 40, 1],
      [20, 40, 0.2],
      [60, 40, 0.45],
      [80, 40, 0.85],
      [100, 40, 1]
    ])
  ]
  const strip = { ...defaultStrip(), root: 20, middleY: 16, curlY: -30, tipY: 0, curlX: 0 }
  const space = stripSpace(cel, strip)
  assert.deepEqual(space.delta(0.75), [0, -22])
  const saved = paintWeight(space, undefined, [80, 40], 12, 0)
  strip.weights = paintWeight(space, saved, [60, 40], 10, 50)
  assert.notEqual(saved, strip.weights)
  const q = roundTrip(bakeStrip(p, 0, 1, strip, 4, 2, true))
  const points = drawing(q.layers[0], 5).strokes[0].points
  for (const target of [
    [0, 40, 1],
    [20, 40, 0.2],
    [60, 48, 0.45],
    [80, 40, 0.85],
    [100, 40, 1]
  ])
    assert.deepEqual(
      points.find(pt => pt[0] === target[0]),
      target
    )
  assert.deepEqual(drawing(q.layers[0], 9).strokes, cel.strokes)
  const r = importRig(createProject('Big', 400, 200), exportRig(q, 0)).project.layers[0].cels[1].strip
  assert.equal(r.curlY, -60)
  assert.deepEqual(r.weights, strip.weights)
  assert.equal(cel.strip, undefined)
  const bad = structuredClone(q)
  bad.layers[0].cels[1].strip.weights[0] = 120
  assert.throws(() => roundTrip(bad), /weights/)
})

test('five seeded dust drawings remain stable during reverse seeks, save and a separate rebake', () => {
  const p = createProject('Burst', 1280, 720, 48)
  const recipe = { ...particlePreset(p, 35), x: 1130, y: 469, step: 2, duration: 12, count: 5, seed: 77 }
  const q = bakeParticles(p, 0, recipe)
  const loaded = roundTrip(q),
    layer = loaded.layers[0]
  assert.equal(p.layers.length, 1)
  assert.equal(drawing(layer, 34), undefined)
  assert.deepEqual(drawing(layer, 47).strokes, [])
  for (const n of [44, 38, 46, 35, 36, 39, 40, 37]) {
    const cel = drawing(layer, n)
    assert.equal(cel.strokes.length, 5)
    assert.deepEqual(cel.strokes, particleDrawing(layer.particles, [], n - 35).strokes)
  }
  const again = bakeParticles(loaded, 0, layer.particles, [], true)
  assert.deepEqual(drawing(again.layers[0], 39).strokes, drawing(layer, 39).strokes)
  assert.equal(again.layers[1].visible, false)
  assert.equal(layer.visible, true)
  const changed = particleDrawing({ ...recipe, seed: 78 }, [], 4)
  assert.notDeepEqual(changed.strokes, drawing(layer, 39).strokes)
  assert.throws(() => bakeParticles(p, 0, { ...recipe, duration: 20 }), /after/)
  assert.throws(() => bakeParticles(p, 0, { ...recipe, seed: 1.5 }), /particle/)
})

test('a custom drawing stamp remains available in the new layer library and edits are independent', () => {
  const p = createProject('Mark', 640, 360)
  p.layers[0].cels[1].strokes = [a, b]
  const recipe = particlePreset(p, 2, 'art')
  const source = particleSource(p, 0, 2)
  const q = roundTrip(bakeParticles(p, 0, recipe, source))
  const next = particleSource(q, 0, 4)
  assert.deepEqual(next, source)
  const s = drawing(q.layers[0], 4)
  assert.equal(s.strokes.length, recipe.count * 2)
  const expected = particleDrawing(q.layers[0].particles, next, 2)
  assert.deepEqual(expected.strokes, s.strokes)
  s.strokes[0].points[0][0] = 780
  assert.notEqual(s.strokes[0].points[0][0], drawing(q.layers[0], 5).strokes[0].points[0][0])
  assert.deepEqual(p.layers[0].cels[1].strokes, [a, b])
  assert.throws(() => bakeParticles(p, 0, recipe, []), /drawing/)
  q.layers[0].particles.duration = NaN
  assert.throws(() => roundTrip(q), /particle/)
})
