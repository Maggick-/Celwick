import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createProject,
  curveValue,
  keyPose,
  layer,
  parseProject,
  poseAt,
  resize,
  serialize
} from '../src/model.js'
import {
  pressure,
  stabilize,
  hitTest,
  moveStroke,
  displayMatrix,
  dragDelta,
  celBounds
} from '../src/drawing.js'
import { inverse, transformPoint } from '../src/rig.js'
import { windowDemo } from '../src/window.js'
import { syncDemo } from '../src/calibration.js'
import { moveRange, selection } from '../src/timing.js'

test('window exercise moves only curtain starts 5, 7, 9 by one frame', () => {
  const p = parseProject(serialize(windowDemo()))
  const { project: q } = moveRange(p, selection(1, 'cels', 5, 9), 1)
  assert.deepEqual(Object.keys(q.layers[1].cels).map(Number), [1, 3, 6, 8, 10, 11, 13, 15, 17, 19, 21, 23])
  assert.equal(q.layers[0], p.layers[0])
  assert.equal(q.layers[3], p.layers[3])
  assert.equal(q.layers[1].keys, p.layers[1].keys)
})
test('the sync slate exposes a flash and a click at each marker', () => {
  const p = parseProject(serialize(syncDemo()))
  const pcm = Buffer.from(p.audio.pcm, 'base64')
  for (const n of [13, 85]) {
    assert.ok(p.layers[0].cels[n].strokes.length)
    assert.equal(p.layers[0].cels[n + 1].strokes.length, 0)
    assert.equal(pcm.readInt16LE((n - 1) * 4000), 12000)
  }
})

test('camera and nested layer motion use the same inverse for dragging and drawing', () => {
  const p = createProject()
  p.layers.push(layer('Arm', 1))
  p.layers[1].parent = p.layers[0].id
  p.layers[1].pivot = { x: 201, y: 98 }
  p.layers[1].depth = 80
  keyPose(p.camera, 1, { x: 120, y: -17, angle: -20, scale: 190 })
  keyPose(p.layers[0], 1, { x: 34, y: 104, angle: 60, scale: 80 })
  keyPose(p.layers[1], 1, { angle: -40, scale: 210 })
  const m = displayMatrix(p, 1, 1)
  const loc = [211, 101],
    start = transformPoint(m, loc)
  assert.ok(transformPoint(inverse(m), start).every((x, i) => Math.abs(x - loc[i]) < 1e-6))
  const [x, y] = dragDelta(p, 1, 1, [18, -5], false)
  keyPose(p.layers[1], 1, { x, y })
  const end = transformPoint(displayMatrix(p, 1, 1), loc)
  assert.ok(Math.abs(end[0] - start[0] - 18) < 1e-6)
  assert.ok(Math.abs(end[1] - start[1] + 5) < 1e-6)
})

test('cubic timing and motion arcs preserve their endpoints and trim with the shot', () => {
  const p = createProject()
  assert.ok(Math.abs(curveValue([0.2, 0.2, 0.8, 0.8], 0.27) - 0.27) < 0.00001)
  keyPose(p.camera, 1, { ease: 'curve', curve: [0.4, 0, 0.6, 1], bend: -30 })
  keyPose(p.camera, 11, { x: 200, bend: 0 })
  assert.equal(poseAt(p.camera, 1).y, 0)
  assert.ok(Math.abs(poseAt(p.camera, 6).y + 30) < 0.001)
  assert.equal(poseAt(p.camera, 11).x, 200)
  assert.deepEqual(parseProject(serialize(p)), p)
  assert.deepEqual(Object.keys(resize(p, 8).camera.keys), ['1'])
})
test('pressure and stabilization preserve intentional pressure and end points', () => {
  const line = [
    [0, 0, 0.5],
    [10, 10, 0.8],
    [20, 0, 0.7]
  ]
  const smoothed = stabilize(line, 70)
  assert.deepEqual(smoothed[0], line[0])
  assert.deepEqual(smoothed.at(-1), line.at(-1))
  assert.equal(smoothed[1][1], 5)
  assert.equal(smoothed[1][2], 0.8)
  assert.ok(pressure(0.35, 0.55) > pressure(0.35, 1.8))
})
test('point and stroke selection distinguish a polygon interior and an endpoint', () => {
  const s = {
    tool: 'polygon',
    size: 1,
    points: [
      [10, 10, 0.5],
      [70, 10, 0.5],
      [10, 70, 1]
    ]
  }
  assert.deepEqual(hitTest([s], [24, 23], 2), { stroke: 0, point: -1 })
  assert.deepEqual(hitTest([s], [69, 10], 3, 0), { stroke: 0, point: 1 })
  assert.equal(hitTest([s], [70, 70], 3), null)
  assert.deepEqual(moveStroke(s, 1, -5, 3).points, [
    [10, 10, 0.5],
    [65, 13, 0.5],
    [10, 70, 1]
  ])
  assert.equal(s.points[1][0], 70)
})
test('one PNG is stored once and a wide image remains centered across reload', () => {
  const p = createProject()
  const image = 'data:image/png;base64,QUJDRA=='
  p.layers[0].cels[1] = { ...p.layers[0].cels[1], width: 2400, height: 720, image }
  p.layers.push(layer('Tile', 1))
  p.layers[1].cels[1].image = image
  const encoded = serialize(p)
  assert.equal(JSON.parse(encoded).media.length, 1)
  assert.deepEqual(parseProject(encoded), p)
  assert.equal(celBounds(p.layers[0].cels[1], p).left, -560)
})
test('reject unknown swatches, invalid masks, unsafe bounds and invalid easing', () => {
  for (const patch of [
    { blend: 'not-a-mode' },
    { mask: 'bad' },
    { depth: -1 },
    { keys: { 1: { x: 0, y: 0, scale: 100, angle: 0, ease: 'curve', curve: [0, 1, 4, 5] } } }
  ]) {
    const p = createProject()
    Object.assign(p.layers[0], patch)
    assert.throws(() => parseProject(serialize(p)))
  }
  const p = createProject(),
    cel = p.layers[0].cels[1]
  cel.strokes = [
    { tool: 'brush', size: 5, color: '#123456', swatch: 'gone', opacity: 100, points: [[10, 10, 1]] }
  ]
  assert.throws(() => parseProject(serialize(p)))
  cel.strokes = []
  cel.width = 99999
  cel.height = 999
  assert.throws(() => parseProject(serialize(p)))
})
