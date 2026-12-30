import { compile, newBoard } from './sequence.js'
import { readReview, freshReview, revise } from './review.js'
import { stemFrames } from './cuts.js'
import { frameSample } from './audio.js'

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

function audioTrack(seq, path) {
  const { track, in: from, start, count } = seq.stem
  const size = Math.min(count, frameSample(seq.length + 1, seq.fps) - start)
  requireValue(size > 0, 'Move the dialogue stem inside the sequence before exporting.')
  const children = []
  if (start) children.push({ ...item('Gap.1', 'Lead-in'), source_range: range(0, start, 48000) })
  children.push({
    ...item('Clip.2', track.name),
    source_range: range(from, size, 48000),
    media_references: {
      DEFAULT_MEDIA: {
        OTIO_SCHEMA: 'ExternalReference.1',
        name: track.name,
        metadata: {},
        target_url: path,
        available_range: range(0, stemFrames(track), 48000),
        available_image_bounds: null
      }
    },
    active_media_reference_key: 'DEFAULT_MEDIA'
  })
  return { ...item('Track.1', 'Dialogue'), kind: 'Audio', children }
}
export const stemName = 'cw-dialogue.wav'

// Export a picture track and an optional sample-accurate WAV. The metadata namespace holds
// lightweight edit context only. Proxies always use relative, safe names.
export function writeOtio(board, bundled = false, names = {}) {
  const seq = compile(board)
  requireValue(seq.spans.length, 'Add at least one shot before exporting a timeline.')
  const clips = seq.spans.map((s, cutIndex) => {
    const index = board.sources.findIndex(source => source.id === s.id)
    const source = board.sources[index]
    const { fps, length, name } = s.project
    const { number, state, comment } = s.review
    const external = {
      OTIO_SCHEMA: 'ExternalReference.1',
      metadata: { celwick: { sourceId: s.id, order: index } },
      name,
      target_url: (bundled ? 'media/' : '') + (names[index] || proxyName(source, index)),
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
          dissolve: s.dissolve,
          incoming: seq.spans[cutIndex - 1]?.dissolve,
          cutIndex,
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
  const edit = []
  clips.forEach((clip, i) => {
    edit.push(clip)
    const t = seq.spans[i].dissolve
    if (t)
      edit.push({
        OTIO_SCHEMA: 'Transition.1',
        name: 'Cross dissolve',
        metadata: {},
        transition_type: 'SMPTE_Dissolve',
        in_offset: rational(t.before, seq.fps),
        out_offset: rational(t.after, seq.fps)
      })
  })
  const children = [{ ...item('Track.1', 'Picture'), kind: 'Video', children: edit }]
  if (seq.stem) children.push(audioTrack(seq, (bundled ? 'media/' : '') + (names.stem || stemName)))
  const data = JSON.stringify(
    {
      OTIO_SCHEMA: 'Timeline.1',
      name: board.name,
      metadata: { celwick: { outputFps: seq.fps } },
      global_start_time: rational(board.outputStart ?? 0, seq.fps),
      tracks: {
        ...item('Stack.1', 'tracks'),
        children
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

function readStem(track) {
  plain(track)
  requireValue(
    !track.source_range && Array.isArray(track.children) && track.children.length <= 3,
    'Remove audio track trims and simplify to one WAV.'
  )
  let start = 0,
    audio
  for (const clip of track.children) {
    plain(clip)
    if (clip.OTIO_SCHEMA === 'Gap.1') {
      if (!audio) start += Math.round(times(clip.source_range).duration * 48000)
      continue
    }
    requireValue(
      !audio && ['Clip.1', 'Clip.2'].includes(clip.OTIO_SCHEMA),
      'Use one audio clip with optional leading or trailing silence.'
    )
    const ref =
      clip.OTIO_SCHEMA === 'Clip.1'
        ? clip.media_reference
        : clip.media_references?.[clip.active_media_reference_key ?? 'DEFAULT_MEDIA']
    requireValue(
      ref?.OTIO_SCHEMA === 'ExternalReference.1' && typeof ref.target_url === 'string',
      'Choose an external WAV reference.'
    )
    const available = ref.available_range ? times(ref.available_range) : null
    const take = times(clip.source_range ?? ref.available_range)
    const from = Math.round((take.start - (available?.start || 0)) * 48000)
    const count = Math.round(take.duration * 48000)
    requireValue(
      from >= 0 && count > 0 && (!available || from + count <= Math.round(available.duration * 48000)),
      'Audio exceeds its available range.'
    )
    audio = {
      start,
      in: from,
      count,
      url: ref.target_url,
      label: caption(basename(ref.target_url), 260) || 'Dialogue',
      name: caption(clip.name, 80)
    }
  }
  requireValue(audio, 'Add a WAV clip or remove the empty audio track.')
  return audio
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
  const track = tracks.find(t => t?.kind === 'Video')
  const sound = tracks.find(t => t?.kind === 'Audio')
  requireValue(
    tracks.length === (sound ? 2 : 1) &&
      (!sound || sound.OTIO_SCHEMA === 'Track.1') &&
      track?.OTIO_SCHEMA === 'Track.1' &&
      track.kind === 'Video' &&
      Array.isArray(track.children),
    'Use one Video track and optionally one Audio track.'
  )
  requireValue(
    !data.tracks.source_range && !track.source_range,
    'Flatten stack or track trims before importing.'
  )
  requireValue(
    track.children.length > 0 && track.children.length <= 127,
    'Choose a timeline with 1–64 cuts.'
  )
  plain(data.tracks)
  plain(track)
  const references = new Map()
  const clips = []
  const fades = new Map()
  const rate = data.global_start_time?.rate ?? data.metadata?.celwick?.outputFps
  for (const clip of track.children) {
    if (clip?.OTIO_SCHEMA === 'Transition.1') {
      requireValue(
        clips.length && !fades.has(clips.length - 1) && clip.transition_type === 'SMPTE_Dissolve',
        'Only straight cuts and SMPTE dissolves between shots are supported.'
      )
      const convert = value => {
        const f = seconds(value) * (rate ?? clip.in_offset?.rate)
        requireValue(
          Number.isFinite(f) && f >= 0 && Math.abs(f - Math.round(f)) < 1e-5,
          'Choose whole-frame dissolve offsets.'
        )
        return Math.round(f)
      }
      fades.set(clips.length - 1, { before: convert(clip.in_offset), after: convert(clip.out_offset) })
    } else clips.push(clip)
  }
  requireValue(
    clips.length <= 64 && !fades.has(clips.length - 1),
    'Use at most 64 shots. Place transitions between two shots.'
  )
  const cuts = clips.map((clip, i) => {
    requireValue(
      ['Clip.1', 'Clip.2'].includes(clip?.OTIO_SCHEMA),
      'Only straight cuts and dissolves are supported. Remove gaps and nested sequences.'
    )
    plain(clip)
    const ref =
      clip.OTIO_SCHEMA === 'Clip.1'
        ? clip.media_reference
        : clip.media_references?.[clip.active_media_reference_key ?? 'DEFAULT_MEDIA']
    requireValue(
      !ref ||
        ['MissingReference.1', 'ExternalReference.1', 'ImageSequenceReference.1'].includes(ref.OTIO_SCHEMA),
      'Choose external, numbered image or missing media references.'
    )
    const sequence = ref?.OTIO_SCHEMA === 'ImageSequenceReference.1'
    if (sequence)
      requireValue(
        ref.frame_step === 1 &&
          Number.isInteger(ref.start_frame) &&
          typeof ref.target_url_base === 'string' &&
          typeof ref.name_prefix === 'string' &&
          typeof ref.name_suffix === 'string' &&
          Number.isFinite(ref.rate) &&
          ref.rate > 0 &&
          Number.isInteger(ref.frame_zero_padding) &&
          ref.frame_zero_padding >= 0 &&
          ref.frame_zero_padding <= 12,
        'Choose a contiguous, numbered image sequence.'
      )
    const url = sequence
      ? ref.target_url_base +
        ref.name_prefix +
        String(ref.start_frame).padStart(ref.frame_zero_padding, '0') +
        ref.name_suffix
      : typeof ref?.target_url === 'string'
        ? ref.target_url
        : ''
    const label = caption(basename(url), 260) || caption(clip.name, 80) || 'Shot ' + (i + 1)
    // Missing media references do not provide enough identity to deduplicate.
    const key = url || '#missing-' + i
    const available = ref?.available_range ? times(ref.available_range) : null
    const timing = times(clip.source_range ?? ref?.available_range)
    const trim = timing.start - (available?.start ?? 0)
    const origin = sequence ? (ref.metadata?.celwick?.sourceOffset ?? 0) : 0
    requireValue(Number.isInteger(origin) && origin >= 0 && origin < 480, 'Invalid sequence source offset.')
    const offset = trim + (sequence ? origin / ref.rate : 0)
    const end = offset + timing.duration
    requireValue(
      trim >= -1e-6 && (!available || trim + timing.duration <= available.duration + 1e-6),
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
    return {
      key,
      offset,
      end,
      review,
      note: typeof note === 'string' ? note.slice(0, 500) : '',
      saved,
      dissolve: fades.get(i)
    }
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
    ...(sound && { audio: readStem(sound) }),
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

export function conform(plan, mapping, audio = plan.audio?.track, original) {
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
  const cuts = plan.cuts.map((c, i) => {
    const source = links.get(c.key)
    const first = 1 + Math.round(c.offset * source.project.fps),
      last = Math.round(c.end * source.project.fps)
    requireValue(last >= first, 'Clip is shorter than one frame at the chosen project rate.')
    const cut = { id: source.id, first, last, note: c.note, review: c.review }
    if (c.dissolve) cut.dissolve = c.dissolve
    const s = c.saved
    const previous = Number.isInteger(s?.cutIndex) ? original?.cuts[s.cutIndex] : undefined
    if (
      previous &&
      previous.id === source.id &&
      previous.first === s.first &&
      previous.last === s.last &&
      previous.review?.number === s.number
    ) {
      if (previous.approval) cut.approval = previous.approval
      cut.review = { ...c.review, history: previous.review.history }
    }
    if (Number.isInteger(s?.poster) && s.poster >= first && s.poster <= last) cut.poster = s.poster
    if (
      s?.number !== undefined &&
      (s.first !== first ||
        s.last !== last ||
        s.dissolve?.before !== c.dissolve?.before ||
        s.dissolve?.after !== c.dissolve?.after ||
        s.incoming?.before !== plan.cuts[i - 1]?.dissolve?.before ||
        s.incoming?.after !== plan.cuts[i - 1]?.dissolve?.after ||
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
  if (plan.audio) {
    requireValue(audio, 'Locate the WAV for ' + plan.audio.label + '.')
    const { start, in: from, count } = plan.audio
    board.stem = { start, in: from, count, track: audio }
  }
  compile(board)
  return board
}
