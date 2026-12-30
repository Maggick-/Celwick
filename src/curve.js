import { clamp, defaultCurve, poseAt } from './model.js'
import { pivotWorld } from './character.js'
import { transformPoint } from './rig.js'
import { cameraMatrix } from './drawing.js'
import { branchProject } from './space19.js'

export function timingPatch(pose, channel, patch) {
  if (!channel) return patch
  const channels = { ...pose.channels }
  if (patch.ease === 'shared') delete channels[channel]
  else channels[channel] = { ...channels[channel], ...patch }
  return { channels }
}

// World view uses the playhead's camera for every point. Screen view
// follows each frame's camera, including depth and zoom.
const pathCache = new WeakMap()
export function pathPoints(p, index, frame, camera, screen) {
  const row = camera ? p.camera : p.layers[index]
  let record = pathCache.get(p)
  if (record?.row !== row) {
    const sampled = Array.from({ length: p.length }, (_, n) => {
      if (!camera) return pivotWorld(p, index, n + 1)
      const { x, y } = poseAt(p.camera, n + 1)
      return [x + p.width / 2, y + p.height / 2]
    })
    record = { row, sampled }
    pathCache.set(p, record)
  }
  if (screen && !camera) {
    record.screen ??= record.sampled.map((pt, n) =>
      transformPoint(cameraMatrix(branchProject(p, index, n + 1), n + 1, row.depth), pt)
    )
    return record.screen
  }
  const view = cameraMatrix(camera ? p : branchProject(p, index, frame), frame, camera ? 100 : row.depth)
  return record.sampled.map(pt => transformPoint(view, pt))
}

export function motionPath(g, p, index, frame, zoom, camera, screen, radius = 0) {
  const row = camera ? p.camera : p.layers[index]
  const points = pathPoints(p, index, frame, camera, screen)
  g.save()
  g.beginPath()
  const first = radius ? Math.max(1, frame - radius) : 1,
    last = radius ? Math.min(p.length, frame + radius) : p.length
  points.slice(first - 1, last).forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.strokeStyle = '#192137'
  g.lineWidth = 3 / zoom
  g.stroke()
  g.strokeStyle = '#ffcd72'
  g.lineWidth = 1.5 / zoom
  g.stroke()
  g.strokeStyle = '#192137'
  function marker(f) {
    const [x, y] = points[f - 1],
      selected = f === frame,
      key = !!row.keys[f]
    g.fillStyle = selected ? '#fff' : key ? '#ffcd72' : '#81ece2'
    g.beginPath()
    g.arc(x, y, (selected ? 5 : key ? 3.8 : 2.1) / zoom, 0, 2 * Math.PI)
    g.fill()
    g.stroke()
  }
  for (let f = first; f <= last; f++) if (f !== frame && !row.keys[f]) marker(f)
  for (const f of Object.keys(row.keys)) if (+f >= first && +f <= last) marker(+f)
  marker(frame)
  g.restore()
}

// The graph is the outgoing time remap of a single camera or layer motion key.
export function curveEditor(canvas, onCommit) {
  const g = canvas.getContext('2d')
  const x = v => 20 + v * 440,
    y = v => 191 - v * 172
  let controls,
    handle = 0,
    editing = -1
  function draw(curve = defaultCurve) {
    controls = [...curve]
    g.clearRect(0, 0, 480, 210)
    g.lineWidth = 1.5
    g.strokeStyle = '#3e414c'
    g.beginPath()
    for (let i = 0; i <= 4; i++) {
      g.moveTo(x(i / 4), y(0))
      g.lineTo(x(i / 4), y(1))
      g.moveTo(x(0), y(i / 4))
      g.lineTo(x(1), y(i / 4))
    }
    g.stroke()
    const [a, b, c, d] = controls
    g.strokeStyle = '#9299a9'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(x(0), y(0))
    g.lineTo(x(a), y(b))
    g.moveTo(x(1), y(1))
    g.lineTo(x(c), y(d))
    g.stroke()
    g.beginPath()
    g.moveTo(x(0), y(0))
    g.bezierCurveTo(x(a), y(b), x(c), y(d), x(1), y(1))
    g.lineWidth = 4
    g.strokeStyle = '#ffc061'
    g.stroke()
    for (const i of [0, 2]) {
      const u = controls[i],
        v = controls[i + 1]
      g.beginPath()
      g.arc(x(u), y(v), 10, 0, Math.PI * 2)
      g.fillStyle = handle === i && document.activeElement === canvas ? '#ffc061' : '#edf1ff'
      g.fill()
      g.stroke()
    }
  }
  function pos(e) {
    const b = canvas.getBoundingClientRect()
    return [((e.clientX - b.left) * 480) / b.width, ((e.clientY - b.top) * 210) / b.height]
  }
  function drag(e) {
    if (editing < 0) return
    const [u, v] = pos(e)
    controls[editing] = clamp((u - 20) / 440, 0, 1)
    controls[editing + 1] = clamp((191 - v) / 172, 0, 1)
    draw(controls)
  }
  canvas.onpointerdown = e => {
    const [u, v] = pos(e)
    const dist = i => Math.hypot(u - x(controls[i]), v - y(controls[i + 1]))
    editing = handle = dist(0) < dist(2) ? 0 : 2
    canvas.setPointerCapture(e.pointerId)
    drag(e)
  }
  canvas.onpointermove = drag
  canvas.onpointerup = () => {
    if (editing !== -1) onCommit(controls)
    editing = -1
  }
  canvas.onpointercancel = () => (editing = -1)
  canvas.onfocus = canvas.onblur = () => draw(controls)
  canvas.onkeydown = e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (!['1', '2', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === '1' || e.key === '2') {
      handle = e.key === '1' ? 0 : 2
      draw(controls)
      return
    }
    const slot = handle + Number(['ArrowUp', 'ArrowDown'].includes(e.key))
    const direction = ['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1
    const next = [...controls]
    next[slot] = clamp(next[slot] + direction * (e.shiftKey ? 0.1 : 0.01), 0, 1)
    onCommit(next)
  }
  return draw
}
