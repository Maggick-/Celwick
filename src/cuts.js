// Picture transitions straddle the edit without shortening the sequence.
// Each side includes real frames outside the visible trim (handles).
export function validateFades(spans, fps) {
  let used = 0
  for (const [i, left] of spans.entries()) {
    const t = left.dissolve,
      right = spans[i + 1]
    if (t === undefined) {
      used = 0
      continue
    }
    if (
      !right ||
      !Number.isInteger(t?.before) ||
      !Number.isInteger(t.after) ||
      t.before < 0 ||
      t.after < 0 ||
      t.before + t.after < 2 ||
      t.before + t.after > 240
    )
      throw Error('A dissolve needs 2–240 frames between two shots.')
    if (t.before + used > left.end - left.start + 1 || t.after > right.end - right.start + 1)
      throw Error('Dissolves cannot overlap or extend beyond the cut.')
    if (
      t.before * right.project.fps > (right.first - 1) * fps ||
      t.after * left.project.fps > (left.project.length - left.last) * fps
    )
      throw Error('Not enough handles. Trim the outgoing end and the incoming start first.')
    used = t.after
  }
}
export function fadeAt(seq, n, span) {
  const i = seq.spans.indexOf(span)
  const left = span.dissolve && n > span.end - span.dissolve.before ? span : seq.spans[i - 1]
  if (!left?.dissolve) return
  const right = seq.spans[left === span ? i + 1 : i]
  const { before, after } = left.dissolve
  const k = n - right.start
  if (k < -before || k >= after) return
  const a =
    k < 0
      ? Math.min(left.last, left.first + Math.floor(((n - left.start) * left.project.fps) / seq.fps))
      : left.last + 1 + Math.floor((k * left.project.fps) / seq.fps)
  const b =
    k < 0
      ? right.first + Math.floor((k * right.project.fps) / seq.fps)
      : Math.min(right.last, right.first + Math.floor((k * right.project.fps) / seq.fps))
  return { left, right, a, b, weight: (k + before + 1) / (before + after + 1) }
}
export function makePreviewCache(mib = 96, dispose = () => {}) {
  const frames = new Map(),
    ids = new WeakMap()
  let size = 0,
    hits = 0,
    misses = 0,
    counter = 0,
    peak = 0,
    skips = 0,
    resolution = 1
  const id = p => {
    if (!ids.has(p)) ids.set(p, ++counter)
    return ids.get(p)
  }
  function evict() {
    const [key, entry] = frames.entries().next().value
    frames.delete(key)
    size -= entry.bytes
    dispose(entry.value)
  }
  const stats = () => ({ size, hits, misses, mib, count: frames.size })
  return {
    stats,
    profile() {
      return { ...stats(), peak, skips, resolution }
    },
    get scale() {
      return resolution
    },
    set scale(n) {
      if (![1, 0.5, 0.25].includes(n)) throw Error('Unexpected preview resolution.')
      resolution = n
      this.reset()
    },
    played(delta) {
      skips += Math.max(0, delta - 1)
    },
    reset() {
      while (frames.size) evict()
      hits = misses = skips = peak = 0
    },
    limit(value) {
      mib = value
      while (size > mib * 1048576) evict()
    },
    frame(p, n, w, h, make) {
      const key = [id(p), n, w, h].join('/')
      const entry = frames.get(key)
      if (entry) {
        hits++
        frames.delete(key)
        frames.set(key, entry)
        return entry.value
      }
      misses++
      const bytes = w * h * 4
      if (bytes > mib * 1048576) return make()
      while (frames.size && size + bytes > mib * 1048576) evict()
      const value = make()
      frames.set(key, { bytes, value })
      size += bytes
      peak = Math.max(size, peak)
      return value
    }
  }
}
// Standard little-endian, interleaved 16-bit WAV, identical to the board stem.
export function stemFrames(audio) {
  return (
    ((audio.pcm.length * 3) / 4 - (audio.pcm.endsWith('==') ? 2 : audio.pcm.endsWith('=') ? 1 : 0)) /
    (2 * audio.channels)
  )
}
export function waveBytes(audio) {
  const { channels, pcm } = audio
  const raw = Uint8Array.fromBase64
    ? Uint8Array.fromBase64(pcm)
    : Uint8Array.from(atob(pcm), c => c.charCodeAt(0))
  const out = new Uint8Array(raw.length + 44),
    v = new DataView(out.buffer)
  const u16 = (a, b) => v.setUint16(a, b, true),
    u32 = (a, b) => v.setUint32(a, b, true)
  const tag = (at, s) => out.set(new TextEncoder().encode(s), at)
  tag(0, 'RIFF')
  u32(4, 36 + raw.length)
  tag(8, 'WAVEfmt ')
  u32(16, 16)
  u16(20, 1)
  u16(22, channels)
  u32(24, 48000)
  u32(28, 96000 * channels)
  u16(32, channels * 2)
  u16(34, 16)
  tag(36, 'data')
  u32(40, raw.length)
  out.set(raw, 44)
  return out
}
