import test from 'node:test'
import assert from 'node:assert/strict'
import { addSource, newBoard, compile } from '../src/sequence.js'
import { createProject } from '../src/model.js'
import { planSequence, runJobs } from '../src/jobs.js'

test('resume after the 96th checkpoint, verify PNG contents and repair just one corrupt frame', async () => {
  const seq = compile(addSource(newBoard(), createProject('Run', 640, 360, 120)))
  const cache = new Map(),
    writes = []
  const store = {
    get: key => cache.get(key),
    put(key, value) {
      writes.push(key)
      cache.set(key, value)
    }
  }
  const frame = n => Uint8Array.of(n)
  const controller = new AbortController()
  await assert.rejects(
    runJobs(await planSequence(seq), store, frame, controller.signal, (_, f) => {
      if (f.n === 96) controller.abort()
    }),
    { name: 'AbortError' }
  )
  assert.equal(cache.size, 96)
  const stats = await runJobs(await planSequence(seq), store, frame)
  assert.equal(stats.reused, 96)
  assert.equal(stats.rendered, 24)
  assert.equal(new Set(writes).size, 120)
  assert.equal(writes.length, 120)
  const key = writes[44]
  cache.get(key).data[0] = 1
  const fixed = await runJobs(await planSequence(seq), store, frame)
  assert.equal(fixed.rendered, 1)
  assert.equal(writes.at(-1), key)
  assert.equal(cache.get(key).data[0], 45)
})
test('reordering shots, renaming the board and updating notes reuse pictures, changed pixels invalidate', async () => {
  const src = addSource(newBoard(), createProject('A', 640, 360, 4))
  const b = addSource(src, createProject('B', 640, 360, 6))
  const plan = () => planSequence(compile(b))
  const [a, c] = await plan()
  b.name = 'Version 2'
  b.cuts.reverse()
  b.cuts[0].note = 'Add dialogue'
  const [copy] = await plan()
  assert.equal(copy.frames[0].key, c.frames[0].key)
  assert.equal(copy.frames[0].n, 1)
  assert.notEqual(copy.frames[0].key, a.frames[0].key)
  b.sources[1].project.background = '#ff2288'
  const [changed] = await plan()
  assert.notEqual(changed.frames[0].key, c.frames[0].key)
})
