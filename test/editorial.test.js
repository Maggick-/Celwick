import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, parseProject, serialize, resize } from '../src/model.js'
import {
  addSource,
  compile,
  newBoard,
  boardText,
  parseBoard,
  relink,
  position,
  soundtrack
} from '../src/sequence.js'
import { fadeAt, makePreviewCache, waveBytes } from '../src/cuts.js'
import { groupOpacity } from '../src/rig.js'
import { opacityAt, setOpacity } from '../src/opacity.js'
import { planSequence, digest } from '../src/jobs.js'
import { readOtio, writeOtio, conform, suggestions } from '../src/otio.js'
import { updateProxies } from '../src/proxy-folder.js'
import { importWav } from '../src/audio.js'
import { begin, deliver } from '../desktop/delivery.cjs'
import { mkdtemp, writeFile, rm, readFile, stat, rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const project = (name, fps = 24) => createProject(name, 320, 180, 48, fps)
const signal = new AbortController().signal
const edit = () => {
  const b = addSource(addSource(newBoard(), project('Ridge')), project('Forest', 30))
  Object.assign(b.cuts[0], { last: 24, dissolve: { before: 6, after: 6 } })
  Object.assign(b.cuts[1], { first: 9, last: 38 })
  return b
}
const dot = () => {
  const raw = new Int16Array(24000)
  raw[100] = 15000
  return {
    name: 'Dot.wav',
    pcm: Buffer.from(raw.buffer).toString('base64'),
    channels: 1,
    offset: 0,
    markers: [],
    muted: false
  }
}

test('opacity animation keeps a static layer until keyed and interpolates through holds and groups', () => {
  const p = project('Mist'),
    l = p.layers[0]
  setOpacity(l, 8, 75)
  assert.equal(opacityAt(l, 1), 75)
  setOpacity(l, 17, 100, 'hold')
  setOpacity(l, 1, 0, 'linear')
  assert.deepEqual(
    [1, 9, 17].map(n => opacityAt(l, n)),
    [0, 50, 100]
  )
  setOpacity(l, 33, 0)
  assert.equal(opacityAt(l, 32), 100)
  assert.deepEqual(Object.keys(resize(p, 20).layers[0].opacityKeys), ['1', '17'])
  setOpacity(l, 1, 0, 'smooth')
  assert.equal(opacityAt(l, 5), 15.625)
  const child = project('Tree').layers[0]
  child.parent = l.id
  l.isGroup = true
  p.layers.push(child)
  assert.equal(groupOpacity(p, 1, 9), 0.5)
})
test('malformed and out-of-bounds opacity keys are rejected on open', () => {
  const p = project('Rain')
  for (const keys of [
    { 49: { value: 10, ease: 'linear' } },
    { 4: { value: 120, ease: 'hold' } },
    { 4: { value: 20, ease: 'other' } },
    null,
    []
  ]) {
    p.layers[0].opacityKeys = keys
    assert.throws(() => parseProject(serialize(p)), /opacity/)
  }
})
test('twelve-frame dissolve consumes both handles at mixed rates without moving the cut', () => {
  const seq = compile(edit())
  assert.equal(seq.length, 48)
  const data = Array.from({ length: 48 }, (_, i) => fadeAt(seq, i + 1, position(seq, i + 1).span))
  assert.equal(data.filter(Boolean).length, 12)
  assert.equal(data[18].a, 19)
  assert.equal(data[18].b, 1)
  assert.equal(data[24].a, 25)
  assert.equal(data[24].b, 9)
  assert.equal(data[29].a, 30)
  assert.equal(data[29].weight, 12 / 13)
  const b = edit()
  b.cuts[1].first = 8
  assert.throws(() => compile(b), /handles/)
  b.cuts[0].dissolve = { before: 2, after: 28 }
  assert.throws(() => compile(b), /overlap/)
  b.cuts.reverse()
  assert.throws(() => compile(b), /dissolve/)
})
test('a dissolve changes only the mixed frame queue keys, and relinking either side invalidates them', async () => {
  const b = edit(),
    old = await planSequence(compile(b))
  const straight = { ...b, cuts: b.cuts.map(({ dissolve, ...c }) => c) }
  const plain = await planSequence(compile(straight))
  const keys = jobs => jobs.flatMap(job => job.frames.map(f => f.key))
  assert.equal(keys(old).filter((k, i) => k !== keys(plain)[i]).length, 12)
  const fresh = await planSequence(compile(relink(b, b.sources[1].id, project('Night', 30))))
  assert.equal(keys(old).filter((k, i) => k !== keys(fresh)[i]).length, 30)
})
test('PCM stem aligns at the selected sample through board, WAV and OTIO exchange', async () => {
  const b = edit()
  b.stem = { start: 8080, in: 80, count: 12000, track: dot() }
  const wav = new File([waveBytes(b.stem.track)], 'Dot.wav')
  const decoded = await importWav(wav)
  assert.equal(decoded.pcm, b.stem.track.pcm)
  const plan = readOtio(writeOtio(parseBoard(boardText(b))))
  assert.throws(() => conform(plan, b.sources), /Locate the WAV/)
  const next = conform(plan, suggestions(plan, b.sources), decoded)
  assert.deepEqual(next.stem, b.stem)
  assert.deepEqual(next.cuts[0].dissolve, b.cuts[0].dissolve)
  const pcm = soundtrack(compile(next))
  assert.equal(pcm.findIndex(Boolean), 8100 * 2)
  assert.equal(pcm[8100 * 2 + 1], 15000)
  next.stem.count = 25000
  assert.throws(() => compile(next), /exceeds/)
})
test('unsupported transitions, extra audio tracks and out-of-bounds WAV edits fail before conform', () => {
  const b = edit()
  b.stem = { start: 13, in: 10, count: 800, track: dot() }
  const json = JSON.parse(writeOtio(b))
  const [v, a] = json.tracks.children
  const read = () => readOtio(JSON.stringify(json))
  v.children[1].transition_type = 'Wipe'
  assert.throws(read, /SMPTE/)
  v.children[1].transition_type = 'SMPTE_Dissolve'
  json.tracks.children.push(a)
  assert.throws(read, /Audio/)
  json.tracks.children.pop()
  a.children.at(-1).source_range.duration.value = 900000
  assert.throws(read, /Audio exceeds/)
})
test('frame cache evicts oldest unreferenced pictures and misses when source identity changes', () => {
  const dropped = []
  const cache = makePreviewCache(2, value => dropped.push(value))
  const shot = {},
    make = (n, s = shot) => cache.frame(s, n, 512, 512, () => n)
  make(1)
  make(2)
  make(1)
  make(3)
  assert.deepEqual(dropped, [2])
  make(1, {})
  assert.deepEqual(cache.stats(), { size: 2097152, hits: 1, misses: 4, count: 2, mib: 2 })
  cache.limit(0)
  make(1)
  assert.equal(cache.stats().size, 0)
})
test('native incremental delivery checks proxy bytes, rewrites only changed media and remains portable', async t => {
  const root = await mkdtemp(join(tmpdir(), 'celwick-delivery-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const b = edit()
  for (const s of ['River', 'Ocean']) Object.assign(b, addSource(b, project(s)))
  const run = async board => {
    const folder = await begin(root)
    const hash = key => deliver(folder, { op: 'hash', key })
    const write = (key, data) => deliver(folder, { op: 'write', key, data }, writeFile)
    return updateProxies(
      board,
      signal,
      () => {},
      { hash, write, entries: folder.entries },
      p => new TextEncoder().encode(p.name)
    )
  }
  assert.deepEqual(await run(b), { written: 4, reused: 0 })
  const folder = await begin(root)
  await assert.rejects(
    deliver(folder, { op: 'write', key: '../anything', data: new Uint8Array(1) }, writeFile)
  )
  const media = async path => {
    const plan = readOtio(await readFile(join(path, 'content.otio'), 'utf8'))
    return Promise.all(
      plan.refs.map(async r => {
        const file = join(path, r.key)
        return [(await stat(file)).mtimeMs, await digest(await readFile(file))]
      })
    )
  }
  const before = await media(folder.dir)
  const updated = relink(b, b.sources[2].id, project('Beach'))
  assert.deepEqual(await run(updated), { written: 1, reused: 3 })
  const moved = join(root, 'Transport.otiod')
  await rename(folder.dir, moved)
  const after = await media(moved)
  assert.deepEqual(
    after.filter((_, i) => i !== 2),
    before.filter((_, i) => i !== 2)
  )
  assert.notEqual(before[2][1], after[2][1])
  await rename(moved, folder.dir)
  const first = readOtio(await readFile(join(folder.dir, 'content.otio'), 'utf8')).refs[0]
  await writeFile(join(folder.dir, first.key), 'corrupt')
  assert.deepEqual(await run(updated), { written: 1, reused: 3 })
})
test('an interrupted proxy refresh does not publish a partial timeline', async () => {
  const abort = new AbortController(),
    writes = []
  const folder = {
    entries: [],
    async write(name) {
      writes.push(name)
      if (name.endsWith('.webm')) abort.abort()
    }
  }
  await assert.rejects(
    updateProxies(
      edit(),
      abort.signal,
      () => {},
      folder,
      () => new Uint8Array(4)
    ),
    { name: 'AbortError' }
  )
  assert.equal(writes.includes('content.otio'), false)
})
