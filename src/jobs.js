import { serialize } from './model.js'
import { position } from './sequence.js'
import { fadeAt } from './cuts.js'

const text = new TextEncoder()
const hash = async bytes =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b =>
    b.toString(16).padStart(2, '0')
  ).join('')
export const digest = async bytes => hash(typeof bytes === 'string' ? text.encode(bytes) : bytes)

// Store each PNG and its checksum in the same transaction. The cache key
// describes picture inputs only. A new note or an audio edit can reuse pixels.
export async function planSequence(seq) {
  const sources = new Map()
  const jobs = []
  for (const span of seq.spans) {
    const { project: p } = span
    if (!sources.has(p)) {
      const data = serialize({ ...p, audio: undefined, audio2: undefined })
      sources.set(p, await digest(['celwick-render-1.7.0', seq.width, seq.height, data].join('/')))
    }
  }
  for (const [index, span] of seq.spans.entries()) {
    const p = span.project
    const frames = []
    for (let n = span.start; n <= span.end; n++) {
      const { frame } = position(seq, n)
      const t = fadeAt(seq, n, span)
      frames.push({
        n,
        key: t
          ? [sources.get(t.left.project), t.a, sources.get(t.right.project), t.b, t.weight].join('/')
          : sources.get(p) + '/' + frame,
        name:
          'shot-' +
          String(index + 1).padStart(2, '0') +
          '/frame-' +
          String(frames.length + 1).padStart(4, '0') +
          '.png'
      })
    }
    jobs.push({ index, frames, name: p.name, enabled: true, checked: 0, bytes: 0 })
  }
  return jobs
}
export async function verified(store, key) {
  const found = await store.get(key)
  if (!found || !(found.data instanceof Uint8Array)) return
  if (found.checksum === (await digest(found.data))) return found.data
}
export async function runJobs(jobs, store, make, signal, progress = () => {}) {
  const stats = { reused: 0, rendered: 0, bytes: 0 }
  for (const job of jobs)
    if (job.enabled) {
      job.checked = 0
      job.bytes = 0
    }
  for (const job of jobs) {
    if (!job.enabled) continue
    for (const f of job.frames) {
      signal?.throwIfAborted()
      let bytes = await verified(store, f.key)
      signal?.throwIfAborted()
      if (bytes) stats.reused++
      else {
        bytes = await make(f.n)
        if (!(bytes instanceof Uint8Array) || !bytes.length) throw Error('Unable to render frame ' + f.n)
        const record = { data: bytes, checksum: await digest(bytes) }
        signal?.throwIfAborted()
        await store.put(f.key, record)
        stats.rendered++
      }
      stats.bytes += bytes.length
      job.checked++
      job.bytes += bytes.length
      progress(job, f, stats)
    }
  }
  return stats
}

export function frameCache() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('celwick-render-frames', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('pictures')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const act = (mode, fn) =>
        new Promise((ok, fail) => {
          const tx = db.transaction('pictures', mode)
          const result = fn(tx.objectStore('pictures'))
          tx.oncomplete = () => ok(result.result)
          tx.onabort = () => fail(tx.error)
        })
      resolve({
        get: k => act('readonly', s => s.get(k)),
        put: (k, v) => act('readwrite', s => s.put(v, k)),
        clear: () => act('readwrite', s => s.clear()),
        close: () => db.close()
      })
    }
  })
}
