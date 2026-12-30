import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  addSource,
  newBoard,
  position,
  compile,
  relink,
  boardText,
  parseBoard,
  soundtrack,
  reviewAudio
} from '../src/sequence.js'
import { createProject, parseProject, serialize } from '../src/model.js'
import { exportRig, importRig } from '../src/rig.js'
import { syncDemo } from '../src/calibration.js'
import { audioWindow } from '../src/audio.js'

for (const [version, name] of [
  [1, 'windward-v1'],
  [2, 'glance-v2']
]) {
  test('migrate ' + name + ' from the published editor and round-trip', async () => {
    const text = await readFile(new URL('./fixtures/' + name + '.json', import.meta.url), 'utf8')
    const original = JSON.parse(text)
    assert.equal(original.version, version)
    const p = parseProject(text)
    assert.equal(p.version, 5)
    assert.deepEqual(parseProject(serialize(p)), p)
    assert.deepEqual(
      p.layers.map(r => Object.keys(r.cels)),
      original.layers.map(r => Object.keys(r.cels))
    )
    assert.deepEqual(
      p.layers.map(r => r.keys),
      original.layers.map(r => r.keys)
    )
  })
}
test('sequence conforms rates, resolves inclusive edits and protects linked cuts', () => {
  const p = createProject('One', 640, 360, 24, 24)
  const q = createProject('Two', 1280, 720, 15, 30)
  const b = addSource(addSource(newBoard(), p), q)
  b.cuts.push({ ...b.cuts[0], first: 13, note: 'A different range' })
  const loaded = parseBoard(boardText(b))
  const seq = compile(loaded)
  assert.equal(seq.length, 48)
  assert.equal(position(seq, 25).span.project.name, 'Two')
  assert.equal(position(seq, 36).frame, 14)
  assert.equal(position(seq, 37).frame, 13)
  assert.equal(position(seq, 48).frame, 24)
  assert.throws(() => relink(b, b.sources[0].id, q), /too short/)
  const changed = compile(relink(b, b.sources[0].id, { ...p, name: 'Updated' }))
  assert.equal(changed.spans[2].project.name, 'Updated')
  assert.equal(changed.spans[0].project, changed.spans[2].project)
  assert.equal(loaded.sources.length, 2)
  b.cuts[2].id = 'missing'
  assert.throws(() => compile(b), /Missing shot/)
})
test('audio silence, source in points and trimmed samples follow the cut', () => {
  const b = addSource(addSource(newBoard(), createProject('Lead', 640, 360, 6)), syncDemo())
  b.cuts[1].first = 13
  b.cuts[1].last = 20
  const seq = compile(b),
    pcm = soundtrack(seq)
  assert.equal(seq.length, 14)
  assert.equal(pcm.length, 14 * 2000 * 2)
  assert.equal(pcm.subarray(0, 24000).some(Boolean), false)
  assert.ok(pcm.subarray(24000, 24100).some(Boolean))
  assert.deepEqual(audioWindow(reviewAudio(pcm), 0, 28000), pcm)
})
test('shared filters survive rig transfer and reject undefined filters and dangling references', () => {
  const p = createProject()
  p.fxStacks = [{ name: 'Late light', id: 'fx', filters: [{ type: 'shadow', value: 22 }] }]
  p.layers[0].fxStack = 'fx'
  const next = importRig(p, exportRig(p, 0)).project
  assert.equal(next.fxStacks.length, 2)
  assert.notEqual(next.layers[0].fxStack, next.layers[1].fxStack)
  p.fxStacks[0].filters[0].type = 'invalid'
  assert.throws(() => parseProject(serialize(p)), /effect/)
  p.fxStacks = []
  assert.throws(() => parseProject(serialize(p)), /effect/)
})
