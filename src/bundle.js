import { exportScene, writeZip } from './export.js'
import { paint } from './render.js'
import { readOtio, writeOtio, otioLimit, proxyName, stemName } from './otio.js'
import { waveBytes } from './cuts.js'
import { importWav } from './audio.js'

const max = 128 * 1024 * 1024
const encode = s => new TextEncoder().encode(s)
export async function readEdit(file) {
  if (!/\.otioz$/i.test(file.name)) {
    if (file.size > otioLimit) throw Error('Choose a timeline up to 4 MiB.')
    return readOtio(await file.text())
  }
  if (file.size > max) throw Error('Choose a bundle up to 128 MiB.')
  // Only timeline metadata and an explicitly bundled WAV are decompressed.
  const { oraArchive } = await import('./ora-reader.js')
  const read = oraArchive(new Uint8Array(await file.arrayBuffer()))
  const decoder = new TextDecoder('utf-8', { fatal: true })
  if (decoder.decode(await read('version.txt', 64)).trim() !== '1.0.0')
    throw Error('Expected an OTIOZ 1.0.0 bundle.')
  const plan = readOtio(decoder.decode(await read('content.otio', otioLimit)))
  if (plan.audio && /^media\/[^/\\]+\.wav$/i.test(plan.audio.url)) {
    const data = await read(plan.audio.url, 32 * 1024 * 1024)
    plan.audio.track = await importWav(new File([data], plan.audio.name || plan.audio.label))
  }
  return plan
}
export async function proxy(project, signal, progress) {
  const output = await exportScene({
    format: 'webm',
    project,
    render: (ctx, n) => paint(ctx, project, n),
    signal,
    progress
  })
  return output.data
}
export async function bundle(board, signal, progress) {
  const parts = []
  let size = 0
  async function* files() {
    yield { name: 'version.txt', data: encode('1.0.0'), deflate: true }
    yield { name: 'content.otio', data: encode(writeOtio(board, true)), deflate: true }
    if (board.stem) yield { name: 'media/' + stemName, data: waveBytes(board.stem.track) }
    const ids = new Set(board.cuts.map(c => c.id))
    let done = 0
    for (const [index, source] of board.sources.entries()) {
      if (!ids.has(source.id)) continue
      const name = proxyName(source, index)
      const data = await proxy(source.project, signal, v => progress((done + v) / ids.size, name))
      yield { name: 'media/' + name, data }
      done++
    }
  }
  await writeZip(
    files(),
    bytes => {
      size += bytes.length
      if (size > max)
        throw Error('Bundle exceeds 128 MiB. Save the .otio file and individual proxies instead.')
      parts.push(bytes)
    },
    signal
  )
  const data = new Uint8Array(size)
  let offset = 0
  for (const chunk of parts) {
    data.set(chunk, offset)
    offset += chunk.length
  }
  return data
}
