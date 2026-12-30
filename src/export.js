import { checkInputs } from './templates21.js'
import { encodeOpus } from './opus.js'
import { hasSound } from './audio.js'

// Local exports use a private canvas so neither zoom nor the playhead can leak
// into the result. Keep output within the desktop bridge's single-file limit.
const MAX_BYTES = 128 * 1024 * 1024
const utf8 = new TextEncoder()
const numbered = n => String(n).padStart(4, '0')
const sizeOf = parts => parts.reduce((size, part) => size + part.length, 0)

function checkSize(size) {
  if (size > MAX_BYTES) throw new Error('Export exceeds 128 MiB. Try fewer frames or a smaller canvas.')
}

function join(parts) {
  const size = sizeOf(parts)
  checkSize(size)
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return bytes
}

function fileStem(name) {
  const clean = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
    .trim()
    .replace(/^[. ]+/, '')
    .slice(0, 72)
    .replace(/[. ]+$/, '')
  return !clean || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) ? 'Celwick' : clean
}

// ZIP32, stored by default. OTIOZ uses raw DEFLATE for its small metadata
// files and keeps media directly accessible. Use a fixed DOS date and
// ASCII entry names so identical exports produce identical archives.
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  return value
})

export function crc32(data) {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 255]
  return (crc ^ 0xffffffff) >>> 0
}

export async function writeZip(entries, append, signal) {
  const directory = []
  let offset = 0,
    count = 0
  for await (const { name, data, deflate = false } of entries) {
    signal?.throwIfAborted()
    if (++count >= 65535) throw Error('Too many frames for a ZIP.')
    const label = utf8.encode(name)
    let content = data
    if (deflate) {
      const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))
      content = new Uint8Array(await new Response(stream).arrayBuffer())
      signal?.throwIfAborted()
    }
    const header = new DataView(new ArrayBuffer(30))
    header.setUint32(0, 0x04034b50, true)
    header.setUint16(4, 20, true)
    if (deflate) header.setUint16(8, 8, true)
    header.setUint16(12, 0x21, true) // January 1, 1980
    header.setUint32(14, crc32(data), true)
    header.setUint32(18, content.length, true)
    header.setUint32(22, data.length, true)
    header.setUint16(26, label.length, true)
    const record = new DataView(new ArrayBuffer(46))
    record.setUint32(0, 0x02014b50, true)
    record.setUint16(4, 20, true)
    new Uint8Array(record.buffer).set(new Uint8Array(header.buffer, 4), 6)
    record.setUint32(42, offset, true)
    directory.push(new Uint8Array(record.buffer), label)
    await append(join([new Uint8Array(header.buffer), label, content]))
    offset += header.byteLength + label.length + content.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, count, true)
  end.setUint16(10, count, true)
  end.setUint32(12, sizeOf(directory), true)
  end.setUint32(16, offset, true)
  signal?.throwIfAborted()
  await append(join([...directory, new Uint8Array(end.buffer)]))
}

// WebM element IDs and layout: https://www.webmproject.org/docs/container/
function uint(value, width = Math.max(1, Math.ceil(Math.log2(value + 1) / 8))) {
  const bytes = new Uint8Array(width)
  for (let index = width - 1; index >= 0; index--) {
    bytes[index] = value & 255
    value = Math.floor(value / 256)
  }
  return bytes
}

function elementHeader(id, size) {
  // In a variable-length EBML size the all-ones value means unknown.
  let length = 1
  while (size >= 2 ** (7 * length) - 1) length++
  return join([uint(id), uint(2 ** (7 * length) + size, length)])
}

function element(id, ...parts) {
  return join([elementHeader(id, sizeOf(parts)), ...parts])
}

function opusTrack(audio) {
  const frequency = new DataView(new ArrayBuffer(4))
  frequency.setFloat32(0, 48000)
  return element(
    0xae,
    element(0xd7, uint(2)),
    element(0x73c5, uint(2)),
    element(0x83, uint(2)),
    element(0x86, utf8.encode('A_OPUS')),
    element(0x63a2, audio.header),
    element(0x56aa, uint(audio.delay)),
    element(0x56bb, uint(80_000_000)),
    element(0xe1, element(0xb5, new Uint8Array(frequency.buffer)), element(0x9f, uint(audio.channels)))
  )
}

