import { harborDemo } from './tidewatch.js'
import { identify, newCard, cardPose, coverMove } from './cards.js'
import { saveTake, cutTo, lensDefaults } from './camera20.js'
import { publishLook } from './templates21.js'

// A second take of the harbor set. The canvas sky and sea stay in the
// original drawing space as the camera cuts closer to the hinge.
export function lanternDemo() {
  const p = harborDemo()
  p.name = 'The Signal'
  let s = identify(p.stage)
  s.cards.forEach((c, i) => (c.uid = 'pier-' + i))
  const i = s.cards.findIndex(c => c.kind === 'box')
  const crate = s.cards[i]
  const deck = s.cards.find(c => c.kind === 'floor')
  const group = 'jetty'
  s.shared = { name: 'Tidewatch Pier', id: 'tidewatch-pier-21' }
  s.groups = [
    {
      name: 'Jetty & moorings',
      id: group,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pivot: { x: deck.x, z: deck.z },
      keys: {}
    }
  ]
  s.contacts = [{ id: 'boards', name: 'Pier surface', origin: 0, slope: 0, axis: 'x', y: deck.y }]
  for (const c of s.cards) {
    if (['Hawser', 'Mooring post', 'Jetty'].includes(c.name) || c === crate) c.group = group
    if (c.name === 'Mooring post' || c === crate) c.snap = 'boards'
  }
  crate.hinge = { angle: 0, lip: 0.024, keys: { 1: 0, 33: 0, 44: 92, 48: 78, 53: 86, 72: 86 } }
  crate.spill = { color: '#ffad46', radius: 1.28, power: 48, floor: deck.y }
  s = publishLook(s, i, 'Sun on the boards', '')
  // The light is a separate transparent card emerging from the opening.
  const canvas = Object.assign(document.createElement('canvas'), { width: 384, height: 384 })
  const g = canvas.getContext('2d')
  g.translate(192, 192)
  const halo = g.createRadialGradient(0, 0, 5, 0, 0, 187)
  halo.addColorStop(0, '#fffbc4')
  halo.addColorStop(0.32, '#ffbf44d0')
  halo.addColorStop(0.72, '#ff923935')
  halo.addColorStop(1, '#fc5b1700')
  g.fillStyle = halo
  g.fillRect(-192, -192, 384, 384)
  g.fillStyle = '#fffbd5'
  for (const [x, y, k] of [
    [0, 0, 1],
    [-92, 45, 0.24],
    [67, -63, 0.35],
    [89, 19, 0.14],
    [-59, -74, 0.17]
  ]) {
    g.save()
    g.translate(x, y)
    g.scale(k, k)
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        r = i % 2 ? 21 : 100
      g.lineTo(Math.sin(a) * r * 0.76, Math.cos(a) * r)
    }
    g.fill()
    g.restore()
  }
  const light = newCard('Signal · rising star', s.images.push(canvas.toDataURL()) - 1, {
    front: true,
    x: 1.49,
    y: 0.73,
    z: 4.43,
    w: 1,
    h: 1,
    group
  })
  const glow = (x, y, size, opacity = 100) => cardPose({ ...light, x, y, w: size, h: size, opacity })
  light.uid = 'signal-star'
  light.keys = {
    1: glow(1.49, 0.73, 0.22, 0),
    35: glow(1.49, 0.73, 0.22, 0),
    45: glow(1.43, 0.67, 1.15),
    54: glow(1.19, 0.86, 0.83),
    72: glow(0.45, 1.32, 0.63)
  }
  s.cards.push(light)
  const lens = (focus, blur) => ({
    ...lensDefaults,
    focus,
    blur,
    near: 8,
    far: 27,
    haze: 5,
    mist: '#ffd6b1',
    ease: 'ease'
  })
  s.optics = { ...lens(13, 2), keys: { 1: lens(13, 2), 18: lens(13, 2), 31: lens(4.6, 3) } }
  s = saveTake(s, 'Harbour wide', 'wide')
  const key = props => ({ ...s.eye, ...props, ease: 'ease' })
  s.keys = {
    1: key({ x: -0.28, z: 0.4, pitch: 10, yaw: 14, fov: 45 }),
    32: key({ x: -0.14, z: 0.24, pitch: 10, yaw: 14, fov: 51 }),
    72: key({ x: 0.32, z: 0.59, pitch: 10, yaw: 11, fov: 52 })
  }
  s.optics = {
    ...lens(3.65, 4),
    aim: { uid: crate.uid, x: 0.63, y: 0.53, lift: 0.93, aspect: p.width / p.height },
    shakes: { 44: { frames: 6, pixels: 4, seed: 14 } }
  }
  s = saveTake(s, 'The signal', 'close')
  s = cutTo(cutTo(s, 1, 'wide'), 32, '')
  s.marks = [
    { frame: 32, note: 'Cut in on the crate', offset: 0 },
    { frame: 44, note: 'Lid reaches the stop', offset: 0 }
  ]
  // Extra paint on the right keeps the pan inside the art at both focal lengths.
  const sky = s.cards[0]
  const fit = coverMove(s, sky, p)
  const factor = Math.max(1, (Math.abs(fit.x) * 2 + fit.w) / sky.w)
  sky.y -= (sky.h * (factor - 1)) / 2
  sky.w *= factor
  sky.h *= factor
  const cape = s.cards[1]
  cape.w = 16
  cape.x = 12
  deck.w = 12
  p.stage = s
  return p
}
