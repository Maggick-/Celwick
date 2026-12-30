import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, serialize, parseProject } from '../src/model.js'
import { newStage, newCard, identify, validateStage } from '../src/cards.js'
import {
  publishLook,
  bindLook,
  missingInputs,
  checkInputs,
  markWipe,
  deleteLook
} from '../src/templates21.js'
import { stagePackage } from '../src/blender21.js'
import { sequencePlan, missingFrames, linearDepth, archive } from '../src/exchange21.js'
import { conform, readOtio } from '../src/otio.js'
const project = () => {
  const p = createProject('Corner', 640, 360, 60, 24, null)
  p.stage = identify({
    ...newStage(),
    images: ['data:image/png;base64,AA=='],
    cards: [newCard('Lantern', 0, { emit: 0, y: 1 }), newCard('Wick', 0, { x: 0.3, y: 1 })]
  })
  return p
}

test('a named lighting input stays per-instance, flags a missing mask and detaches before republishing', () => {
  const p = project()
  let s = bindLook(publishLook(p.stage, 0, 'Porch light', 'Matte'), 1, null)
  const id = s.looks[0].id
  s = bindLook(s, 1, id)
  assert.equal(missingInputs(s).length, 1)
  assert.throws(() => checkInputs(s), /Wick.*Matte/)
  s.cards[0].shadow = 64
  s = publishLook(s, 0, 'Porch', '', id)
  assert.equal(s.cards[1].shadow, 64)
  s = bindLook(s, 1, null)
  s.cards[0].shadow = 20
  s = publishLook(s, 0, 'Porch', '', id)
  assert.equal(s.cards[1].shadow, 64)
  assert.throws(() => validateStage({ ...s, looks: [] }))
  assert.equal(deleteLook(s, id).cards[0].look, undefined)
})
test('Blender stage has separate surfaces, editable artwork and 3 camera references', () => {
  const p = project()
  p.stage.cards[0].kind = 'box'
  p.stage.cards[0].yaw = 32
  p.stage.cards[0].y = 0.2
  const data = stagePackage(p)
  assert.equal(data.camera.length, 60)
  assert.equal(data.items.length, 4)
  assert.equal(data.textures.length, 1)
  assert.deepEqual([...new Set(data.checks.map(row => row[0]))], [1, 30, 60])
  assert.ok(data.items.every(o => o.keys.length === 60))
})
test('PNG sequence with source handles conforms a returned trim and rejects gaps past available media', () => {
  const p = project()
  const { from, to, filename, timeline } = sequencePlan(p, {
    first: 11,
    last: 46,
    handles: 8,
    start: 1001,
    pad: 6
  })
  assert.deepEqual([from, to, filename(from)], [3, 54, 'frames/shot-001003.png'])
  const clip = timeline.tracks.children[0].children[0]
  clip.source_range.start_time.value += 3
  clip.source_range.duration.value -= 4
  const plan = readOtio(JSON.stringify(timeline))
  const [cut] = conform(plan, [{ id: 'ref', project: p, label: 'p' }]).cuts
  assert.deepEqual([cut.first, cut.last], [14, 45])
  clip.source_range.duration.value += 10
  assert.throws(() => readOtio(JSON.stringify(timeline)), /available range/)
  clip.media_references.DEFAULT_MEDIA.frame_step = 2
  assert.throws(() => readOtio(JSON.stringify(timeline)), /contiguous/)
})
test('frame inspection names missing and empty handles', () => {
  const files = [
    { name: 'shot-1001.png', size: 10 },
    { name: 'shot-1002.png', size: 0 }
  ]
  const result = missingFrames(project(), { first: 2, last: 2, start: 1001, handles: 1, pad: 4 }, files)
  assert.deepEqual(result, { missing: ['shot-1002.png', 'shot-1003.png'], expected: 3 })
})
test('linear camera depth retains metres, orientation and background', () => {
  const out = linearDepth([3.375, Infinity, 0, 125.25], 2, 2)
  const view = new DataView(out.buffer, out.length - 16)
  assert.deepEqual(
    [0, 4, 8, 12].map(i => view.getFloat32(i, true)),
    [0, 125.25, 3.375, 0]
  )
})
test('source review notes retain alignment after a save, re-mark and read of a v5 project', () => {
  const p = project()
  p.version = 5
  p.stage = markWipe(markWipe(p.stage, 22, 'An edge', -3), 22, 'Check edge', 5)
  const next = parseProject(serialize(p))
  assert.equal(next.version, 6)
  assert.deepEqual(next.stage.marks, [{ frame: 22, note: 'Check edge', offset: 5 }])
  assert.throws(() => validateStage({ ...next.stage, marks: [null] }))
})
test('an interrupted native ZIP aborts the open stream', async () => {
  const ended = []
  const stop = new AbortController()
  await assert.rejects(
    archive('Shot.zip', [{ name: 'image.png', data: new Uint8Array(4) }], null, stop.signal, {
      startZip: async () => 101,
      writeZip: async () => stop.abort(),
      endZip: async (...pair) => ended.push(pair)
    }),
    { name: 'AbortError' }
  )
  assert.deepEqual(ended, [[101, false]])
})