function muxWebM({ width, height, fps, length }, codec, chunks, soundtrack) {
  const vp9 = codec.startsWith('vp09')
  const ebml = element(
    0x1a45dfa3,
    element(0x4286, uint(1)),
    element(0x42f7, uint(1)),
    element(0x42f2, uint(4)),
    element(0x42f3, uint(8)),
    element(0x4282, utf8.encode('webm')),
    element(0x4287, uint(4)),
    element(0x4285, uint(2))
  )
  // WebM timestamps count ticks. Half-millisecond ticks represent the Opus
  // encoder's 6.5 ms delay exactly, even when decoders quantize to track time.
  const tickNs = 500_000
  const duration = new DataView(new ArrayBuffer(8))
  duration.setFloat64(0, (length * 1e9) / (fps * tickNs))
  const info = element(
    0x1549a966,
    element(0x2ad7b1, uint(tickNs)),
    element(0x4489, new Uint8Array(duration.buffer)),
    element(0x4d80, utf8.encode('Celwick')),
    element(0x5741, utf8.encode('Celwick'))
  )
  const videoTrack = element(
    0xae,
    element(0xd7, uint(1)),
    element(0x73c5, uint(1)),
    element(0x83, uint(1)),
    element(0x86, utf8.encode(vp9 ? 'V_VP9' : 'V_VP8')),
    // VP9 profile 0, level 5.1, eight bits, 4:2:0.
    vp9 ? element(0x63a2, Uint8Array.of(1, 1, 0, 2, 1, 51, 3, 1, 8, 4, 1, 0)) : new Uint8Array(),
    element(0x23e383, uint(Math.round(1e9 / fps))),
    element(0xe0, element(0xb0, uint(width)), element(0xba, uint(height)))
  )
  const tracks = element(0x1654ae6b, videoTrack, soundtrack ? opusTrack(soundtrack) : new Uint8Array())
  // Stable sort leaves the video keyframe first on matching timestamps.
  if (soundtrack) chunks = chunks.concat(soundtrack.packets).sort((a, b) => a.timestamp - b.timestamp)

  // Start a cluster at each keyframe. Keep the large frame buffers separate
  // until the final join to avoid copying them once per level of nesting.
  const clusters = []
  for (const { timestamp, key, bytes, audio, padding } of chunks) {
    const tick = Math.round((timestamp * 1000) / tickNs)
    if (key) clusters.push({ tick, parts: [element(0xe7, uint(tick))] })
    const cluster = clusters.at(-1)
    if (!cluster || tick - cluster.tick > 32767) throw new Error('Missing video keyframe.')
    const delta = tick - cluster.tick
    const block = Uint8Array.of(audio ? 0x82 : 0x81, delta >>> 8, delta & 255, key || audio ? 0x80 : 0)
    if (padding) {
      // Opus ends on a packet boundary. Trim the final packet to the exact
      // sample count with BlockGroup/DiscardPadding in nanoseconds.
      block[3] = 0
      cluster.parts.push(element(0xa0, element(0xa1, block, bytes), element(0x75a2, uint(padding, 4))))
    } else {
      cluster.parts.push(elementHeader(0xa3, bytes.length + 4), block, bytes)
    }
  }

  // Fixed-width segment positions make both indexes stable in two passes.
  const payload = []
  let position = 0
  for (const cluster of clusters) {
    const size = sizeOf(cluster.parts)
    const header = elementHeader(0x1f43b675, size)
    cluster.offset = position
    position += header.length + size
    payload.push(header, ...cluster.parts)
  }
  const seek = (id, offset) => element(0x4dbb, element(0x53ab, uint(id)), element(0x53ac, uint(offset, 4)))
  const seekHead = start =>
    element(
      0x114d9b74,
      seek(0x1549a966, start),
      seek(0x1654ae6b, start + info.length),
      seek(0x1c53bb6b, start + info.length + tracks.length)
    )
  const index = seekHead(seekHead(0).length)
  const cueTable = start =>
    element(
      0x1c53bb6b,
      ...clusters.map(({ tick, offset }) =>
        element(
          0xbb,
          element(0xb3, uint(tick)),
          element(0xb7, element(0xf7, uint(1)), element(0xf1, uint(start + offset, 4)))
        )
      )
    )
  const cues = cueTable(index.length + info.length + tracks.length + cueTable(0).length)
  const segment = [index, info, tracks, cues, ...payload]
  return join([ebml, elementHeader(0x18538067, sizeOf(segment)), ...segment])
}

async function encoderConfig({ width, height, fps }) {
  if (globalThis.VideoEncoder && globalThis.VideoFrame) {
    for (const codec of ['vp09.00.51.08', 'vp8']) {
      const config = {
        codec,
        width,
        height,
        framerate: fps,
        latencyMode: 'quality',
        bitrate: Math.max(500_000, Math.min(50_000_000, Math.round(width * height * fps * 0.28)))
      }
      const support = await VideoEncoder.isConfigSupported(config).catch(() => null)
      if (support?.supported) return config
    }
  }
  throw new Error('WebM encoding is unavailable for this canvas. Try the PNG sequence instead.')
}

