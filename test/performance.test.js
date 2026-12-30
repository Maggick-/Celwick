import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  blank,
  createProject,
  defaultPose,
  drawing,
  frames,
  layer,
  parseProject,
  resize,
  serialize
} from '../src/model.js'
import { expressionDemo } from '../src/rig.js'
import { readCues, planCues, applyCues, pinHold } from '../src/cues.js'
import { mixWindow, mixChannels, hasSound, sampleRate, soundClock } from '../src/audio.js'
import { moveRange, selection } from '../src/timing.js'

function lane(samples, channels = 1, offset = 0) {
  return {
    name: 'Track',
    channels,
    offset,
    markers: [],
    muted: false,
    pcm: Buffer.from(Int16Array.from(samples).buffer).toString('base64')
  }
}

test('frame based cue interchange handles CSV quoting, frame rates and offset without drift', () => {
  const scene = expressionDemo(),
    index = scene.layers.findIndex(r => r.name === 'Mouth')
  const data = readCues('fps,label,start,duration,offset\r\n30,"A, ""open""",6,5,-2\r\n30,B,11,5,-2', 24)
  assert.equal(data.cues[0].label, 'A, "open"')
  assert.deepEqual(readCues(JSON.stringify(data), 60), data)
  const mapping = new Map(data.cues.map(({ label }, i) => [label, scene.layers[index].library[i].id]))
  assert.deepEqual(
    planCues(scene, index, data, mapping).map(c => [c.from, c.to, c.blocked]),
    [
      [3, 6, undefined],
      [7, 10, undefined]
    ]
  )
  for (const sample of [
    'start,label\n1,A',
    'start,label,duration\n2,,2',
    'label,duration,start\nZ,0,1',
    'start,label,duration,fps\n1,A,2,24\n3,B,2,12',
    '{"fps":0,"cues":[]}',
    '[{}]',
    '[{"label":"A","duration":1,"start":0}]'
  ])
    assert.throws(() => readCues(sample, 24))
})

test('Rhubarb JSON maps centiseconds to scene boundaries and drops recording paths', () => {
  const input = {
    metadata: { soundFile: 'ignored.wav' },
    mouthCues: [
      { start: 0, end: 0.12, value: 'X' },
      { start: 0.12, end: 0.58, value: 'B' },
      { start: 0.58, end: 0.71, value: 'C' }
    ]
  }
  const p = createProject()
  const options = readCues(JSON.stringify(input), p.fps)
  assert.equal(options.rhubarb, true)
  assert.equal(options.fps, 100)
  assert.equal(JSON.stringify(options).includes('ignored.wav'), false)
  const items = planCues(p, 0, options, new Map())
  assert.deepEqual(
    items.map(c => [c.from, c.to]),
    [
      [1, 3],
      [4, 14],
      [15, 17]
    ]
  )
  input.mouthCues[1].end = 0.03
  assert.throws(() => readCues(JSON.stringify(input), 24), /Rhubarb/)
})

test('a cue import preserves pinned holds and adjacent exposures through reopening, retakes and trim', () => {
  const p = expressionDemo(),
    index = p.layers.findIndex(r => r.name === 'Mouth')
  const pinned = pinHold(pinHold(p, index, { start: 18, end: 19 }), index, { start: 25, end: 27 })
  const before = structuredClone(pinned)
  const input = readCues('start,duration,label\n14,4,A\n18,2,B\n20,3,A\n24,3,B', 24)
  const row = pinned.layers[index]
  const mapping = new Map([
    ['A', row.library[0].id],
    ['B', row.library[1].id]
  ])
  const plan = planCues(pinned, index, input, mapping)
  assert.deepEqual(
    plan.map(c => c.changes),
    [[14], [18], [20], [25]]
  )
  assert.match(plan[1].blocked, /Pinned/)
  assert.match(plan[3].blocked, /Pinned/)
  assert.throws(() => applyCues(pinned, index, input, mapping, new Set([0, 1])), /blocked/)
  const next = applyCues(pinned, index, input, mapping, new Set([0, 2]))
  const mouth = next.layers[index]
  assert.equal(mouth.cels[14], row.library[0])
  assert.equal(mouth.cels[20], row.library[0])
  assert.equal(mouth.cels[23], row.library[1])
  assert.equal(mouth.cels[18], row.cels[18])
  assert.equal(mouth.cels[25], row.cels[25])
  assert.deepEqual(pinned, before)
  const reloaded = parseProject(serialize(next))
  const second = applyCues(reloaded, index, input, mapping, new Set([0, 2]))
  assert.deepEqual(second, reloaded)
  const short = resize(second, 18)
  assert.deepEqual(parseProject(serialize(short)).layers[index].cuePins, [18])
  assert.deepEqual(pinHold(short, index, { start: 18, end: 18 }).layers[index].cuePins, [])
})

test('overlaps, sub-frame cues, unknown labels and out-of-bounds cues cannot overwrite a drawing', () => {
  const p = createProject()
  const row = p.layers[0]
  row.library = [{ ...blank(), name: 'A' }]
  const opts = readCues('start,duration,label\n1,3,A\n2,3,A\n8,2,X\n49,2,A', 24)
  const map = new Map([['A', row.library[0].id]])
  assert.deepEqual(
    planCues(p, 0, opts, map).map(c => c.blocked),
    ['Overlapping cue', 'Overlapping cue', 'Choose drawing', 'Outside shot']
  )
  assert.match(planCues(p, 0, { ...opts, fps: 240 }, map)[0].blocked, /Under/)
  row.locked = true
  assert.throws(() => planCues(p, 0, opts, map), /Unlock/)
})

