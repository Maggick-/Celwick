import { blank, clamp, drawing, frames, hasArt, heldAt, parseProject, serialize } from './model.js'
import { copyCel, linkCount } from './rig.js'

export const roles = { key: 'Key', breakdown: 'Breakdown', extreme: 'Extreme', contact: 'Contact' }
const check = (ok, reason) => {
  if (!ok) throw Error(reason)
}
const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
export function validateMarks(row, length) {
  if (row.marks === undefined) return
  const ok =
    row.marks &&
    typeof row.marks === 'object' &&
    !Array.isArray(row.marks) &&
    Object.entries(row.marks).every(
      ([k, m]) =>
        int(+k, 1, length) &&
        String(+k) === k &&
        m &&
        typeof m.role === 'string' &&
        (!m.role || Object.hasOwn(roles, m.role)) &&
        typeof m.note === 'string' &&
        m.note.length <= 80
    )
  check(ok, 'Invalid pose marks.')
}

function replace(p, index, row) {
  const layers = p.layers.slice()
  layers[index] = row
  return { ...p, layers }
}
export function markPose(p, index, frame, role, note = '') {
  const row = p.layers[index]
  check(row && !row.locked && int(frame, 1, p.length), 'Select an unlocked drawing layer.')
  const n = heldAt(row.cels, frame) ?? frame
  const marks = { ...row.marks }
  if (!role && !note.trim()) delete marks[n]
  else marks[n] = { role, note: note.trim() }
  const result = { ...row, marks }
  validateMarks(result, p.length)
  return replace(p, index, result)
}

export function relocateMarks(marks, starts, map) {
  const next = { ...marks }
  for (const n of starts) delete next[n]
  for (const n of starts)
    if (marks[n]) {
      const dest = map(n)
      check(!next[dest], 'A mark already exists at frame ' + dest + '.')
      next[dest] = marks[n]
    }
  return next
}

function retimeContact(c, map) {
  const result = { ...c, first: map(c.first), last: map(c.last) }
  if (c.handoff) {
    const first = map(c.handoff.first)
    result.handoff = { ...c.handoff, first, last: Math.max(first + 1, map(c.handoff.last)) }
  }
  return result
}
function stretch(row, o) {
  const { start, end, duration, keys, contacts, marks } = o
  check(int(duration, 1, 480), 'Enter a new duration in frames.')
  const final = start + duration - 1
  check(final <= 480, 'The stretch would pass frame 480.')
  const map = n =>
    n < start || n > end ? n : start + Math.round(((n - start) * (duration - 1)) / Math.max(1, end - start))
  const out = { ...row }
  let count = 0
  const selectedTracks = keys ? ['cels', 'keys'] : ['cels']
  if (keys && row.opacityKeys) selectedTracks.push('opacityKeys')
  for (const track of selectedTracks) {
    const old = row[track],
      next = { ...old }
    const selected = frames(old).filter(n => n >= start && n <= end)
    for (const n of frames(old)) {
      if (n > end && n <= final)
        throw Error(
          row.name +
            ' · ' +
            track +
            ' collision at ' +
            n +
            '. Move the following exposure or choose a shorter range.'
        )
    }
    for (const n of selected) delete next[n]
    for (const n of selected) {
      const dest = map(n)
      check(!next[dest], row.name + ' · ' + track + ' merge at ' + dest + '. Choose a longer duration.')
      next[dest] = old[n]
      count++
    }
    out[track] = next
  }
  if (marks && row.marks)
    out.marks = relocateMarks(
      row.marks,
      frames(row.marks).filter(n => n >= start && n <= end),
      map
    )
  if (contacts && row.chain?.contacts) {
    let last = 0
    const ranges = row.chain.contacts.map(c => {
      const next = retimeContact(c, map)
      check(
        next.first > last && next.last >= next.first,
        'Contact ranges would overlap or reverse. Use a wider range.'
      )
      last = next.last
      return next
    })
    out.chain = { ...row.chain, contacts: ranges }
  }
  return { row: out, count, final }
}

function cycle(row, o) {
  const { start, end, dest, repeats, linked, mode } = o
  check(
    ['forward', 'reverse', 'swing'].includes(mode) && int(dest, 1, 480) && int(repeats, 1, 480),
    'Choose a cycle direction, count and destination.'
  )
  const indices = Array.from({ length: end - start + 1 }, (_, i) => start + i)
  if (mode === 'reverse') indices.reverse()
  if (mode === 'swing') indices.push(...indices.slice(1, -1).reverse())
  const final = dest + repeats * indices.length - 1
  check(final <= 480, 'This cycle would extend past frame 480.')
  const cels = { ...row.cels },
    marks = { ...row.marks }
  const conflict = frames(cels).find(n => n >= dest && n <= final)
  check(!conflict, row.name + ' · Drawing at ' + conflict + ' blocks the paste. Choose empty frames.')
  let prev,
    count = 0
  for (let n = dest; n <= final; n++) {
    const i = (n - dest) % indices.length
    const f = heldAt(row.cels, indices[i])
    if (!i || prev !== f) {
      check(!marks[n], 'An existing pose mark blocks frame ' + n + '.')
      const cel = row.cels[f]
      cels[n] = !cel ? blank() : linked ? cel : copyCel(cel)
      if (row.marks?.[f]) marks[n] = row.marks[f]
      count++
    }
    prev = f
  }
  return { row: { ...row, cels, marks }, count, final }
}

