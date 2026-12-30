import { clamp, poseAt } from './model.js'
import { actorMatrix } from './cards.js'
import { branchProject } from './space19.js'
import { worldMatrix, inverse, transformPoint, parentMatrix } from './rig.js'

export function pressure(raw, curve) {
  return clamp(Math.pow(clamp(raw, 0, 1), curve) * 1.3, 0.12, 1)
}

// Smooth the captured samples, leaving endpoints in place for clean contacts.
export function stabilize(points, strength) {
  const r = Math.round(strength / 10)
  if (!r || points.length < 3) return points
  return points.map((point, i) => {
    const span = Math.min(i, points.length - 1 - i, r)
    if (!span) return point
    let x = 0,
      y = 0,
      w = 0
    for (let j = -span; j <= span; j++) {
      const k = span + 1 - Math.abs(j)
      x += points[i + j][0] * k
      y += points[i + j][1] * k
      w += k
    }
    return [Math.round((x / w) * 10) / 10, Math.round((y / w) * 10) / 10, point[2]]
  })
}
export function cameraMatrix(p, f, depth = 100, preview) {
  const { x, y, scale, angle } = preview || poseAt(p.camera, f)
  const a = (scale / 100) * Math.cos((angle * Math.PI) / 180)
  const b = (-scale / 100) * Math.sin((angle * Math.PI) / 180)
  const cx = p.width / 2 + (x * depth) / 100,
    cy = p.height / 2 + (y * depth) / 100
  const m = [a, b, -b, a, p.width / 2 - a * cx + b * cy, p.height / 2 - b * cx - a * cy]
  return p.stage?.enabled && p.stage.follow ? compose(m, actorMatrix(p, f)) : m
}
export function compose(a, b) {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    ...transformPoint(a, [b[4], b[5]])
  ]
}
export function displayMatrix(p, i, f, active, preview) {
  return compose(
    cameraMatrix(branchProject(p, i, f), f, p.layers[i].depth, preview),
    worldMatrix(p, i, f, active)
  )
}
export function dragDelta(p, i, f, delta, isCamera) {
  const parent = isCamera
    ? cameraMatrix(p, f)
    : compose(cameraMatrix(branchProject(p, i, f), f, p.layers[i].depth), parentMatrix(p, i, f))
  const [a, b, c, d] = inverse(parent)
  const sign = isCamera ? -1 : 1
  return [(a * delta[0] + c * delta[1]) * sign, (b * delta[0] + d * delta[1]) * sign]
}
export function celBounds(cel, p) {
  const width = cel?.width || p.width,
    height = cel?.height || p.height
  return {
    width,
    height,
    left: Math.floor((p.width - width) / 2),
    top: Math.floor((p.height - height) / 2)
  }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
function segment(pt, a, b) {
  const x = b[0] - a[0],
    y = b[1] - a[1]
  const t = clamp(((pt[0] - a[0]) * x + (pt[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1)
  return dist(pt, [a[0] + t * x, a[1] + t * y])
}
function strokeDistance(s, pt) {
  const a = s.points[0],
    b = s.points.at(-1)
  if (s.tool === 'rect') {
    const c = [b[0], a[1]],
      d = [a[0], b[1]]
    return Math.min(segment(pt, a, c), segment(pt, c, b), segment(pt, b, d), segment(pt, d, a))
  }
  if (s.tool === 'ellipse') {
    const x = pt[0] - (a[0] + b[0]) / 2,
      y = pt[1] - (a[1] + b[1]) / 2
    const rx = Math.abs(b[0] - a[0]) / 2,
      ry = Math.abs(b[1] - a[1]) / 2
    const angle = Math.atan2(y * rx, x * ry)
    return dist([x, y], [rx * Math.cos(angle), ry * Math.sin(angle)])
  }
  let d = dist(a, pt),
    inside = false
  for (let j = 0; j < s.points.length; j++) {
    const u = s.points[j],
      v = s.points[(j + 1) % s.points.length]
    if (j + 1 < s.points.length || s.tool === 'polygon') d = Math.min(d, segment(pt, u, v))
    if (
      s.tool === 'polygon' &&
      u[1] > pt[1] !== v[1] > pt[1] &&
      pt[0] < ((v[0] - u[0]) * (pt[1] - u[1])) / (v[1] - u[1]) + u[0]
    )
      inside = !inside
  }
  return inside ? 0 : d
}
export function hitTest(strokes, pt, tolerance, selected = -1) {
  if (strokes[selected]) {
    let min = tolerance,
      point = -1
    strokes[selected].points.forEach((q, j) => {
      const d = dist(pt, q)
      if (d <= min) {
        min = d
        point = j
      }
    })
    if (point !== -1) return { stroke: selected, point }
  }
  for (let i = strokes.length - 1; i >= 0; i--) {
    const s = strokes[i]
    if (strokeDistance(s, pt) <= tolerance + s.size / 2) return { stroke: i, point: -1 }
  }
  return null
}
export function moveStroke(stroke, point, dx, dy) {
  return {
    ...stroke,
    points: stroke.points.map(([x, y, p], i) =>
      point === -1 || point === i ? [x + dx, y + dy, p] : [x, y, p]
    )
  }
}
export function strokeOverlay(g, matrix, stroke, zoom) {
  if (!stroke) return
  const pts = stroke.points.map(p => transformPoint(matrix, p))
  g.save()
  g.strokeStyle = '#1c2438'
  g.lineWidth = 1.5 / zoom
  g.fillStyle = '#ffc061'
  const xs = pts.map(p => p[0]),
    ys = pts.map(p => p[1])
  const minX = xs.reduce((a, b) => Math.min(a, b)),
    minY = ys.reduce((a, b) => Math.min(a, b))
  const width = xs.reduce((a, b) => Math.max(a, b)) - minX,
    height = ys.reduce((a, b) => Math.max(a, b)) - minY
  g.setLineDash([5 / zoom, 3 / zoom])
  g.strokeRect(minX - 5 / zoom, minY - 5 / zoom, width + 10 / zoom, height + 10 / zoom)
  g.setLineDash([])
  let last
  for (let i = 0; i < pts.length; i++) {
    if (last && dist(last, pts[i]) < 8 / zoom && i !== pts.length - 1) continue
    const [x, y] = pts[i]
    g.beginPath()
    g.arc(x, y, 3.5 / zoom, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    last = pts[i]
  }
  g.restore()
}
