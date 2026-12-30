// An OS-picked parent grants one editor a short-lived, write-only media target.
// The renderer sees only generated filenames and digests, never paths or bytes.
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID, createHash } = require('node:crypto')
const pattern = /^cw-[a-f0-9]{64}-([a-f0-9]{64})\.(webm|wav)$/
const MB = 1048576
const check = ok => {
  if (!ok) throw Error('Choose an empty folder or an existing Celwick delivery.')
}
async function realFolder(dir) {
  try {
    await fs.mkdir(dir)
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  check((await fs.lstat(dir)).isDirectory())
}
async function begin(parent) {
  const dir = path.join(await fs.realpath(parent), 'Celwick.otiod')
  await realFolder(dir)
  for (const item of await fs.readdir(dir, { withFileTypes: true })) {
    if (item.isDirectory() && item.name === 'media') continue
    check(item.isFile() && ['version.txt', 'content.otio'].includes(item.name))
    const file = path.join(dir, item.name)
    check((await fs.lstat(file)).size <= 4 * MB)
    const data = await fs.readFile(file, 'utf8')
    if (data)
      check(
        item.name === 'version.txt'
          ? data === '1.0.0'
          : JSON.parse(data).metadata?.celwick?.delivery === '1.7'
      )
  }
  const media = path.join(dir, 'media')
  await realFolder(media)
  const entries = (await fs.readdir(media, { withFileTypes: true }))
    .filter(e => e.isFile() && pattern.test(e.name))
    .map(e => e.name)
  check(entries.length <= 4096)
  return { dir, media, entries, token: randomUUID() }
}
async function deliver(folder, { op, key, data }, write) {
  check(
    typeof key === 'string' &&
      (await fs.lstat(folder.dir)).isDirectory() &&
      (await fs.lstat(folder.media)).isDirectory()
  )
  const media = pattern.exec(key)
  check(media || ['content.otio', 'version.txt'].includes(key))
  const file = path.join(media ? folder.media : folder.dir, key)
  try {
    const stat = await fs.lstat(file)
    check(stat.isFile() && stat.size <= 128 * MB)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  if (op === 'hash') {
    check(media && folder.entries.includes(key))
    return createHash('sha256')
      .update(await fs.readFile(file))
      .digest('hex')
  }
  check(op === 'write' && data instanceof Uint8Array && data.length > 0 && data.length <= 128 * MB)
  if (media) check(createHash('sha256').update(data).digest('hex') === media[1])
  else if (key === 'version.txt') check(Buffer.from(data).toString() === '1.0.0')
  else
    check(
      data.length <= 4 * MB &&
        JSON.parse(Buffer.from(data).toString()).metadata?.celwick?.delivery === '1.7'
    )
  await write(file, data)
}
module.exports = { begin, deliver }
