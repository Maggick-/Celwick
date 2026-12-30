import { parseProject, serialize } from './model.js'
import { frameSample, mixWindow, hasSound, validateAudio } from './audio.js'
import { validateFades, stemFrames } from './cuts.js'
import { readReview, revise } from './review.js'

export const boardLimit = 96 * 1024 * 1024
const guard = (ok, message = 'Invalid Celwick sequence.') => {
  if (!ok) throw Error(message)
}
export const newBoard = () => ({ format: 'Celwick board 1', name: 'First assembly', sources: [], cuts: [] })
export function addSource(board, project, label = project.name) {
  const id = crypto.randomUUID()
  return {
    ...board,
    sources: [...board.sources, { id, label, project }],
    cuts: [...board.cuts, { id, first: 1, last: project.length, note: '' }]
  }
}
export function relink(board, id, project, label = project.name) {
  guard(
    board.sources.some(s => s.id === id),
    'Source is missing.'
  )
  guard(
    !board.cuts.some(c => c.id === id && c.last > project.length),
    'Replacement is too short. Trim all linked cuts first.'
  )
  return {
    ...board,
    sources: board.sources.map(s =>
      s.id === id ? { id, label, project, versionId: crypto.randomUUID() } : s
    ),
    cuts: board.cuts.map((c, i) => {
      if (c.id === id) return revise(c, 'Source replaced')
      const prev = board.cuts[i - 1],
        next = board.cuts[i + 1]
      if ((prev?.dissolve && prev.id === id) || (c.dissolve && next?.id === id))
        return revise(c, 'Dissolve changed')
      return c
    })
  }
}
// Each cut keeps its own inclusive source range. Quantize cumulative time,
// so a sequence of mixed-rate cuts does not accumulate rounding errors.
export function compile(board) {
  guard(
    board?.format === 'Celwick board 1' &&
      typeof board.name === 'string' &&
      board.name.trim() &&
      board.name.length <= 80
  )
  guard(
    Array.isArray(board.sources) &&
      Array.isArray(board.cuts) &&
      board.sources.length <= 64 &&
      board.cuts.length <= 64,
    'A sequence holds up to 64 cuts.'
  )
  const byId = new Map()
  for (const s of board.sources) {
    guard(
      typeof s?.id === 'string' &&
        s.id.length > 0 &&
        s.id.length <= 80 &&
        !byId.has(s.id) &&
        (s.versionId === undefined ||
          (typeof s.versionId === 'string' && s.versionId.length > 0 && s.versionId.length <= 80)) &&
        typeof s.label === 'string' &&
        s.label.length <= 260
    )
    byId.set(s.id, s)
  }
  const { width = 1280, height = 720 } = board.sources[0]?.project ?? {}
  const fps = board.outputFps ?? board.sources[0]?.project.fps ?? 24
  guard(Number.isInteger(fps) && fps >= 1 && fps <= 60, 'Invalid sequence frame rate.')
  guard(
    board.outputStart === undefined ||
      (Number.isSafeInteger(board.outputStart) && Math.abs(board.outputStart) <= 1e9),
    'Invalid sequence timecode.'
  )
  let length = 0,
    seconds = 0
  const spans = board.cuts.map(c => {
    const source = byId.get(c?.id)
    guard(source, 'Missing shot reference. Relink it in the original board.')
    const { project } = source
    guard(
      Number.isInteger(c.first) &&
        Number.isInteger(c.last) &&
        c.first >= 1 &&
        c.first <= c.last &&
        c.last <= project.length,
      'Check the in and out frames for ' + source.label + '.'
    )
    guard(typeof c.note === 'string' && c.note.length <= 500)
    if (c.approval !== undefined) {
      const a = c.approval
      // Require the signature and IHDR dimensions of a 384 × 216 canvas
      // before an imported review can be displayed.
      guard(
        Number.isInteger(a?.number) &&
          a.number > 0 &&
          Number.isInteger(a.frame) &&
          a.frame > 0 &&
          a.frame <= 480 &&
          typeof a.image === 'string' &&
          a.image.length <= 465000 &&
          /^data:image\/png;base64,iVBORw0KGgoAAAANSUhEUgAAAYAAAADY[A-Za-z0-9+/]+=*$/.test(a.image),
        'Invalid approved thumbnail.'
      )
    }
    guard(
      c.poster === undefined || (Number.isInteger(c.poster) && c.poster >= c.first && c.poster <= c.last),
      'Thumbnail falls outside the cut.'
    )
    const start = length + 1
    seconds += (c.last - c.first + 1) / project.fps
    length = Math.max(start, Math.round(seconds * fps))
    return { ...c, ...source, review: readReview(c.review), start, end: length }
  })
  guard(length <= 12000 && length / fps <= 600, 'Keep the sequence within 12,000 frames and ten minutes.')
  validateFades(spans, fps)
  const stem = board.stem
  if (stem !== undefined) {
    guard(
      stem &&
        stem.track &&
        Number.isSafeInteger(stem.in) &&
        stem.in >= 0 &&
        Number.isSafeInteger(stem.count) &&
        stem.count > 0 &&
        Number.isSafeInteger(stem.start) &&
        stem.start >= 0 &&
        stem.start <= 28800000,
      'Invalid audio stem.'
    )
    validateAudio({ audio: stem.track, length: 0 })
    guard(
      stem.track.offset === 0 &&
        !stem.track.muted &&
        stem.track.gain === undefined &&
        stem.in + stem.count <= stemFrames(stem.track),
      'Stem exceeds available sound.'
    )
  }
  return { name: board.name, width, height, fps, length, spans, ...(stem && { stem }) }
}
export function position(sequence, n) {
  const span = sequence.spans.find(s => s.end >= n)
  guard(span && n >= 1, 'Frame is outside the sequence.')
  return {
    span,
    frame: Math.min(
      span.last,
      span.first + Math.floor(((n - span.start) * span.project.fps) / sequence.fps)
    )
  }
}
export function boardText(board) {
  compile(board)
  const text = JSON.stringify({
    ...board,
    sources: board.sources.map(({ id, label, project, versionId }) => ({
      id,
      label,
      ...(versionId && { versionId }),
      project: JSON.parse(serialize(project))
    }))
  })
  guard(
    new Blob([text]).size <= boardLimit,
    'A portable sequence can hold up to 96 MiB of unique projects.'
  )
  return text
}
export function parseBoard(text) {
  guard(typeof text === 'string' && new Blob([text]).size <= boardLimit)
  const data = JSON.parse(text)
  guard(data?.format === 'Celwick board 1' && Array.isArray(data.sources) && data.sources.length <= 64)
  const board = {
    format: data.format,
    name: data.name,
    ...(data.outputFps !== undefined && { outputFps: data.outputFps }),
    ...(data.outputStart !== undefined && { outputStart: data.outputStart }),
    cuts: data.cuts,
    ...(data.stem !== undefined && { stem: data.stem }),
    sources: data.sources.map(({ id, label, project, versionId }) => ({
      id,
      label,
      ...(versionId !== undefined && { versionId }),
      project: parseProject(JSON.stringify(project))
    }))
  }
  compile(board)
  return board
}