test('a partial substitution resumes an unlinked drawing and preserves intentional blanks', () => {
  const p = createProject()
  const row = p.layers[0]
  row.library = [{ ...blank(), name: 'A' }]
  row.cels[1].art = ['birds', 1]
  const opts = readCues('start,duration,label\n3,2,A\n5,4,A', 24)
  const map = new Map([['A', row.library[0].id]])
  const out = applyCues(p, 0, opts, map, new Set([0]))
  const resumed = drawing(out.layers[0], 5)
  assert.notEqual(resumed.id, row.cels[1].id)
  assert.deepEqual(resumed.art, row.cels[1].art)
  assert.equal(drawing(out.layers[0], 4), row.library[0])
})

test('a retake moves eyes and mouth six frames together and optionally includes motion', () => {
  const p = createProject('Retake', 128, 96, 102, 24)
  p.layers = ['Mouth', 'Eyes', 'Head'].map(layer)
  for (const row of p.layers) {
    row.cels[23] = blank()
    row.keys[25] = { ...defaultPose, x: 5 }
  }
  const r = { ...selection(1, 'cels', 20, 28), layers: [1, 0] }
  const a = moveRange(p, r, 6)
  assert.equal(a.project.layers[0].keys, p.layers[0].keys)
  assert.deepEqual(frames(a.project.layers[1].cels), [1, 29])
  assert.equal(a.project.layers[2], p.layers[2])
  const b = moveRange(p, { ...r, motion: true }, 6)
  for (const row of b.project.layers.slice(0, 2)) assert.deepEqual(frames(row.keys), [31])
  assert.deepEqual(moveRange(b.project, b.destination, -6).project, p)
  p.layers[0].keys[31] = { ...defaultPose }
  const before = structuredClone(p)
  assert.throws(() => moveRange(p, { ...r, motion: true }, 6), /already/)
  assert.deepEqual(p, before)
  p.layers[0].locked = true
  assert.throws(() => moveRange(p, r, 6), /Unlock/)
  assert.equal(p.layers[1].cels[29], undefined)
})

test('mix combines mono and stereo in sample time, scales gain and saturates only at output', () => {
  const p = { audio: lane([1000, 32000, -32000]), audio2: lane([32000, -31000, -30000, 30200], 2, 1) }
  p.audio.gain = 1.5
  assert.equal(mixChannels(p), 2)
  assert.deepEqual([...mixWindow(p, 0, 4)], [1500, 1500, 32767, 17000, -32768, -17800, 0, 0])
  p.audio2.muted = true
  assert.equal(mixChannels(p), 1)
  assert.deepEqual([...mixWindow(p, 0, 3)], [1500, 32767, -32768])
  p.audio.muted = true
  p.audio2.muted = false
  p.audio2.offset = -1
  assert.deepEqual([...mixWindow(p, 0, 2)], [-30000, 30200, 0, 0])
  p.audio2.muted = true
  assert.equal(hasSound(p), false)
  assert.deepEqual([...mixWindow(p, 0, 1, 2)], [0, 0])
})

test('second lane gain, markers and pins survive saving with validation on read', () => {
  const p = createProject()
  p.audio = lane([1, 2])
  p.audio2 = { ...lane([1, 2]), gain: 0.6, markers: [2, 4, 7] }
  p.layers[0].cuePins = [2, 4, 6]
  const result = parseProject(serialize(resize(p, 5)))
  assert.deepEqual(result.audio2.markers, [2, 4])
  assert.equal(result.audio2.gain, 0.6)
  assert.throws(() => parseProject(serialize({ ...p, audio: null })), /secondary/)
  for (const gain of [-1, 3, '1', null])
    assert.throws(() => parseProject(serialize({ ...p, audio2: { ...p.audio2, gain } })), /Invalid/)
  for (const pins of [[0], [1, 1], [3, 2], [120], ['3'], true]) {
    p.layers[0].cuePins = pins
    assert.throws(() => parseProject(serialize(p)), /cue pin/)
  }
})

test('both lanes scrub and loop from the same epoch with independent offsets and gain', t => {
  const starts = [],
    gains = []
  const original = globalThis.AudioContext
  globalThis.AudioContext = class {
    currentTime = 10
    createBuffer(numberOfChannels, count) {
      return {
        numberOfChannels,
        duration: count / sampleRate,
        getChannelData: () => new Float32Array(count)
      }
    }
    createBufferSource() {
      return {
        playbackRate: {},
        start(...args) {
          starts.push(args)
        },
        stop() {},
        connect() {}
      }
    }
    createGain() {
      const gain = {}
      gains.push(gain)
      return { gain, connect() {} }
    }
  }
  t.after(() => {
    if (original) globalThis.AudioContext = original
    else delete globalThis.AudioContext
  })
  const clock = soundClock(assert.fail)
  t.after(clock.stop)
  const p = {
    fps: 24,
    length: 24,
    audio: lane(new Int16Array(sampleRate)),
    audio2: { ...lane(new Int16Array(sampleRate), 1, 12000), gain: 0.25 }
  }
  clock.start(p, { origin: 1, first: 1, last: 12, loop: true })
  assert.deepEqual(starts, [
    [10, 0, 0.5],
    [10.25, 0, 0.25],
    [10.5, 0, 0.5],
    [10.75, 0, 0.25]
  ])
  assert.deepEqual(
    gains.map(g => g.value),
    [0.25, 0.25]
  )
  clock.stop()
  clock.scrub(p, 13)
  assert.deepEqual(
    starts.slice(-2).map(a => a.slice(0, 2)),
    [
      [10, 0.5],
      [10, 0.25]
    ]
  )
})
