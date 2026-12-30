import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, readdir, stat, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { begin, publishFile } from '../desktop/output.cjs'
import * as fs from 'node:fs/promises'
import { writeZip } from '../src/export.js'

test('a brief Windows lock can clear before an atomic replacement', async () => {
  const calls = []
  await publishFile(
    'temporary',
    'existing',
    {
      async rename(...paths) {
        calls.push(paths)
        if (calls.length === 1) throw Object.assign(Error('locked'), { code: 'EPERM' })
      }
    },
    'win32'
  )
  assert.deepEqual(calls, [
    ['temporary', 'existing'],
    ['temporary', 'existing']
  ])
})

test('persistent replacement failure preserves the original and cleans up the temporary archive', async t => {
  const root = await mkdtemp(join(tmpdir(), 'celwick-locked-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const target = join(root, 'original.zip')
  await writeFile(target, 'previous')
  let attempts = 0
  const write = await begin(target, {
    ...fs,
    async rename() {
      attempts++
      throw Object.assign(Error('locked'), { code: 'EBUSY' })
    }
  })
  await write.append(new Uint8Array([1]))
  await assert.rejects(write.commit(), /locked/)
  assert.equal(attempts, process.platform === 'win32' ? 7 : 1)
  assert.equal(await readFile(target, 'utf8'), 'previous')
  assert.deepEqual(await readdir(root), ['original.zip'])
})

test('cancelling a real archive after 132 MiB leaves the existing target and no temporary file', async t => {
  const root = await mkdtemp(join(tmpdir(), 'celwick-archive-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const target = join(root, 'animatic.zip')
  await writeFile(target, 'original')
  const writer = await begin(target)
  const abort = new AbortController()
  let written = 0
  async function* frames() {
    const data = new Uint8Array(4 * 1024 * 1024)
    for (let n = 1; n <= 34; n++) yield { name: 'frame-' + n + '.png', data }
  }
  await assert.rejects(
    writeZip(
      frames(),
      async data => {
        written = await writer.append(data)
        if (written >= 132 * 1024 * 1024) abort.abort()
      },
      abort.signal
    ),
    { name: 'AbortError' }
  )
  const tmp = (await readdir(root)).find(x => x.endsWith('.tmp'))
  assert.equal((await stat(join(root, tmp))).size, written)
  assert.ok(written >= 132 * 1024 * 1024)
  await writer.cancel()
  assert.equal(await readFile(target, 'utf8'), 'original')
  assert.deepEqual(await readdir(root), ['animatic.zip'])
  await assert.rejects(begin(target, { statfs: async () => ({ bavail: 0, bsize: 4096 }) }), /disk space/)
  const complete = await begin(target)
  await complete.append(new Uint8Array([1, 2]))
  await complete.append(new Uint8Array([3, 4]))
  await complete.commit()
  assert.deepEqual([...(await readFile(target))], [1, 2, 3, 4])
})