export function soundtrack(seq) {
  if (!seq.stem && !seq.spans.some(s => hasSound(s.project))) return
  const size = frameSample(seq.length + 1, seq.fps)
  guard(size <= 48000 * 120, 'For audio review, keep the sequence within two minutes or mute the reel.')
  const pcm = new Int16Array(size * 2)
  for (const span of seq.spans) {
    if (!hasSound(span.project)) continue
    const start = frameSample(span.start, seq.fps),
      stop = frameSample(span.end + 1, seq.fps)
    const from = frameSample(span.first, span.project.fps)
    const take = Math.min(stop - start, frameSample(span.last + 1, span.project.fps) - from)
    pcm.set(mixWindow(span.project, from, take, 2), start * 2)
  }
  if (seq.stem && seq.stem.start < size) {
    const { start, in: from, count, track } = seq.stem
    const data = mixWindow({ audio: track }, from, Math.min(size - start, count), 2)
    for (let i = 0; i < data.length; i++)
      pcm[2 * start + i] = Math.max(-32768, Math.min(32767, pcm[2 * start + i] + data[i]))
  }
  return pcm
}
export function reviewAudio(pcm) {
  if (!pcm) return
  const bytes = new Uint8Array(pcm.buffer)
  let encoded = ''
  if (bytes.toBase64) encoded = bytes.toBase64()
  else
    for (let i = 0; i < bytes.length; i += 24576)
      encoded += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)))
  return { name: 'Sequence mix', muted: false, markers: [], offset: 0, channels: 2, pcm: encoded }
}
