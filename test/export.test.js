import test from 'node:test'
import assert from 'node:assert/strict'
import { crc32 } from 'node:zlib'
import { exportScene } from '../src/export.js'

const project = { name: 'Test shot', width: 640, height: 360, fps: 24, length: 3 }

function stub(t, key, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, key)
  Object.defineProperty(globalThis, key, { value, configurable: true })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, key, original)
    else delete globalThis[key]
  })
}

// Keep the unit tests independent of a browser. Each mock PNG contains its
// frame number, so the archive order and checksums can be checked separately.
function harness(t) {
  const frames = [],
    reports = []
  const ctx = { reset() {}, save() {}, restore() {}, fillRect() {} }
  const canvas = {
    getContext() {
      return ctx
    },
    toBlob(done) {
      done(new Blob([Uint8Array.of(frames.at(-1))]))
    }
  }
  ctx.canvas = canvas
  stub(t, 'document', {
    createElement() {
      return canvas
    }
  })
  const run = (format, overrides = {}) =>
    exportScene({
      format,
      project,
      frame: 2,
      progress: n => reports.push(n),
      render(context, n) {
        assert.equal(context.canvas.width, project.width)
        assert.equal(context.canvas.height, project.height)
        frames.push(n)
      },
      ...overrides
    })
  return { run, frames, reports, canvas }
}

test('PNG renders just the current frame at project size and releases its surface', async t => {
  const { run, frames, reports, canvas } = harness(t)
  const { name, data } = await run('png')
  assert.equal(name, 'Test shot-0002.png')
  assert.deepEqual(data, Uint8Array.of(2))
  assert.deepEqual(frames, [2])
  assert.deepEqual(reports, [0, 1])
  assert.equal(canvas.width, 0)
  const safe = await run('png', { project: { ...project, name: '../A:B' } })
  assert.doesNotMatch(safe.name, /[/:\\]|^\./)
})

test('ZIP directory points to sequential stored entries with correct CRCs', async t => {
  const { run, frames, reports } = harness(t)
  const { name, data } = await run('zip')
  assert.equal(name, 'Test shot.zip')
  assert.deepEqual(frames, [1, 2, 3])
  assert.deepEqual(reports, [0, 1 / 3, 2 / 3, 1])
  const bytes = Buffer.from(data)
  const end = bytes.length - 22
  assert.equal(bytes.readUInt32LE(end), 0x06054b50)
  assert.equal(bytes.readUInt16LE(end + 10), 3)
  let record = bytes.readUInt32LE(end + 16)
  assert.equal(record + bytes.readUInt32LE(end + 12), end)
  for (const n of frames) {
    assert.equal(bytes.readUInt32LE(record), 0x02014b50)
    const start = bytes.readUInt32LE(record + 42)
    assert.equal(bytes.readUInt32LE(start), 0x04034b50)
    assert.equal(bytes.readUInt16LE(start + 8), 0)
    const length = bytes.readUInt16LE(record + 28)
    const label = 'frame-000' + n + '.png'
    assert.equal(bytes.toString('ascii', record + 46, record + 46 + length), label)
    assert.equal(bytes.toString('ascii', start + 30, start + 30 + length), label)
    assert.equal(bytes.readUInt32LE(start + 18), 1)
    assert.equal(bytes[start + 30 + length], n)
    const expected = crc32(Uint8Array.of(n))
    assert.equal(bytes.readUInt32LE(record + 16), expected)
    assert.equal(bytes.readUInt32LE(start + 14), expected)
    record += 46 + length
  }
  assert.equal(record, end)
})

