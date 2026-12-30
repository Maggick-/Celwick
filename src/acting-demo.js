// Two small retakes of original Celwick projects. The ordinary editor
// operations used to build them run deterministically on each File command.
import { expressionDemo, copyLayer } from './rig.js'
import { layer, defaultPose } from './model.js'
import { cableDemo } from './cable.js'
import { handoff, savePose } from './character.js'

export function doubleStrap() {
  const p = cableDemo(),
    strap = copyLayer(p.layers[1])
  p.name = 'Double Strap'
  strap.name = 'Second strap'
  strap.keys = Object.fromEntries(
    [
      [1, -165, 0],
      [13, -183, 9],
      [25, -145, 3],
      [37, -118, -3],
      [48, -165, 0]
    ].map(([f, x, y]) => [f, { ...defaultPose, x, y, ease: 'smooth' }])
  )
  p.layers.splice(2, 0, strap)
  const first = handoff(p, 5, { first: 11, last: 16, target: strap.id })
  return handoff(first, 5, { first: 29, last: 36, target: p.layers[1].id })
}

export function firefly() {
  let p = expressionDemo()
  p.name = 'Firefly'
  const [eyes, mouth, head] = p.layers
  const mote = layer('Firefly', 5)
  mote.pivot = { x: 965, y: 325 }
  const oval = (color, x1, y1, x2, y2, opacity = 100) => ({
    tool: 'polygon',
    color,
    size: 1,
    opacity,
    points: Array.from({ length: 20 }, (_, i) => {
      const a = (i * Math.PI) / 10
      return [x1 + x2 * Math.cos(a), y1 + y2 * Math.sin(a), 1]
    })
  })
  mote.cels[1].strokes = [
    oval('#ffe572', 965, 325, 47, 47, 24),
    oval('#ffde59', 965, 325, 31, 31, 43),
    oval('#fffbd4', 965, 325, 19, 19, 73),
    oval('#1c2f41', 965, 325, 12, 6),
    oval('#fffef5', 959, 315, 4, 9),
    oval('#fffef5', 967, 315, 3, 8),
    oval('#fff588', 972, 325, 8, 8),
    oval('#ffffff', 970, 323, 3, 3)
  ]
  for (const [f, x, y, size] of [
    [1, -56, -129, 85],
    [9, 82, -93, 100],
    [16, 101, 79, 82],
    [25, -80, 129, 102],
    [32, -114, -66, 89],
    [41, 93, -117, 96],
    [48, -56, -129, 85]
  ])
    mote.keys[f] = { ...defaultPose, x, y, scale: size, ease: 'smooth' }
  p.layers.splice(4, 0, mote)
  // Center pupils using the neutral drawing, then offset them independently
  // of the head's turn. The eye whites and ink stay on the original layer.
  const pupil = layer('Pupils', 0),
    open = eyes.library[0]
  pupil.parent = eyes.id
  pupil.pivot = { x: 697, y: 298 }
  pupil.gaze = { target: mote.id, mode: 'eyes', axis: 0, weight: 100, limit: 25, radius: 6, lag: 0 }
  pupil.cels[1].strokes = open.strokes.splice(-8).map((stroke, i) => ({
    ...stroke,
    points: stroke.points.map(([x, y, s]) => [x - (i < 4 ? 17 : 9), y, s])
  }))
  // The grid switches the mouth library on the lower row. In the live shot
  // only turns and pupil offsets are driven by the moving target.
  eyes.library = [open]
  eyes.cels = { 1: open }
  p.layers.unshift(pupil)
  const [rest, reply] = mouth.library
  const [oldMouth, oldHead] = [mouth.cels, head.keys]
  const poses = ['Alert', 'Curious', 'High', 'Wary', 'Neutral', 'Look', 'Ready', 'Reply', 'Call']
  for (let i = 0; i < 9; i++) {
    const x = (i % 3) - 1,
      y = Math.floor(i / 3) - 1
    p.layers[3].keys = { 1: { ...defaultPose, angle: y * 6 + x * 2, x: x * 16, y: y * 4 } }
    eyes.keys = { 1: { ...defaultPose, x: x * 6, y: y * 5 } }
    mouth.keys = { 1: { ...defaultPose, x: x * 8, y: y * 4 } }
    mouth.cels = { 1: y > 0 ? reply : rest }
    p = savePose(p, 3, 1, poses[i])
  }
  p.layers[3].keys = oldHead
  p.layers[3].controller = { mode: 'grid', x: 50, y: 50, drawings: true, threshold: 50, poses }
  p.layers[3].gaze = { target: mote.id, mode: 'turn', axis: -24, weight: 50, limit: 25, radius: 6, lag: 3 }
  eyes.keys = {}
  mouth.keys = {}
  mouth.cels = oldMouth
  return p
}
