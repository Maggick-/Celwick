import { writeZip } from './export.js'
import { addSource, newBoard } from './sequence.js'
import { writeOtio } from './otio.js'
import { checkInputs } from './templates21.js'
const bytes = s => new TextEncoder().encode(s)
const integer = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi

export function sequencePlan(project, { first, last, handles, start, pad }) {
  if (
    !integer(first, 1, project.length) ||
    !integer(last, first, project.length) ||
    !integer(handles, 0, 480) ||
    !integer(start, 0, 99999999) ||
    !integer(pad, 1, 9)
  )
    throw Error('Check the frame range, handles, start number and padding.')
  const from = Math.max(1, first - handles),
    to = Math.min(project.length, last + handles)
  const filename = n => 'frames/shot-' + String(start + n - 1).padStart(pad, '0') + '.png'
  const board = addSource({ ...newBoard(), name: project.name }, project)
  Object.assign(board.cuts[0], { first, last })
  const timeline = JSON.parse(writeOtio(board))
  const clip = timeline.tracks.children[0].children[0]
  const ref = clip.media_references.DEFAULT_MEDIA
  delete ref.target_url
  Object.assign(ref, {
    OTIO_SCHEMA: 'ImageSequenceReference.1',
    target_url_base: 'frames/',
    name_prefix: 'shot-',
    name_suffix: '.png',
    start_frame: start + from - 1,
    frame_step: 1,
    rate: project.fps,
    frame_zero_padding: pad,
    missing_frame_policy: 'error'
  })
  ref.metadata.celwick.sourceOffset = from - 1
  ref.available_range.start_time.value = ref.start_frame
  ref.available_range.duration.value = to - from + 1
  clip.source_range.start_time.value = start + first - 1
  return { from, to, filename, timeline }
}
export function missingFrames(project, options, files) {
  const { from, to, filename } = sequencePlan(project, options)
  const names = new Set([...files].filter(f => f.size > 0).map(f => f.name))
  const missing = []
  for (let f = from; f <= to; f++) {
    const name = filename(f).split('/').pop()
    if (!names.has(name)) missing.push(name)
  }
  return { missing, expected: to - from + 1 }
}
async function png(canvas) {
  const blob = await new Promise(done => canvas.toBlob(done))
  if (!blob) throw Error('PNG encoding failed.')
  return new Uint8Array(await blob.arrayBuffer())
}
const canvas = p => Object.assign(document.createElement('canvas'), { width: p.width, height: p.height })
export async function* sequenceFiles(project, options, progress = () => {}) {
  checkInputs(project.stage)
  const { paint } = await import('./render.js')
  const p = { ...project, background: null }
  const { from, to, filename, timeline } = sequencePlan(p, options)
  yield { name: 'edit.otio', data: bytes(JSON.stringify(timeline, null, 2)), deflate: true }
  const c = canvas(p)
  try {
    for (let f = from; f <= to; f++) {
      progress('RGBA ' + f + ' / ' + to)
      paint(c.getContext('2d'), p, f)
      yield { name: filename(f), data: await png(c) }
    }
  } finally {
    c.width = 0
  }
}

// PFM grayscale uses bottom-to-top float rows. Negative scale means little endian.
export function linearDepth(depth, w, h) {
  const header = bytes('Pf\n' + w + ' ' + h + '\n-1.0\n')
  const raw = new Uint8Array(header.length + w * h * 4)
  raw.set(header)
  const out = new DataView(raw.buffer, header.length)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const z = depth[y * w + x]
      out.setFloat32(4 * ((h - y - 1) * w + x), Number.isFinite(z) ? z : 0, true)
    }
  return raw
}
export async function* passFiles(p, f, selected) {
  checkInputs(p.stage)
  const { paint, renderDataPass, images } = await import('./render.js')
  const { dataPass } = await import('./card-render.js')
  const { cameraMatrix } = await import('./drawing.js')
  const { width: w, height: h } = p
  const c = canvas(p),
    g = c.getContext('2d')
  try {
    paint(g, p, f)
    yield { name: 'beauty.png', data: await png(c) }
    const result = renderDataPass(p, f)
    const { depth, ids } = result
    yield { name: 'depth.pfm', data: linearDepth(depth, w, h), deflate: true }
    let far = 0
    for (const d of depth) if (Number.isFinite(d) && d > far) far = d
    const frame = g.createImageData(w, h),
      rgba = frame.data
    const steps = w * h <= 2100000 ? 2 : 1
    const m = cameraMatrix({ ...p, stage: null }, f)
    const hi =
      steps === 1
        ? result
        : dataPass(
            { ...p, width: w * steps, height: h * steps },
            f,
            images,
            m.map((v, i) => (i >= 4 ? v * steps : v))
          )
    for (const mode of ['id', 'depth-preview', 'selection']) {
      for (let j = 0; j < ids.length; j++) {
        let color = ids[j]
        if (mode === 'depth-preview') color = ids[j] ? Math.round((255 * depth[j]) / far) : 0
        if (mode === 'selection') {
          const x = (j % w) * steps,
            y = Math.floor(j / w) * steps
          let sum = 0
          for (let sy = 0; sy < steps; sy++)
            for (let sx = 0; sx < steps; sx++) {
              const k = (y + sy) * w * steps + x + sx
              if (hi.ids[k] === selected + 1) sum += hi.alpha[k]
            }
          color = Math.round(sum / (steps * steps))
        }
        rgba.fill(color, j * 4, j * 4 + 3)
        rgba[j * 4 + 3] = 255
      }
      g.putImageData(frame, 0, 0)
      yield { name: mode + '.png', data: await png(c) }
    }
    const meta = {
      frame: f,
      width: w,
      height: h,
      units: 'camera-axis metres, 0 = empty',
      previewFar: far,
      idEncoding: 'raw grayscale code value, zero = no card',
      selected: selected + 1,
      samples: steps ** 2,
      scope:
        'Card geometry only, nearest visible sample. The front pass overrides back. Cels, light pools and optical effects are in beauty only.',
      cards: p.stage.cards.map((c, i) => ({ id: i + 1, name: c.name, uid: c.uid }))
    }
    yield { name: 'passes.json', data: bytes(JSON.stringify(meta, null, 2)) }
  } finally {
    c.width = 0
  }
}

// The native bridge stages a temporary file until the last chunk succeeds.
// Its browser equivalent enforces the same in-memory budget as other exports.
export async function archive(name, entries, save, signal, bridge = window.celwick) {
  const token = bridge?.startZip ? await bridge.startZip(name) : null
  if (bridge?.startZip && !token) return false
  const parts = []
  let size = 0
  try {
    await writeZip(
      entries,
      async part => {
        if (token) {
          for (let i = 0; i < part.length; i += 4194304)
            await bridge.writeZip(token, part.slice(i, i + 4194304))
        } else {
          if ((size += part.length) > 128 * 1024 * 1024)
            throw Error('Browser limit is 128 MiB. Use the desktop app or shorten this range.')
          parts.push(part)
        }
      },
      signal
    )
    signal?.throwIfAborted()
    if (token) {
      await bridge.endZip(token, true)
      return true
    }
    return await save({ name, data: new Uint8Array(await new Blob(parts).arrayBuffer()) })
  } catch (e) {
    if (token) await bridge.endZip(token, false).catch(() => {})
    throw e
  }
}
