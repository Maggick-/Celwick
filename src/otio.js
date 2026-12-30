import { compile, newBoard } from './sequence.js'
import { readReview, freshReview, revise } from './review.js'

export const otioLimit = 4 * 1024 * 1024
const requireValue = (ok, message) => {
  if (!ok) throw Error(message)
}
const rational = (value, rate) => ({ OTIO_SCHEMA: 'RationalTime.1', rate, value })
const range = (first, duration, fps) => ({
  OTIO_SCHEMA: 'TimeRange.1',
  start_time: rational(first, fps),
  duration: rational(duration, fps)
})
const item = (schema, name) => ({
  OTIO_SCHEMA: schema,
  metadata: {},
  name,
  source_range: null,
  effects: [],
  markers: [],
  enabled: true
})
const caption = (s, limit) => (typeof s === 'string' ? s.trim().slice(0, limit) : '')
const basename = s => s.split(/[\\/]/).at(-1)
const stem = s =>
  s
    .replace(/\.[^.]+$/, '')
    .trim()
    .toLowerCase()

export function proxyName(source, index) {
  const clean =
    source.project.name
      .replace(/[^0-9a-zA-Z_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 56) || 'Shot'
  return 'cw-' + String(index + 1).padStart(2, '0') + '-' + clean + '.webm'
}

// Export a real single-track OTIO timeline. The metadata namespace holds
// lightweight edit context only. Proxies always use relative, safe names.
export function writeOtio(board, bundled = false) {
  const seq = compile(board)
  requireValue(seq.spans.length, 'Add at least one shot before exporting a timeline.')
  const clips = seq.spans.map(s => {
    const index = board.sources.findIndex(source => source.id === s.id)
    const source = board.sources[index]
    const { fps, length, name } = s.project
    const { number, state, comment } = s.review
    const external = {
      OTIO_SCHEMA: 'ExternalReference.1',
      metadata: { celwick: { sourceId: s.id, order: index } },
      name,
      target_url: (bundled ? 'media/' : '') + proxyName(source, index),
      available_range: range(0, length, fps),
      available_image_bounds: null
    }
    const clip = {
      ...item('Clip.2', name),
      metadata: {
        celwick: {
          note: s.note,
          number,
          state,
          comment,
          first: s.first,
          last: s.last,
          poster: s.poster,
          sourceId: s.id,
          versionId: source.versionId || source.id
        }
      },
      source_range: range(s.first - 1, s.last - s.first + 1, fps),
      media_references: { DEFAULT_MEDIA: external },
      active_media_reference_key: 'DEFAULT_MEDIA'
    }
    if (s.note)
      clip.markers.push({
        OTIO_SCHEMA: 'Marker.2',
        name: s.note,
        color: 'BLUE',
        metadata: {},
        comment: '',
        marked_range: range(s.first - 1, 1, fps)
      })
    return clip
  })
  const data = JSON.stringify(
    {
      OTIO_SCHEMA: 'Timeline.1',
      name: board.name,
      metadata: { celwick: { outputFps: seq.fps } },
      global_start_time: rational(board.outputStart ?? 0, seq.fps),
      tracks: {
        ...item('Stack.1', 'tracks'),
        children: [{ ...item('Track.1', 'Picture'), kind: 'Video', children: clips }]
      }
    },
    null,
    2
  )
  requireValue(new Blob([data]).size <= otioLimit, 'This timeline exceeds the exchange limit of 4 MiB.')
  return data
}

function seconds(t) {
  requireValue(
    t?.OTIO_SCHEMA === 'RationalTime.1' &&
      Number.isFinite(t.rate) &&
      t.rate > 0 &&
      t.rate <= 1000000 &&
      Number.isFinite(t.value) &&
      Math.abs(t.value) <= 1e12,
    'Invalid OTIO time value.'
  )
  const s = t.value / t.rate
  requireValue(Number.isFinite(s) && Math.abs(s) < 1e10, 'OTIO time outside the supported range.')
  return s
}
function times(r) {
  requireValue(r?.OTIO_SCHEMA === 'TimeRange.1', 'OTIO clip needs a source or available range.')
  const start = seconds(r.start_time),
    duration = seconds(r.duration)
  requireValue(duration > 0, 'A clip has zero or negative duration.')
  return { start, duration }
}
function plain(node) {
  requireValue(
    node?.enabled !== false && !node?.effects?.length,
    'Flatten effects and disabled clips before importing.'
  )
}

// Parse references as labels only. A separate explicit mapping resolves
// each reference to an already opened project or a user-selected file.
export function readOtio(text) {
  requireValue(
    typeof text === 'string' && new Blob([text]).size <= otioLimit,
    'Choose an OTIO file up to 4 MiB.'
  )
  const data = JSON.parse(text)
  requireValue(
    data?.OTIO_SCHEMA === 'Timeline.1' &&
      data.tracks?.OTIO_SCHEMA === 'Stack.1' &&
      Array.isArray(data.tracks.children),
    'Expected an OTIO Timeline with a track stack.'
  )
  const tracks = data.tracks.children.filter(t => !(Array.isArray(t?.children) && !t.children.length))
  const track = tracks[0]
  requireValue(
    tracks.length === 1 &&
      track?.OTIO_SCHEMA === 'Track.1' &&
      track.kind === 'Video' &&
      Array.isArray(track.children),
    'Import one straight-cut Video track. Remove other tracks first.'
  )
  requireValue(
    !data.tracks.source_range && !track.source_range,
    'Flatten stack or track trims before importing.'
  )
  requireValue(
    track.children.length > 0 && track.children.length <= 64,
    'Choose a timeline with 1–64 cuts.'
  )
  plain(data.tracks)
  plain(track)
  const references = new Map()
  const cuts = track.children.map((clip, i) => {
    requireValue(
      ['Clip.1', 'Clip.2'].includes(clip?.OTIO_SCHEMA),
      'Only straight cuts are supported. Remove gaps, transitions and nested sequences.'
    )
    plain(clip)
    const ref =
      clip.OTIO_SCHEMA === 'Clip.1'
        ? clip.media_reference
        : clip.media_references?.[clip.active_media_reference_key ?? 'DEFAULT_MEDIA']
    requireValue(
      !ref || ['MissingReference.1', 'ExternalReference.1'].includes(ref.OTIO_SCHEMA),
      'Choose external or missing media references.'
    )
    const url = typeof ref?.target_url === 'string' ? ref.target_url : ''
    const label = caption(basename(url), 260) || caption(clip.name, 80) || 'Shot ' + (i + 1)
    // Missing media references do not provide enough identity to deduplicate.
    const key = url || '#missing-' + i
    const available = ref?.available_range ? times(ref.available_range) : null
    const timing = times(clip.source_range ?? ref?.available_range)
    const offset = timing.start - (available?.start ?? 0)
    const end = offset + timing.duration
    requireValue(
      offset >= -1e-6 && (!available || end <= available.duration + 1e-6),
      'The edit exceeds the available range for ' + label + '.'
    )
    const metadata = ref?.metadata?.celwick
    const id = caption(metadata?.sourceId, 80)
    if (!references.has(key))
      references.set(key, {
        key,
        label,
        id,
        order: Number.isInteger(metadata?.order) ? metadata.order : references.size,
        end: 0,
        uses: 0
      })
    const source = references.get(key)
    source.end = Math.max(source.end, end)
    source.uses++
    const saved = clip.metadata?.celwick
    const note = typeof saved?.note === 'string' ? saved.note : clip.markers?.[0]?.name
    const review =
      saved?.number === undefined
        ? freshReview()
        : readReview({ number: saved.number, state: saved.state, comment: saved.comment, history: [] })
    return { key, offset, end, review, note: typeof note === 'string' ? note.slice(0, 500) : '', saved }
  })
  const fps = data.global_start_time?.rate ?? data.metadata?.celwick?.outputFps
  if (data.global_start_time) seconds(data.global_start_time)
  const start = data.global_start_time?.value ?? 0
  requireValue(Number.isSafeInteger(start) && Math.abs(start) <= 1e9, 'Use a whole-frame OTIO start value.')
  if (fps !== undefined)
    requireValue(
      Number.isInteger(fps) && fps > 0 && fps <= 60,
      'Use a whole-number timeline rate from 1 to 60 fps.'
    )
  return {
    name: caption(data.name, 80) || 'Imported edit',
    fps,
    start,
    cuts,
    refs: [...references.values()].sort((a, b) => a.order - b.order)
  }
}

export function suggestions(plan, sources) {
  return plan.refs.map(ref => {
    if (ref.id) return sources.find(s => s.id === ref.id)
    const matches = sources.filter(
      s => stem(s.label) === stem(ref.label) || stem(s.project.name) === stem(ref.label)
    )
    return matches.length === 1 ? matches[0] : undefined
  })
}

export function conform(plan, mapping) {
  const links = new Map()
  const sources = []
  for (const [index, ref] of plan.refs.entries()) {
    const source = mapping[index]
    requireValue(source, 'Relink ' + ref.label + ' to a Celwick project first.')
    requireValue(
      Math.round(ref.end * source.project.fps) <= source.project.length,
      'Replacement is too short for ' + ref.label + '.'
    )
    if (!sources.some(s => s.id === source.id)) sources.push(source)
    links.set(ref.key, source)
  }
  const cuts = plan.cuts.map(c => {
    const source = links.get(c.key)
    const first = 1 + Math.round(c.offset * source.project.fps),
      last = Math.round(c.end * source.project.fps)
    requireValue(last >= first, 'Clip is shorter than one frame at the chosen project rate.')
    const cut = { id: source.id, first, last, note: c.note, review: c.review }
    const s = c.saved
    if (Number.isInteger(s?.poster) && s.poster >= first && s.poster <= last) cut.poster = s.poster
    if (
      s?.number !== undefined &&
      (s.first !== first ||
        s.last !== last ||
        s.sourceId !== source.id ||
        s.versionId !== (source.versionId || source.id))
    ) {
      const old = { ...cut, first: s.first, last: s.last }
      const known =
        Number.isInteger(s.first) &&
        Number.isInteger(s.last) &&
        s.first >= 1 &&
        s.last >= s.first &&
        s.last <= 480
      return { ...cut, review: revise(known ? old : cut, 'Editor revised').review }
    }
    return cut
  })
  const board = {
    ...newBoard(),
    name: plan.name,
    sources,
    cuts,
    ...(plan.fps && { outputFps: plan.fps }),
    ...(plan.start && { outputStart: plan.start })
  }
  compile(board)
  return board
}
