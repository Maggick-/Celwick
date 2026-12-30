import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, readdir, stat, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { begin } from '../desktop/output.cjs'
import { writeZip } from '../src/export.js'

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
