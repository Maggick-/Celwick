import test from 'node:test'
import assert from 'node:assert/strict'
import { audioWindow, frameSample, importWav, sampleRate, soundClock, validateAudio } from '../src/audio.js'

function wav(samples, channels = 1) {
  const pcm = Int16Array.from(samples)
  const bytes = Buffer.alloc(44 + pcm.byteLength)
  bytes.write('RIFF')
  bytes.writeUInt32LE(bytes.length - 8, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(channels, 22)
  bytes.writeUInt32LE(sampleRate, 24)
  bytes.writeUInt32LE(sampleRate * channels * 2, 28)
  bytes.writeUInt16LE(channels * 2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(pcm.byteLength, 40)
  bytes.set(new Uint8Array(pcm.buffer), 44)
  return new File([bytes], 'clicks.wav')
}

test('WAV import keeps stereo pairs together at positive and negative sample offsets', async () => {
  const audio = await importWav(wav([10, -10, 20, -20, 30, -30], 2))
  validateAudio({ audio, length: 1 })
  assert.equal(audio.name, 'clicks.wav')
  assert.equal(audio.channels, 2)
  assert.deepEqual([...audioWindow({ ...audio, offset: 1 }, 0, 5)], [0, 0, 10, -10, 20, -20, 30, -30, 0, 0])
  assert.deepEqual([...audioWindow({ ...audio, offset: -2 }, 0, 2)], [30, -30, 0, 0])
  assert.deepEqual([...audioWindow(audio, 999, 1)], [0, 0])
})

test('reject invalid media, partial samples, unordered markers and invalid offsets', async () => {
  await assert.rejects(importWav(new File(['not a WAV'], 'clip.wav')), /valid/)
  await assert.rejects(importWav(wav([1, 2, 3], 3)), /valid/)
  const audio = await importWav(wav([20, 22, 30]))
  for (const patch of [
    { markers: [2, 1] },
    { markers: [2, 2] },
    { markers: [4] },
    { offset: 0.5 },
    { pcm: 'AA==' },
    { pcm: 'file://external' },
    { channels: 2 },
    { muted: 1 }
  ])
    assert.throws(() => validateAudio({ length: 3, audio: { ...audio, ...patch } }), /Invalid/)
  validateAudio({ length: 1 })
  validateAudio({ length: 1, audio: null })
})

test('48 kHz timeline aligns two clicks to frames 13 and 85 without cumulative rounding', async () => {
  const data = new Int16Array(sampleRate * 4)
  data[24000] = data[168000] = 30000
  const audio = await importWav(wav(data))
  const hits = []
  for (let frame = 1; frame <= 96; frame++) {
    const start = frameSample(frame, 24)
    const block = audioWindow(audio, start, frameSample(frame + 1, 24) - start)
    if (block[0]) hits.push(frame)
  }
  assert.deepEqual(hits, [13, 85])
  assert.equal(frameSample(481, 23), Math.round((480 * sampleRate) / 23))
})

test('audio clock loops a selected range at half speed, scrubs, stops and respects mute', async t => {
  const sources = []
  const context = {
    currentTime: 40,
    state: 'running',
    createBuffer(channels, count) {
      return {
        numberOfChannels: channels,
        duration: count / sampleRate,
        getChannelData: () => new Float32Array(count)
      }
    },
    createBufferSource() {
      const source = {
        playbackRate: {},
        connect() {},
        start(...args) {
          this.args = args
          sources.push(this)
        },
        stop() {
          this.stopped = true
        }
      }
      return source
    }
  }
  const prev = globalThis.AudioContext
  globalThis.AudioContext = class {
    constructor() {
      return context
    }
  }
  t.after(() => {
    if (prev) globalThis.AudioContext = prev
    else delete globalThis.AudioContext
  })
  const clock = soundClock(assert.fail)
  t.after(clock.stop)
  const audio = await importWav(wav(new Int16Array(sampleRate * 2)))
  const p = { audio, fps: 24, length: 48 }
  clock.start(p, { first: 13, last: 24, origin: 19, speed: 0.5, loop: true })
  assert.deepEqual(sources[0].args, [40, 0.75, 0.25])
  assert.equal(sources[0].playbackRate.value, 0.5)
  assert.deepEqual(sources[1].args, [40.5, 0.5, 0.5])
  context.currentTime += 1.25
  assert.equal(clock.elapsed(), 0.625)
  clock.stop()
  assert.ok(sources.every(s => s.stopped))
  assert.equal(clock.elapsed(), null)
  clock.scrub(p, 13)
  assert.equal(sources.at(-1).args[1], 0.5)
  const seen = sources.length
  clock.start({ ...p, audio: { ...audio, muted: true } }, { origin: 1 })
  assert.equal(sources.length, seen)
  assert.equal(clock.elapsed(), null)
})
