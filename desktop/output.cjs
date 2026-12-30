// One sequential writer per editor. No destination paths cross the preload boundary.
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const maxZip = 0xffffffff - 1

// Readers on Windows can briefly lock a file against replacement. Retry only
// the atomic rename, never unlink or truncate the existing destination.
async function publishFile(temp, file, fileSystem = fs, platform = process.platform) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fileSystem.rename(temp, file)
    } catch (error) {
      if (platform !== 'win32' || attempt >= 6 || !['EBUSY', 'EACCES', 'EPERM'].includes(error.code))
        throw error
      await delay(15 * 2 ** attempt)
    }
  }
}

async function begin(file, fileSystem = fs) {
  const dir = path.dirname(file)
  const tmp = path.join(dir, '.celwick-' + randomUUID() + '.tmp')
  const room = async bytes => {
    const { bsize, bavail } = await fileSystem.statfs(dir)
    if (bavail * bsize < bytes + 8 * 1024 * 1024) throw Error('Not enough free disk space for this export.')
  }
  await room(0)
  const handle = await fileSystem.open(tmp, 'wx', 0o600)
  let size = 0,
    done = false,
    pending = Promise.resolve()
  function enqueue(fn) {
    if (done) throw Error('Export is already closed.')
    return (pending = pending.then(fn))
  }
  async function cancel() {
    if (done) return
    done = true
    await pending.catch(() => {})
    try {
      await handle.close()
    } finally {
      await fileSystem.unlink(tmp)
    }
  }
  return {
    cancel,
    append(chunk) {
      return enqueue(async () => {
        if (!(chunk instanceof Uint8Array) || chunk.length === 0 || chunk.length > 8 * 1024 * 1024)
          throw Error('Invalid export chunk.')
        if (size + chunk.length > maxZip) throw Error('ZIP exceeds 4 GiB. Export fewer shots.')
        await room(chunk.length)
        await handle.writeFile(chunk)
        size += chunk.length
        return size
      })
    },
    async commit() {
      if (done) throw Error('Export is already closed.')
      done = true
      try {
        try {
          await pending
          if (!size) throw Error('Empty export.')
          await handle.sync()
        } finally {
          await handle.close()
        }
        await publishFile(tmp, file, fileSystem)
      } catch (error) {
        await fileSystem.unlink(tmp).catch(() => {})
        throw error
      }
    }
  }
}
module.exports = { begin, publishFile }