test('abort and PNG failures stop work and release the canvas', async t => {
  const { run, frames, canvas } = harness(t)
  const controller = new AbortController()
  await assert.rejects(
    run('zip', {
      signal: controller.signal,
      progress: n => {
        if (n > 0) controller.abort()
      }
    }),
    { name: 'AbortError' }
  )
  assert.deepEqual(frames, [1])
  assert.equal(canvas.height, 0)
  canvas.toBlob = done => done(null)
  await assert.rejects(run('png'), /frame 2/)
  canvas.toBlob = done => done({ size: 128 * 1024 * 1024 + 1 })
  await assert.rejects(run('zip'), /128 MiB/)
  assert.equal(canvas.height, 0)
})

test('WebM explains missing codec support before rendering', async t => {
  const { run, frames } = harness(t)
  stub(t, 'VideoEncoder', undefined)
  await assert.rejects(run('webm'), /PNG sequence/)
  assert.deepEqual(frames, [])
})

test('silent export bypasses audio encoding even with an attached recording', async t => {
  const { run } = harness(t)
  stub(t, 'AudioEncoder', undefined)
  stub(
    t,
    'VideoFrame',
    class {
      constructor(_, timing) {
        Object.assign(this, timing)
      }
      close() {}
    }
  )
  stub(
    t,
    'VideoEncoder',
    class {
      static async isConfigSupported() {
        return { supported: true }
      }
      constructor({ output }) {
        this.output = output
      }
      configure() {}
      encode({ timestamp }) {
        this.output({ timestamp, type: 'key', byteLength: 1, copyTo() {} })
      }
      async flush() {}
      close() {}
    }
  )
  const scene = { ...project, audio: { channels: 1, pcm: 'AAA=', offset: 0, muted: false } }
  await assert.rejects(run('webm', { project: scene }), /Opus/)
  const quiet = await run('webm', { project: scene, includeAudio: false })
  assert.equal(Buffer.from(quiet.data).includes('A_OPUS'), false)
  scene.audio.muted = true
  const muted = await run('webm', { project: scene })
  assert.deepEqual(muted.data, quiet.data)
})

test('WebM falls back to VP8, timestamps without cumulative drift, and indexes keyframes', async t => {
  const { run, frames } = harness(t)
  const timestamps = [],
    keys = []
  let released = 0,
    closed = false
  stub(
    t,
    'VideoFrame',
    class {
      constructor(_, timing) {
        Object.assign(this, timing)
      }
      close() {
        released++
      }
    }
  )
  stub(
    t,
    'VideoEncoder',
    class {
      static async isConfigSupported({ codec }) {
        return { supported: codec === 'vp8' }
      }
      constructor({ output }) {
        this.output = output
      }
      configure(config) {
        assert.equal(config.codec, 'vp8')
      }
      encode({ timestamp }, { keyFrame }) {
        timestamps.push(timestamp)
        if (keyFrame) keys.push(timestamp)
        this.output({ timestamp, type: keyFrame ? 'key' : 'delta', byteLength: 1, copyTo() {} })
      }
      async flush() {}
      close() {
        closed = true
      }
    }
  )
  const { data } = await run('webm', { project: { ...project, length: 49 } })
  assert.deepEqual(
    timestamps,
    frames.map(n => Math.round(((n - 1) * 1e6) / 24))
  )
  assert.deepEqual(keys, [0, 2_000_000])
  assert.equal(released, 49)
  assert.ok(closed)
  const bytes = Buffer.from(data)
  assert.equal(bytes.readUInt32BE(0), 0x1a45dfa3)
  assert.ok(bytes.includes('V_VP8'))
  const segment = bytes.indexOf(Buffer.from('114d9b74', 'hex')) // first child, SeekHead
  let cue = bytes.indexOf(Buffer.from('1c53bb6b', 'hex'), bytes.indexOf('V_VP8'))
  assert.ok(cue > segment)
  for (let i = 0; i < keys.length; i++) {
    cue = bytes.indexOf(Buffer.from('f184', 'hex'), cue + 1)
    assert.ok(cue > 0)
    const cluster = segment + bytes.readUInt32BE(cue + 2)
    assert.equal(bytes.readUInt32BE(cluster), 0x1f43b675)
  }
})
