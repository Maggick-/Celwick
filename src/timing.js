import { blank, drawing, frames, heldAt } from './model.js'
import { copyCel } from './rig.js'

// Track selections use inclusive, one-based frames. Layer -1 is the camera.
export function selection(layer, track, a, b = a) {
  return { layer, track, start: Math.min(a, b), end: Math.max(a, b) }
}

export function source(project, layer) {
  return layer === -1 ? project.camera : project.layers[layer]
}

function editable(project, layer, track) {
  const row = source(project, layer)
  if (!row || !['cels', 'keys'].includes(track) || !row[track]) throw Error('Select a valid track.')
  if (row.locked) throw Error('Unlock the layer before changing timing.')
  return row
}

function inside(project, n) {
  return Number.isInteger(n) && n >= 1 && n <= project.length
}

export function holdAt(row, frame, length) {
  const start = heldAt(row.cels, frame)
  if (!start) return null
  const end = (frames(row.cels).find(n => n > frame) ?? length + 1) - 1
  return { start, end, duration: end - start + 1 }
}

// The preview and commit run identical checks. A destination may be occupied by
// another selected key because every selected key moves simultaneously.
export function planMove(project, range, delta) {
  const { layer, track, start, end } = range
  const keys = editable(project, layer, track)[track]
  if (
    start > end ||
    !inside(project, start) ||
    !inside(project, end) ||
    !inside(project, start + delta) ||
    !inside(project, end + delta)
  ) {
    throw Error('The selection would extend outside the scene.')
  }
  const starts = frames(keys).filter(n => n >= start && n <= end)
  if (!starts.length) throw Error('Select at least one drawing or motion key.')
  for (const n of starts) {
    const target = n + delta
    if ((target < start || target > end) && keys[target]) {
      throw Error('Frame ' + target + ' already contains a ' + (track === 'keys' ? 'motion key.' : 'cel.'))
    }
  }
  return { starts, destination: selection(layer, track, start + delta, end + delta) }
}

function replaceTrack(project, layer, track, data) {
  const row = { ...source(project, layer), [track]: data }
  if (layer === -1) return { ...project, camera: row }
  const layers = project.layers.slice()
  layers[layer] = row
  return { ...project, layers }
}

export function moveRange(project, range, delta) {
  const { starts, destination } = planMove(project, range, delta)
  if (!delta) return { project, destination }
  const { layer, track } = range
  const previous = source(project, layer)[track]
  const next = { ...previous }
  for (const n of starts) delete next[n]
  for (const n of starts) next[n + delta] = previous[n]
  return { project: replaceTrack(project, layer, track, next), destination }
}

// A step starts from the displayed drawing and stops on the new exposure.
// Keep all existing cels, including intentional blank stops, intact.
export function advanceCel(project, layer, frame, kind, step) {
  const row = editable(project, layer, 'cels')
  if (!inside(project, frame) || ![1, 2, 4].includes(step) || !['duplicate', 'blank'].includes(kind)) {
    throw Error('Choose a valid frame and drawing step.')
  }
  if (frame === project.length) throw Error('Already at the last frame.')
  const target = Math.min(frame + step, project.length)
  const occupied = frames(row.cels).find(n => n > frame && n <= target)
  if (occupied) throw Error('Step blocked by an existing cel at frame ' + occupied + '.')
  const base = drawing(row, frame)
  const cel = kind === 'blank' || !base ? blank() : copyCel(base)
  const cels = { ...row.cels, [target]: cel }
  return { project: replaceTrack(project, layer, 'cels', cels), frame: target }
}
