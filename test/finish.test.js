import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createProject, drawing, parseProject, serialize, blank } from '../src/model.js'
import { exportRig, importRig, nameDrawing, expose } from '../src/rig.js'
import {
  cleanStroke,
  closeGaps,
  breakdown,
  interpolateStroke,
  resample,
  saveVariant,
  applyVariant,
  defaultStrip,
  bakeStrip,
  stripSpace
} from '../src/finish.js'

const stroke = (points, other = {}) => ({
  tool: 'brush',
  size: 12,
  opacity: 100,
  color: '#272727',
  points,
  ...other
})
const mark = () =>
  stroke(
    [
      [10, 60, 0.4],
      [20, 60, 1],
      [50, 60, 1],
      [100, 60, 0.9],
      [110, 60, 0.7]
    ],
    { swatch: 'sw4' }
  )
const roundTrip = p => parseProject(serialize(p))
test('Silk sample maps the reversed wind line, keeps the seam pinned and restores both palettes', () => {
  const p = parseProject(readFileSync(new URL('../docs/Silk.json', import.meta.url), 'utf8'))
  const q = bakeStrip(p, 0, 1, p.layers[0].cels[1].strip, 6, 2, true)
  const pair = breakdown(q, 1, 1, 0, 0, 5, 0.4, true)
  const lit = roundTrip(applyVariant(applyVariant(pair, 'Ink blue'), 'Golden hour'))
  assert.deepEqual(lit.palette, p.palette)
  assert.deepEqual(lit.layers[0].cels[13].strokes, p.layers[0].cels[1].strokes)
  for (const cel of Object.values(lit.layers[0].cels)) {
    assert.deepEqual(cel.strokes[0].points[0], [291, 267, 1])
  }
  assert.equal(lit.layers[1].cels[5].strokes[0].points[0][0], 541.6)
})
function project() {
  const p = createProject('Silk', 240, 180, 21, 24)
  p.layers[0].cels[1].strokes = [mark()]
  return p
}
test('seal only gaps within the setting and never feed bridges into the cross sweep', () => {
  const fence = ['..#..', '#...#', '.....', '.....', '..#..']
  const sealed = closeGaps(5, 5, 3, i => fence[Math.floor(i / 5)][i % 5] === '#')
  assert.deepEqual([...sealed.slice(5, 10)], [0, 1, 1, 1, 0])
  assert.deepEqual([...sealed.slice(10, 15)], [0, 0, 1, 0, 0])
  assert.equal(closeGaps(5, 5, 2, i => fence[Math.floor(i / 5)][i % 5] === '#').some(Boolean), false)
  const cross = closeGaps(5, 5, 3, i => [5, 9, 22].includes(i))
  assert.equal(cross[12], 0)
})
test('variable width edits feather across samples and keep reference art intact during cleanup', () => {
  const trace = mark(),
    initial = structuredClone(trace)
  const thinned = cleanStroke(trace, 'width', { index: 2, width: 0.2, spread: 1 })
  const pressure = thinned.points.map(p => Math.round(p[2] * 100))
  assert.deepEqual(pressure, [40, 60, 20, 55, 70])
  const simple = cleanStroke(cleanStroke(trace, 'even'), 'simplify', { tolerance: 1 })
  assert.equal(simple.points.length, 2)
  assert.equal(simple.points[0][0], 10)
  assert.equal(simple.points[1][0], 110)
  const tapered = cleanStroke({ ...simple, tool: 'line' }, 'taper')
  assert.equal(tapered.tool, 'brush')
  assert.equal(tapered.points.length, 12)
  assert.equal(tapered.points.at(-1)[2], 0.1)
  assert.deepEqual(trace, initial)
})
test('resampling preserves duplicate endpoints, pressure, corners of matching paths and reverse direction', () => {
  const a = [
    [0, 0, 0],
    [0, 0, 0],
    [10, 0, 1],
    [100, 0, 1]
  ]
  assert.deepEqual(resample(a, 3), [
    [0, 0, 0],
    [50, 0, 1],
    [100, 0, 1]
  ])
  assert.deepEqual(resample([[3, 4, 1]], 2), [
    [3, 4, 1],
    [3, 4, 1]
  ])
  const b = [
    [100, 150, 1],
    [60, 150, 0.8],
    [0, 150, 1]
  ]
  const pair = interpolateStroke(stroke(a), stroke(b), 0.4, true)
  assert.deepEqual(pair.points[0], [0, 60, 0.4])
  assert.deepEqual(pair.points.at(-1), [100, 60, 1])
  assert.deepEqual(b[0], [100, 150, 1])
  assert.throws(() => interpolateStroke(stroke(a), stroke(b, { tool: 'eraser' }), 0.4))
})
test('40 percent breakdown is an independent exposure and rejects occupied frames or locked layers', () => {
  const p = project(),
    row = p.layers[0]
  row.cels[11] = {
    ...blank(),
    strokes: [
      stroke([
        [110, 160, 1],
        [10, 160, 1]
      ])
    ]
  }
  const initial = serialize(p)
  const next = roundTrip(breakdown(p, 0, 5, 0, 0, 5, 0.4, true))
  assert.deepEqual(Object.keys(next.layers[0].cels), ['1', '5', '11'])
  assert.equal(drawing(next.layers[0], 5).strokes[0].points[0][1], 100)
  assert.notEqual(next.layers[0].cels[5].id, row.cels[1].id)
  assert.deepEqual(next.layers[0].cels[11], row.cels[11])
  assert.equal(serialize(p), initial)
  assert.throws(() => breakdown(p, 0, 1, 0, 0, 11, 0.5))
  assert.throws(() => breakdown(p, 0, 1, 0, 0, 1, 0.5))
  row.locked = true
  assert.throws(() => breakdown(p, 0, 1, 0, 0, 3, 0.5), /Unlock/)
})
test('lighting variants preserve custom inks, isolate target swatches and survive rig export/import', () => {
  let p = project()
  p.layers[0].cels[1].strokes.push(stroke([[120, 110, 1]]))
  p = saveVariant(p, 'Dawn')
  const original = p.palette[4].color
  p.palette = p.palette.map(s => (s.id !== 'sw4' ? s : { ...s, color: '#124476' }))
  p = saveVariant(p, 'Night')
  assert.throws(() => saveVariant(p, 'Night'))
  const day = applyVariant(p, 'Dawn')
  assert.equal(day.palette[4].color, original)
  assert.equal(p.palette[4].color, '#124476')
  const target = saveVariant(project(), 'Dawn')
  const placed = roundTrip(importRig(target, exportRig(p, 0)).project)
  const [linked, custom] = placed.layers[0].cels[1].strokes
  assert.notEqual(linked.swatch, 'sw4')
  assert.equal(custom.swatch, undefined)
  assert.equal(custom.color, '#272727')
  const lit = applyVariant(placed, 'Dawn')
  assert.equal(lit.palette.find(s => s.id === linked.swatch).color, original)
  const dark = applyVariant(lit, 'Night')
  assert.equal(dark.palette.find(s => s.id === linked.swatch).color, '#124476')
  assert.equal(dark.palette.find(s => s.id === 'sw4').color, original)
})
test('a strip pins the whole seam, saves a rest map and bakes an independent loop without collisions', () => {
  const p = project(),
    row = p.layers[0]
  nameDrawing(row, 1, 'Rest')
  expose(row, 21, row.library[0].id)
  const source = serialize(p)
  const strip = { ...defaultStrip(), root: 10, middleY: -25, tipY: 40 }
  const { parameter } = stripSpace(row.cels[1], strip)
  assert.equal(parameter([20, 55]), 0)
  assert.equal(parameter([110, 55]), 1)
  const q = roundTrip(bakeStrip(p, 0, 1, strip, 8, 2, true))
  const cels = q.layers[0].cels
  assert.deepEqual(Object.keys(cels), ['1', '3', '5', '7', '9', '11', '13', '15', '17', '21'])
  assert.equal(cels[1], cels[21])
  assert.deepEqual(cels[1].strip, strip)
  for (const cel of Object.values(cels)) {
    const points = cel.strokes[0].points
    assert.deepEqual(points[0], [10, 60, 0.4])
    assert.deepEqual(
      points.find(pt => pt[0] === 20),
      [20, 60, 1]
    )
  }
  assert.equal(cels[9].strokes[0].points.at(-1)[1], 100)
  assert.equal(cels[9].strip, undefined)
  assert.deepEqual(cels[17].strokes, cels[1].strokes)
  assert.notEqual(cels[17].id, cels[1].id)
  assert.equal(serialize(p), source)
  assert.throws(() => bakeStrip(p, 0, 1, strip, 10, 2), /overwrite/)
  assert.throws(() => bakeStrip(p, 0, 1, strip, 11, 2), /past/)
  assert.equal(
    importRig(createProject('Large', 480, 360), exportRig(q, 0)).project.layers[0].cels[1].strip.tipY,
    80
  )
})
test('file parser rejects unsafe variant, gap or strip data before drawing', () => {
  const p = project()
  assert.throws(() =>
    roundTrip({ ...p, variants: [{ name: 'Missing', colors: [{ id: 'ghost', color: '#333333' }] }] })
  )
  const cel = p.layers[0].cels[1]
  cel.strip = { ...defaultStrip(), axis: 'diagonal' }
  assert.throws(() => roundTrip(p), /strip/)
  delete cel.strip
  cel.strokes.push(stroke([[100, 50, 1]], { tool: 'fill', gap: 21 }))
  assert.throws(() => roundTrip(p))
})
