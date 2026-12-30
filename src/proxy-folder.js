import { digest } from './jobs.js'
import { serialize } from './model.js'
import { proxy } from './bundle.js'
import { writeOtio } from './otio.js'
import { waveBytes } from './cuts.js'

const filePattern = /^cw-[a-f0-9]{64}-([a-f0-9]{64})\.(webm|wav)$/
const encode = s => new TextEncoder().encode(s)
const version = encode('1.0.0')
async function browserFolder() {
  if (!window.showDirectoryPicker) throw Error('Use the desktop editor or a browser with directory access.')
  const parent = await window.showDirectoryPicker({ mode: 'readwrite' })
  const root = await parent.getDirectoryHandle('Celwick.otiod', { create: true })
  for await (const [name, handle] of root.entries()) {
    if (name === 'media' && handle.kind === 'directory') continue
    if (!['content.otio', 'version.txt'].includes(name) || handle.kind !== 'file')
      throw Error('Choose a fresh folder for Celwick.otiod.')
    const f = await handle.getFile()
    if (f.size > 4194304) throw Error('Choose a fresh folder for Celwick.otiod.')
    if (!f.size) continue
    const text = await f.text()
    if (name === 'content.otio' ? JSON.parse(text).metadata?.celwick?.delivery !== '1.7' : text !== '1.0.0')
      throw Error('That folder belongs to a different edit. Choose an empty location.')
  }
  const media = await root.getDirectoryHandle('media', { create: true })
  const entries = []
  for await (const key of media.keys()) {
    if (filePattern.test(key)) entries.push(key)
    if (entries.length > 4096) throw Error('Choose a fresh folder for this delivery.')
  }
  return {
    entries,
    async hash(key) {
      const f = await (await media.getFileHandle(key)).getFile()
      if (f.size > 128 * 1048576) throw Error('Oversized proxy. Choose a fresh folder.')
      return digest(new Uint8Array(await f.arrayBuffer()))
    },
    async write(key, data) {
      const dest = filePattern.test(key) ? media : root
      const handle = await dest.getFileHandle(key, { create: true })
      const stream = await handle.createWritable()
      try {
        await stream.write(data)
        await stream.close()
      } catch (e) {
        await stream.abort().catch(() => {})
        throw e
      }
    }
  }
}
async function nativeFolder() {
  const send = window.celwick.delivery
  const info = await send({ op: 'choose' })
  if (!info) return
  const { entries, token } = info
  return {
    entries,
    hash: key => send({ token, key, op: 'hash' }),
    write: (key, data) => send({ token, key, data, op: 'write' }),
    close: () => send({ token, op: 'close' })
  }
}

// The name encodes both the source recipe and actual encoded bytes. Changing
// one source leaves existing URLs intact until the final edit is committed.
export async function updateProxies(board, signal, progress, folder, render = proxy) {
  const target = folder ?? (await (window.celwick ? nativeFolder() : browserFolder()))
  if (!target) return
  const names = {},
    verified = new Map()
  let reused = 0,
    written = 0
  const work = board.sources
    .map(({ project, id }, index) => ({ project, id, index }))
    .filter(({ id }) => board.cuts.some(c => c.id === id))
  if (board.stem) work.push({ index: 'stem' })
  try {
    await target.write('version.txt', version)
    for (const [i, { project, index }] of work.entries()) {
      signal.throwIfAborted()
      const title = project?.name || 'Dialogue'
      const step = (v = 0) => progress((i + v) / work.length, title)
      step()
      const audio = project ? null : waveBytes(board.stem.track)
      const recipe = await digest(project ? 'Celwick 2.1 WebM ' + serialize(project) : audio)
      const suffix = project ? '.webm' : '.wav'
      const prefix = 'cw-' + recipe + '-'
      let key = verified.get(prefix + suffix)
      if (!key) {
        for (const candidate of target.entries) {
          const match = filePattern.exec(candidate)
          if (!match || !candidate.startsWith(prefix) || !candidate.endsWith(suffix)) continue
          if ((await target.hash(candidate)) === match[1]) {
            key = candidate
            break
          }
        }
      }
      if (!key) {
        const data = audio ?? (await render(project, signal, step))
        key = prefix + (await digest(data)) + suffix
        signal.throwIfAborted()
        await target.write(key, data)
        written++
      } else reused++
      verified.set(prefix + suffix, key)
      names[index] = key
      step(1)
    }
    signal.throwIfAborted()
    const edit = JSON.parse(writeOtio(board, true, names))
    edit.metadata.celwick.delivery = '1.7'
    await target.write('content.otio', encode(JSON.stringify(edit, null, 2)))
    return { written, reused }
  } finally {
    await target.close?.()
  }
}
