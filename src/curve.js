import { clamp, defaultCurve } from './model.js'

// The graph is the outgoing time remap of a single camera or layer motion key.
export function curveEditor(canvas, onCommit) {
  const g = canvas.getContext('2d')
  const x = v => 20 + v * 440,
    y = v => 191 - v * 172
  let controls,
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
    for (const [u, v] of [
      [a, b],
      [c, d]
    ]) {
      g.beginPath()
      g.arc(x(u), y(v), 10, 0, Math.PI * 2)
      g.fillStyle = '#edf1ff'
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
    editing = dist(0) < dist(2) ? 0 : 2
    canvas.setPointerCapture(e.pointerId)
    drag(e)
  }
  canvas.onpointermove = drag
  canvas.onpointerup = () => {
    if (editing !== -1) onCommit(controls)
    editing = -1
  }
  canvas.onpointercancel = () => (editing = -1)
  return draw
}
