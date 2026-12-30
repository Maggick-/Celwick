import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createProject,
  layer,
  blank,
  defaultPose,
  drawing,
  parseProject,
  serialize,
  resize
} from '../src/model.js'
import { markPose, retake, sheetPages } from '../src/retakes.js'
import { moveRange } from '../src/timing.js'
import { cableDemo } from '../src/cable.js'
import { onionSamples, defaultOnion } from '../src/onion.js'

function line(x = 0) {
  return {
    ...blank(),
    strokes: [
      {
        tool: 'line',
        size: 4,
        opacity: 100,
        color: '#010101',
        points: [
          [x, 20, 1],
          [x + 10, 80, 1]
        ]
      }
    ]
  }
}
const walk = () => {
  const p = createProject('Walk', 480, 360, 96)
  p.layers[0].cels = { 1: line(), 7: line(10), 13: line(20), 19: line(30), 24: line(40) }
  return p
}
test('roles travel with exposure starts and trim with the shot while onion tags remain fixed', () => {
  const p = markPose(walk(), 0, 9, 'contact', 'heel')
  const row = p.layers[0]
  assert.equal(row.marks[7].role, 'contact')
  row.onion = { mode: 'tag', tags: [7], opacity: 30, before: 1, after: 1 }
  const moved = moveRange(p, { start: 7, end: 13, layer: 0, track: 'cels' }, 2).project
  const next = parseProject(serialize(moved))
  assert.equal(next.layers[0].marks[9].note, 'heel')
  assert.equal(next.layers[0].marks[7], undefined)
  assert.deepEqual(
    onionSamples(next.layers[0], 15, 96, { ...defaultOnion, mode: 'contact' }).map(s => s.frame),
    [9]
  )
  assert.deepEqual(next.layers[0].onion.tags, [7])
  assert.deepEqual(resize(next, 8).layers[0].marks, {})
  assert.throws(() => markPose(p, 0, 1, 'other', 'foo'), /marks/)
  assert.throws(() => markPose(p, 0, 1, 'key', '.'.repeat(81)), /marks/)
})
test('a swing skips the extra turnaround, retains an intentional blank and links through a save', () => {
  const p = createProject()
  const [row] = p.layers
  row.cels = { 1: line(), 3: line(13), 4: blank() }
  const op = { action: 'cycle', start: 1, end: 4, dest: 5, repeats: 2, mode: 'swing', linked: true }
  const next = parseProject(serialize(retake(p, [0], op).project))
  const check = n => drawing(next.layers[0], n)
  assert.equal(check(5), check(1))
  assert.equal(check(8), check(4))
  assert.equal(check(9), check(3))
  assert.equal(check(11), check(1))
  const copy = retake(p, [0], { ...op, mode: 'reverse', linked: false }).project
  assert.notEqual(copy.layers[0].cels[5].id, row.cels[4].id)
  assert.equal(copy.layers[0].cels[6].strokes[0].points[0][0], 13)
  assert.equal(copy.layers[0].cels[7].strokes[0].points[0][0], 0)
  assert.throws(() => retake(p, [0], { ...op, dest: 4 }), /blocks/)
})
test('stretch a walk to 32 frames and preserve pins, optional marks, and a later key', () => {
  const p = markPose(walk(), 0, 24, 'key', 'end')
  p.layers[0].keys = { 24: { ...defaultPose }, 46: { ...defaultPose, x: 32 } }
  p.layers[0].opacityKeys = { 24: { ease: 'smooth', value: 38 } }
  const op = { action: 'stretch', start: 1, end: 24, duration: 32, keys: true, marks: true }
  const result = retake(p, [0], op).project.layers[0]
  assert.deepEqual(Object.keys(result.cels), ['1', '9', '17', '25', '32'])
  assert.deepEqual(Object.keys(result.keys), ['32', '46'])
  assert.equal(result.marks[32].note, 'end')
  assert.equal(result.opacityKeys[32].value, 38)
  const fixed = retake(p, [0], { ...op, keys: false, marks: false }).project.layers[0]
  assert.equal(fixed.marks[24].role, 'key')
  assert.ok(fixed.keys[24])
  assert.throws(() => retake(p, [0], { ...op, duration: 2 }), /merge/)
  p.layers[0].cuePins = [7]
  assert.throws(() => retake(p, [0], op), /Pinned/)
  p.layers.push(layer('Mouth'))
  p.layers[1].cels[31] = line()
  p.layers[0].cuePins = []
  assert.throws(() => retake(p, [0, 1], op), /collision/)
  assert.ok(p.layers[0].cels[24])
})
test('stretch the Cable Car contact range independently of the prop and allow a growing shot', () => {
  const p = cableDemo()
  const index = p.layers.findIndex(r => r.chain?.contacts)
  const changed = retake(p, [index], {
    action: 'stretch',
    start: 1,
    end: 48,
    duration: 60,
    keys: true,
    contacts: true
  }).project
  assert.equal(changed.length, 60)
  assert.equal(changed.layers[index].chain.contacts[0].last, 60)
  assert.equal(p.layers[index].chain.contacts[0].last, 48)
})
test('one stroke on five drawings receives a tapered correction, guarding library links and locks', () => {
  const p = walk(),
    row = p.layers[0]
  row.cels = { 1: line(), 2: line(), 3: line(), 4: line(), 5: line() }
  const op = { action: 'correct', start: 1, end: 5, focus: 3, fade: true, dx: 9, dy: 0, stroke: 0 }
  const result = retake(p, [0], op).project
  assert.deepEqual(
    Object.values(result.layers[0].cels).map(c => Math.round(c.strokes[0].points[0][0])),
    [3, 6, 9, 6, 3]
  )
  row.cels[22] = row.cels[3]
  assert.throws(() => retake(p, [0], op), /shared/)
  const copies = retake(p, [0], { ...op, detach: true })
  assert.equal(copies.shared, 1)
  assert.equal(copies.project.layers[0].cels[22].strokes[0].points[0][0], 0)
  row.locked = true
  assert.throws(() => retake(p, [0], op), /Unlock/)
})
test('exposure page boundaries, repeated mouths and markers at 24 and 30 fps', () => {
  const p = markPose(walk(), 0, 1, 'key', 'opening')
  const mouth = p.layers[0].cels[1]
  mouth.name = 'Round'
  p.layers[0].cels[25] = mouth
  p.audio = { markers: [25, 26] }
  p.camera.keys[25] = { ...defaultPose }
  const plans = sheetPages(p)
  assert.equal(plans.length, 4)
  assert.equal(plans[0].lines[0].notes[0], '1 · opening')
  assert.equal(plans[1].lines[0].cells[0].cel, '1')
  assert.equal(plans[1].lines[0].cells[0].name, 'Round')
  assert.ok(plans[1].lines[0].camera && plans[1].lines[0].marker)
  p.fps = 30
  assert.deepEqual(
    sheetPages(p).map(page => page.lines.length),
    [30, 30, 30, 6]
  )
})
