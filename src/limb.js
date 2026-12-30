import { eased } from './model.js'

const heading = ([x, y], [u, v]) => Math.atan2(v - y, u - x)
const distance = ([x, y], [u, v]) => Math.hypot(u - x, v - y)
function turn(angle) {
  return (Math.atan2(Math.sin(angle), Math.cos(angle)) * 180) / Math.PI
}

export const wrapAngle = degrees => turn((degrees * Math.PI) / 180)

export function sideOf([x, y], [u, v], [a, b]) {
  return (a - x) * (v - y) - (b - y) * (u - x) < 0 ? -1 : 1
}

export function poleSide(start, pin) {
  return pin.polePoint ? sideOf(start, pin.polePoint, [pin.x, pin.y]) : pin.pole
}

// Solve on the world-space circle intersection. Unreachable targets stop at
// the nearest reachable point. Keep wrist rotation relative to the forearm.
export function solveLimb(start, middle, end, pin, limits) {
  const to = [pin.x, pin.y]
  const a = distance(start, middle),
    b = distance(middle, end)
  if (Math.min(a, b) < 1e-7) return null
  const actual = distance(start, to)
  // Restrict the reachable annulus using the law of cosines. Flexion is
  // measured from a straight limb, independent of drawing orientation.
  function reach(angle) {
    if (angle === 0) return a + b
    if (angle === 180) return Math.abs(a - b)
    return Math.sqrt(a * a + b * b + 2 * a * b * Math.cos((angle * Math.PI) / 180))
  }
  const span = Math.max(reach(limits?.max ?? 180), Math.min(reach(limits?.min ?? 0), actual))
  const axis = actual < 1e-7 ? heading(start, middle) : heading(start, to)
  const theta =
    span < 1e-7 ? 0 : Math.acos(Math.max(-1, Math.min(1, (a * a + span * span - b * b) / (2 * a * span))))
  const first = axis + poleSide(start, pin) * theta
  const second =
    span < 1e-7
      ? first + Math.PI
      : Math.atan2(span * Math.sin(axis) - a * Math.sin(first), span * Math.cos(axis) - a * Math.cos(first))
  const upper = turn(first - heading(start, middle))
  return {
    upper,
    lower: turn(second - heading(middle, end) - (upper * Math.PI) / 180),
    error: Math.abs(actual - span)
  }
}

// A transform key need not be an IK key. Adding an unrelated translation
// or scale key inside a hold must leave the world-space contact intact.
export function pinAt(row, frame) {
  if (!row.chain) return null
  let prev, next
  for (const f in row.keys) {
    if (!row.keys[f].ik) continue
    if (+f <= frame) prev = +f
    else {
      next = +f
      break
    }
  }
  if (!prev) return null
  const a = row.keys[prev],
    pin = a.ik
  if (!pin.enabled || !next || prev === frame) return pin
  const target = row.keys[next].ik,
    t = (frame - prev) / (next - prev)
  const u = eased(a, 'x', t),
    v = eased(a, 'y', t)
  const result = { ...pin, x: pin.x + (target.x - pin.x) * u, y: pin.y + (target.y - pin.y) * v }
  if (pin.polePoint && target.polePoint) {
    result.polePoint = pin.polePoint.map((n, i) => n + (target.polePoint[i] - n) * (i ? v : u))
  }
  if (pin.angle !== undefined && target.angle !== undefined)
    result.angle = wrapAngle(pin.angle + wrapAngle(target.angle - pin.angle) * eased(a, 'angle', t))
  return result
}