async function video(project, ctx, draw, signal, progress, includeAudio) {
  const config = await encoderConfig(project)
  const soundtrack =
    includeAudio && hasSound(project) ? await encodeOpus(project, signal, n => progress(n * 0.1)) : null
  signal?.throwIfAborted()
  const chunks = []
  let error,
    total = soundtrack?.packets.reduce((n, p) => n + p.bytes.length, 0) || 0
  const encoder = new VideoEncoder({
    output(chunk) {
      if (error) return
      try {
        total += chunk.byteLength
        checkSize(total)
        const bytes = new Uint8Array(chunk.byteLength)
        chunk.copyTo(bytes)
        chunks.push({ bytes, key: chunk.type === 'key', timestamp: chunk.timestamp })
      } catch (cause) {
        error = cause
      }
    },
    error(cause) {
      error = cause
    }
  })
  const stop = () => {
    if (encoder.state !== 'closed') encoder.close()
  }
  signal?.addEventListener('abort', stop)
  const time = index => Math.round((index * 1e6) / project.fps)
  try {
    encoder.configure(config)
    for (let i = 0; i < project.length; i++) {
      signal?.throwIfAborted()
      draw(i + 1)
      // WebM here is opaque. Composite transparent artwork over paper white.
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, project.width, project.height)
      const frame = new VideoFrame(ctx.canvas, { timestamp: time(i), duration: time(i + 1) - time(i) })
      try {
        encoder.encode(frame, { keyFrame: i % (2 * project.fps) === 0 })
      } finally {
        frame.close()
      }
      // Limit queued uncompressed frames and give the cancel button time to run.
      if ((i + 1) % 6 === 0 || i + 1 === project.length) await encoder.flush()
      if (error) throw error
      const fraction = (i + 1) / project.length
      if (fraction < 1) progress(soundtrack ? 0.1 + 0.9 * fraction : fraction)
    }
    if (chunks.length !== project.length || chunks.some((c, i) => c.timestamp !== time(i))) {
      throw new Error('The encoder changed the frame timing. Try the PNG sequence instead.')
    }
    return muxWebM(project, config.codec, chunks, soundtrack)
  } catch (cause) {
    signal?.throwIfAborted()
    throw error ?? cause
  } finally {
    signal?.removeEventListener('abort', stop)
    stop()
  }
}

/** Render a still or the whole shot. The project must remain stable until completion. */
export async function exportScene({
  format,
  project,
  frame,
  render,
  signal,
  progress = () => {},
  append,
  entryName,
  frameReader,
  includeAudio = hasSound(project)
}) {
  signal?.throwIfAborted()
  checkInputs(project.stage)
  if (!['png', 'zip', 'webm', 'ora'].includes(format)) throw new Error('Unsupported export format.')
  const { width, height, length } = project
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Unable to allocate the export canvas.')
  function draw(current) {
    ctx.reset()
    ctx.save()
    render(ctx, current)
    ctx.restore()
  }
  async function png(current) {
    signal?.throwIfAborted()
    draw(current)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
    signal?.throwIfAborted()
    if (!blob) throw new Error('Could not encode frame ' + current + ' as PNG.')
    checkSize(blob.size)
    return new Uint8Array(await blob.arrayBuffer())
  }
  const stem = fileStem(project.name)
  try {
    progress(0)
    let data
    if (format === 'png') {
      data = await png(frame)
    } else if (format === 'zip' || format === 'ora') {
      const chunks = []
      let total = 0
      async function* entries() {
        for (let n = 1; n <= length; n++) {
          signal?.throwIfAborted()
          const bytes = frameReader ? await frameReader(n) : await png(n)
          yield { name: entryName?.(n) || 'frame-' + numbered(n) + '.png', data: bytes }
          if (n < length) progress(n / length)
        }
      }
      const layers =
        format === 'ora'
          ? (await import('./openraster.js')).openRaster(project, frame, ctx, signal, progress)
          : entries()
      await writeZip(
        layers,
        append ||
          (chunk => {
            checkSize((total += chunk.length))
            chunks.push(chunk)
          }),
        signal
      )
      if (!append) data = join(chunks)
    } else {
      data = await video(project, ctx, draw, signal, progress, includeAudio)
    }
    signal?.throwIfAborted()
    progress(1)
    const suffix = (['png', 'ora'].includes(format) ? '-' + numbered(frame) : '') + '.' + format
    return { name: stem + suffix, data }
  } finally {
    canvas.width = canvas.height = 0
  }
}
// PNG archives stream to the native writer with at most one frame awaiting
// acknowledgement. In the browser and for small formats use the download API.
export async function deliver(options, saveFile, bridge = window.celwick) {
  const { signal, format, project } = options
  if (format !== 'zip' || !bridge?.startZip) {
    const file = await exportScene(options)
    signal?.throwIfAborted()
    return (await saveFile(file)) ? file.name : null
  }
  const name = fileStem(project.name) + '.zip'
  const token = await bridge.startZip(name)
  if (!token) return null
  try {
    await exportScene({
      ...options,
      append: async chunk => {
        for (let i = 0; i < chunk.length; i += 4194304) {
          signal?.throwIfAborted()
          await bridge.writeZip(token, chunk.slice(i, i + 4194304))
        }
      }
    })
    signal?.throwIfAborted()
    await bridge.endZip(token, true)
    return name
  } catch (error) {
    await bridge.endZip(token, false).catch(() => {})
    throw error
  }
}
