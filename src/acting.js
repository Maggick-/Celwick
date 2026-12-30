import { wrapAngle } from './limb.js'

const insist = (value, message) => {
  if (!value) throw Error(message)
}
const range = (n, a, b) => Number.isFinite(n) && n >= a && n <= b
const percent = n => range(n, 0, 100)
export function validateGaze(gaze) {
  insist(
    ['turn', 'eyes'].includes(gaze?.mode) &&
      typeof gaze.target === 'string' &&
      range(gaze.axis, -180, 180) &&
      range(gaze.limit, 0, 180) &&
      percent(gaze.weight) &&
      range(gaze.radius, 0, 20000) &&
      Number.isInteger(gaze.lag) &&
      range(gaze.lag, 0, 24),
    'Set a valid gaze target, turn, strength, pupil travel and delay.'
  )
}

// The target is in parent space, measured from the layer's animated pivot.
// Local turn follows the shortest correction from the artist's authored angle.
// Pupil offsets are independent so the eyes can lead a head by several frames.
export function followPose(gaze, pose, dx, dy) {
  const d = Math.hypot(dx, dy)
  if (d < 1e-8 || !gaze.weight) return pose
  const influence = gaze.weight / 100
  if (gaze.mode === 'eyes') {
    const distance = (Math.min(gaze.radius, d) * influence) / d
    return { ...pose, x: pose.x + dx * distance, y: pose.y + dy * distance }
  }
  const desired = (Math.atan2(dy, dx) * 180) / Math.PI - gaze.axis
  const angleDelta = wrapAngle(desired - pose.angle)
  return {
    ...pose,
    angle: pose.angle + influence * Math.max(-gaze.limit, Math.min(gaze.limit, angleDelta))
  }
}

export const controllerSize = mode => (mode === 'grid' ? 9 : mode === 'three' ? 3 : 2)
export function validateController(row, c = row.controller) {
  const names = new Set(row.poseBook?.map(p => p.name))
  insist(
    ['grid', 'three', 'pair'].includes(c?.mode) &&
      Array.isArray(c.poses) &&
      c.poses.length === controllerSize(c.mode) &&
      c.poses.every(n => names.has(n)) &&
      percent(c.x) &&
      percent(c.y) &&
      range(c.threshold, 1, 99) &&
      typeof c.drawings === 'boolean',
    'Choose saved poses, a drawing switch between 1 and 99%, and a valid control position.'
  )
}

// Blend neighboring poses only. An angular channel crosses the ±180 seam by
// the short route. Discrete channels (including the drawing) switch per axis.
function pair(a, b, t, threshold) {
  if (t <= 0) return a
  if (t >= 1) return b
  const discrete = t * 100 < threshold ? a : b
  const out = { ...discrete }
  function interpolate(a, b, o) {
    for (const k of ['x', 'y', 'scale']) {
      if (a[k] !== undefined && b[k] !== undefined) o[k] = a[k] + (b[k] - a[k]) * t
    }
    if (a.angle !== undefined && b.angle !== undefined) o.angle = a.angle + wrapAngle(b.angle - a.angle) * t
  }
  interpolate(a, b, out)
  if (a.ik && b.ik) {
    out.ik = { ...discrete.ik }
    interpolate(a.ik, b.ik, out.ik)
    if (out.ik.angle !== undefined) out.ik.angle = wrapAngle(out.ik.angle)
    if (a.ik.polePoint && b.ik.polePoint)
      out.ik.polePoint = a.ik.polePoint.map((v, i) => v + (b.ik.polePoint[i] - v) * t)
  }
  if (Math.abs(out.angle) > 3600) out.angle = wrapAngle(out.angle)
  return out
}
export function blendedParts(row, c) {
  validateController(row, c)
  const columns = c.mode === 'pair' ? 2 : 3,
    rows = c.mode === 'grid' ? 3 : 1
  const xx = (c.x * (columns - 1)) / 100,
    yy = (c.y * (rows - 1)) / 100
  const x = Math.min(columns - 2, Math.floor(xx)),
    y = Math.min(Math.max(rows - 2, 0), Math.floor(yy))
  const tx = xx - x,
    ty = yy - y
  const cells = c.poses.map(n => row.poseBook.find(item => item.name === n))
  const at = (i, j) => cells[j * columns + i]
  const names = cells[0].parts.map(part => part.id)
  insist(
    cells.every(
      item => item.parts.length === names.length && item.parts.every(part => names.includes(part.id))
    ),
    'These poses contain different branches. Save matching poses again.'
  )
  return names.map(id => {
    const point = (i, j) => at(i, j).parts.find(part => part.id === id)
    const horizontal = j => {
      const a = point(x, j),
        b = point(x + 1, j)
      return { ...(tx * 100 < c.threshold ? a : b), pose: pair(a.pose, b.pose, tx, c.threshold) }
    }
    const a = horizontal(y)
    if (rows === 1) return a
    const b = horizontal(y + 1)
    return { ...(ty * 100 < c.threshold ? a : b), pose: pair(a.pose, b.pose, ty, c.threshold) }
  })
}
