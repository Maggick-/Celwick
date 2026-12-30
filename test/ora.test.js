import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { writeZip } from '../src/export.js'
import { oraArchive, insertArtwork } from '../src/ora-reader.js'
import { createProject, layer } from '../src/model.js'

async function archive(name = 'stack.xml') {
  const chunks = []
  const data = Buffer.from('<image>' + 'abcd'.repeat(24) + '</image>')
  await writeZip(
    [
      { name: 'mimetype', data: Buffer.from('image/openraster') },
      { name, data }
    ],
    b => chunks.push(Buffer.from(b))
  )
  return { chunks, data }
}
test('read ZIP32 stored and deflated entries and reject broken paths, sizes and damaged payloads', async () => {
  const { chunks, data } = await archive()
  const bytes = Buffer.concat(chunks)
  assert.deepEqual(Buffer.from(await oraArchive(bytes)('stack.xml')), data)
  const local = chunks[1],
    directory = chunks[2]
  const record = 46 + 'mimetype'.length
  const packed = deflateRawSync(data)
  local.writeUInt16LE(8, 8)
  local.writeUInt32LE(packed.length, 18)
  directory.writeUInt16LE(8, record + 10)
  directory.writeUInt32LE(packed.length, record + 20)
  directory.writeUInt32LE(
    chunks[0].length + local.length - data.length + packed.length,
    directory.length - 6
  )
  const deflated = oraArchive(
    Buffer.concat([chunks[0], local.subarray(0, local.length - data.length), packed, directory])
  )
  assert.deepEqual(Buffer.from(await deflated('stack.xml')), data)
  await assert.rejects(deflated('stack.xml', 4), /limit/)
  bytes[38] ^= 1
  await assert.rejects(oraArchive(bytes)('mimetype'), /damaged/)
  for (const path of ['../bad', 'folder/../../bad', '/bad', 'file:bad', 'mimetype']) {
    const files = await archive(path)
    assert.throws(() => oraArchive(Buffer.concat(files.chunks)), /Invalid/)
  }
})
test('art revisions retain keys and strokes, start an independent exposure, and respect locks', () => {
  const p = createProject('Drawing'),
    source = createProject('Revision')
  const row = p.layers[0]
  row.keys[1] = { x: 32, y: 0, angle: 0, scale: 100, ease: 'linear' }
  row.cels[1].strokes = [{ tool: 'brush', size: 8, color: '#080808', opacity: 100, points: [[25, 25, 1]] }]
  source.layers[0].cels[1].image = 'data:image/png;base64,AAAA'
  const q = insertArtwork(p, source, 0, 9, 0)
  assert.equal(q.layers[0].keys, row.keys)
  assert.notEqual(row.cels[1].id, q.layers[0].cels[9].id)
  assert.equal(q.layers[0].cels[9].strokes, row.cels[1].strokes)
  assert.equal(row.cels[9], undefined)
  row.locked = true
  assert.throws(() => insertArtwork(p, source, 0, 9, 0), /unlocked/)
  source.layers.push(layer('Overlay'))
  const next = insertArtwork(p, source, 0, 12, null)
  assert.equal(next.layers[1].name, 'Overlay')
  assert.deepEqual(Object.keys(next.layers[0].cels), ['12'])
})