function correct(row, o) {
  const { start, end, focus, dx, dy, stroke, fade, detach } = o
  check(
    int(focus, start, end) &&
      Number.isFinite(dx) &&
      Number.isFinite(dy) &&
      Math.max(Math.abs(dx), Math.abs(dy)) <= 5000,
    'Choose a center frame within the range and offsets up to 5000 pixels.'
  )
  const cels = { ...row.cels }
  let count = 0,
    shared = 0
  const center = heldAt(row.cels, focus) ?? focus
  for (const n of frames(row.cels)) {
    if (n < start || n > end) continue
    const cel = cels[n]
    if (!cel.strokes.length || (stroke >= 0 && !cel.strokes[stroke])) continue
    const factor = fade
      ? 1 - Math.abs(n - center) / Math.max(1, (n < center ? center - start : end - center) + 1)
      : 1
    const linked = cel.name || linkCount(row, cel) > 1
    if (linked) shared++
    const strokes = cel.strokes.map((s, i) =>
      stroke >= 0 && i !== stroke
        ? s
        : { ...s, points: s.points.map(([x, y, p]) => [x + dx * factor, y + dy * factor, p]) }
    )
    cels[n] = { ...(linked ? copyCel(cel) : cel), strokes }
    count++
  }
  check(
    !shared || detach,
    shared + ' library or shared exposures. Enable independent copies before editing.'
  )
  return { row: { ...row, cels }, count, shared }
}

// Preview and Apply share the same calculation. No partial updates on collision.
export function retake(p, layers, options) {
  const o = options
  check(
    int(o.start, 1, p.length) && int(o.end, o.start, p.length),
    'Choose an inclusive range inside the shot.'
  )
  check(
    Array.isArray(layers) && layers.length > 0 && new Set(layers).size === layers.length,
    'Select one or more layers.'
  )
  const operations = { cycle, stretch, correct }
  check(Object.hasOwn(operations, o.action), 'Choose a timing operation.')
  const op = operations[o.action]
  let result = p,
    count = 0,
    shared = 0,
    final = o.end
  for (const index of layers) {
    const row = p.layers[index]
    check(row && !row.locked, 'Unlock ' + (row?.name || 'this track') + ' or remove it from the selection.')
    const changed = op(row, o)
    final = changed.final ?? o.end
    for (const frame of row.cuePins || []) {
      check(
        drawing(row, frame) === drawing(changed.row, frame) && row.cels[frame] === changed.row.cels[frame],
        row.name + ' · Pinned dialogue at ' + frame + '.'
      )
    }
    result = replace(result, index, changed.row)
    count += changed.count
    shared += changed.shared || 0
    if (changed.final > result.length) result.length = changed.final
  }
  check(
    count ||
      (o.action === 'stretch' && o.contacts && layers.some(i => p.layers[i].chain?.contacts?.length)),
    'No matching drawing starts in this range.'
  )
  parseProject(serialize(result))
  return { project: result, count, shared, final }
}

export function sheetPages(p) {
  const cols = p.layers.map(row => {
    const first = new Map()
    const entries = []
    for (let n = 1; n <= p.length; n++) {
      const cel = row.cels[n]
      if (cel && !first.has(cel.id)) first.set(cel.id, n)
      const mark = row.marks?.[n]
      entries[n] = {
        cel: cel ? (hasArt(cel) ? String(first.get(cel.id)) : '○') : first.size ? '│' : '',
        name: cel?.name || '',
        key: !!row.keys[n],
        role: roles[mark?.role],
        note: mark?.note
      }
    }
    return { name: row.name, entries }
  })
  const pages = []
  const markers = new Set([...(p.audio?.markers || []), ...(p.audio2?.markers || [])])
  const height = clamp(p.fps, 12, 48)
  for (let start = 1; start <= p.length; start += height) {
    for (let i = 0; i < cols.length; i += 5) {
      const group = cols.slice(i, i + 5)
      const lines = []
      for (let n = start; n <= Math.min(p.length, start + height - 1); n++) {
        const cells = group.map(col => col.entries[n])
        lines.push({
          frame: n,
          marker: markers.has(n),
          camera: !!p.camera.keys[n],
          cells,
          notes: cells.flatMap((cell, j) => (cell.note ? [i + j + 1 + ' · ' + cell.note] : []))
        })
      }
      pages.push({ start, index: i, cols: group, lines })
    }
  }
  return pages
}
