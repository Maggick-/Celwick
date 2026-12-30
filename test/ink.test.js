import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, layer, parseProject, serialize } from '../src/model.js'
import { override, localPalette, boundaries, registration, cleanPaper, grainTile } from '../src/ink.js'
import { transformPoint, exportRig, importRig } from '../src/rig.js'
function sample() {
  const p = createProject()
  p.layers[0].cels[1].strokes = [
    {
      tool: 'line',
      plane: 'ink',
      color: '#112233',
      swatch: 'sw7',
      opacity: 100,
      size: 12,
      points: [
        [14, 45, 1],
        [150, 56, 0.4]
      ]
    }
  ]
  return p
}
test('local color overrides respect a rig subtree and survive template import with new swatch IDs', () => {
  const p = sample()
  const parent = layer('Master')
  p.layers[0].parent = parent.id
  p.layers.push(parent, layer('Other'))
  const result = override(p, 1, 'sw7', '#7700ff', true)
  assert.equal(localPalette(result, result.layers[0])[7].color, '#7700ff')
  assert.equal(localPalette(result, result.layers[2]), p.palette)
  const added = importRig(p, exportRig(result, 1))
  const imported = added.project.layers.find(r => r.cels[1]?.strokes.length && r.overrides)
  const id = imported.cels[1].strokes[0].swatch
  assert.notEqual(id, 'sw7')
  assert.equal(localPalette(added.project, imported).find(c => c.id === id).color, '#7700ff')
  assert.equal(override(result, 1, 'sw7', null, true).layers[0].overrides.length, 0)
  assert.throws(() => override(p, 1, 'sw7', 'bad', false), /swatch/)
})
test('optional palette transfer keeps two instances of one template independently editable', () => {
  const p = sample(),
    tpl = exportRig(p, 0, 1, true)
  const first = importRig(p, tpl).project
  const second = importRig(first, tpl).project
  const id = second.layers[0].cels[1].strokes[0].swatch
  assert.ok(id)
  assert.notEqual(id, second.layers[1].cels[1].strokes[0].swatch)
  const lit = override(second, 0, id, '#999999', false)
  assert.equal(lit.layers[0].cels, second.layers[0].cels)
  assert.equal(lit.layers[1], second.layers[1])
})
test('a boundary is an independent contour and derivation works on a hold', () => {
  const p = sample()
  const updated = boundaries(p, 0, 4, 'derive')
  const [original, guide] = updated.layers[0].cels[4].strokes
  assert.equal(guide.plane, 'boundary')
  assert.equal(guide.points[1][2], 1)
  assert.equal(original.points[1][2], 0.4)
  assert.equal(p.layers[0].cels[1].strokes.length, 1)
  assert.equal(boundaries(updated, 0, 4, 'clear').layers[0].cels[4].strokes.length, 1)
})
test('saved tiles and planes validate, unknown texture payloads are rejected', () => {
  const p = sample(),
    s = p.layers[0].cels[1].strokes[0]
  const bytes = new Uint8ClampedArray(2048).fill(255)
  bytes[0] = bytes[1] = bytes[2] = 0
  s.grain = { tile: grainTile(bytes), mix: 100, scale: 80 }
  assert.equal(s.grain.tile[0], 'f')
  assert.equal(s.grain.tile[1], '0')
  for (const plane of ['ink', 'overlay', 'underlay', 'paint', 'boundary']) {
    s.plane = plane
    assert.equal(parseProject(serialize(p)).layers[0].cels[1].strokes[0].plane, plane)
  }
  s.grain.tile = 'http://invalid'
  assert.throws(() => parseProject(serialize(p)), /texture/)
})
test('two-point registration removes rotation, translation and scale', () => {
  const from = [
      [30, 40],
      [30, 240]
    ],
    to = [
      [10, 10],
      [110, 10]
    ]
  const m = registration(from, to)
  assert.deepEqual(transformPoint(m, from[0]), to[0])
  assert.deepEqual(transformPoint(m, from[1]), to[1])
  assert.throws(
    () =>
      registration(
        [
          [4, 4],
          [4, 4]
        ],
        to
      ),
    /points|marks/
  )
})
test('paper cleanup produces transparent white, opaque black and a soft pale line', () => {
  const data = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 210, 210, 210, 255])
  cleanPaper(data, 240, 120)
  assert.deepEqual([...data], [0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 64])
})
