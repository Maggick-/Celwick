import { newStage, newCard } from './cards.js'
import { createProject } from './model.js'

// Original cut-paper set. The generated textures travel with the scene, so
// every element can be moved, duplicated and replaced by an artist's PNG.
export function tidewatch(length = 72) {
  const set = newStage()
  set.eye.pitch = 3
  let seed = 8262
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  let g
  function plate(w, h, draw) {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
    g = c.getContext('2d')
    draw()
    const id = set.images.push(c.toDataURL()) - 1
    c.width = 0
    return id
  }
  function poly(col, ...p) {
    g.fillStyle = col
    g.beginPath()
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
    g.closePath()
    g.fill()
  }
  function rect(c, ...a) {
    g.fillStyle = c
    g.fillRect(...a)
  }
  function sun(c, x, y, r) {
    g.fillStyle = c
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  function line(c, w, ...p) {
    g.strokeStyle = c
    g.lineWidth = w
    g.beginPath()
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
    g.stroke()
  }
  const ink = '#122338',
    blue = '#21435c',
    slate = '#335e71',
    coral = '#d5583f',
    gold = '#ffb35b',
    lemon = '#fff4bb',
    wood = '#934b40'
  const put = (name, img, props) => set.cards.push(newCard(name, img, props))
  const sky = plate(1800, 1000, () => {
    const grad = g.createLinearGradient(0, 0, 0, 486)
    ;['#465287', '#a46f94', '#ef8b74', '#ffb665', '#ffe6a3'].forEach((v, i) => grad.addColorStop(i / 4, v))
    rect(grad, 0, 0, 1800, 500)
    sun('#ffdb7e', 704, 381, 119)
    sun(lemon, 704, 381, 105)
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 1900,
        y = 100 + rnd() * 330,
        w = 25 + rnd() * 220
      poly(
        i % 3 ? '#ffd79985' : '#ac546358',
        x - w,
        y,
        x - w * 0.17,
        y - w * 0.023,
        x,
        y - w * 0.065,
        x + 32,
        y - 5,
        x + w * 0.28,
        y
      )
    }
    for (let i = 0; i < 3; i++) {
      const p = [-10, 498]
      for (let x = -20; x < 1850; x += 18 + rnd() * 42)
        p.push(x, 475 - (0.28 + Math.abs(x - 715) / 340) * (rnd() * 29 + 39 - 13 * i))
      poly(['#d57a72', '#a35a69', '#654f68'][i], ...p, 1840, 498)
    }
    const sea = g.createLinearGradient(0, 485, 0, 790)
    ;['#ee9973', '#699595', '#346f81', blue].forEach((v, i) => sea.addColorStop(i / 3, v))
    rect(sea, 0, 480, 1800, 530)
    for (let i = 0; i < 1100; i++) {
      const x = rnd() * 1800,
        y = 480 + rnd() * 360
      rect(i % 3 ? '#c2f3e237' : '#1429484a', x, y, 10 + rnd() * 70, 1 + rnd() * 3)
    }
    for (let i = 0; i < 170; i++) {
      const y = rnd() * 230
      rect(
        y < 72 ? lemon : '#ffb578',
        704 + (rnd() - 0.5) * (120 + y * 0.55) - 24,
        480 + y,
        5 + rnd() * 80,
        2 + rnd() * 3
      )
    }
  })
  put('Last light', sky, { kind: 'wall', z: 35, w: 53, h: 29.45, y: -13.25 })
  const pine = (x, y, s, c) => {
    rect(c, x - 3 * s, y - 135 * s, 6 * s, 135 * s)
    for (let n = 0; n < 6; n++) {
      const yy = y - s * (160 - 23 * n),
        r = (10 + 5 * n) * s
      poly(c, x, yy, x - r, yy + 42 * s, x + 2 * s, yy + 35 * s, x + r, yy + 44 * s)
    }
  }
  const capes = plate(700, 480, () => {
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 670
      pine(x, 410 - x * 0.36, 0.25 + rnd() * 0.75, blue)
    }
    poly(blue, 0, 405, 46, 372, 103, 365, 146, 338, 300, 302, 505, 212, 700, 100, 700, 450, 55, 450)
    poly(slate, 25, 412, 209, 357, 315, 327, 280, 377, 219, 380, 180, 419)
    poly('#81b8b9', 0, 450, 327, 440, 700, 449, 590, 454, 310, 458)
  })
  put('Far headland', capes, { x: 9.2, y: 0.02, z: 22, w: 10.2, h: 7 })
  const lighthouse = plate(640, 600, () => {
    for (let i = 0; i < 17; i++) pine(420 + rnd() * 210, 432, 0.36 + rnd() * 0.56, blue)
    poly(
      ink,
      0,
      559,
      52,
      512,
      89,
      512,
      160,
      437,
      223,
      411,
      270,
      389,
      536,
      379,
      600,
      413,
      640,
      471,
      640,
      572,
      155,
      582
    )
    poly(slate, 38, 535, 142, 447, 197, 441, 165, 485, 143, 492, 112, 525)
    poly('#9a6153', 118, 467, 172, 407, 256, 389, 388, 395, 300, 410, 250, 440, 223, 438, 168, 469)
    poly(blue, 189, 533, 256, 452, 309, 428, 290, 480, 254, 509, 251, 546)
    poly(slate, 335, 448, 394, 398, 545, 393, 500, 418, 433, 411)
    for (let i = 0; i < 33; i++) rect('#83d4c9', rnd() * 540, 556 + rnd() * 39, 12 + rnd() * 62, 3)
    rect('#ec9663', 337, 308, 127, 75)
    rect(wood, 385, 307, 79, 79)
    poly(coral, 309, 319, 347, 265, 431, 265, 444, 319)
    poly(ink, 347, 265, 433, 265, 474, 321, 391, 321)
    for (let x = 398; x < 461; x += 25) rect(gold, x, 336, 12, 24)
    poly('#fff0be', 220, 397, 251, 123, 330, 123, 363, 396)
    poly('#ad8180', 277, 395, 287, 127, 330, 123, 363, 396)
    poly(coral, 244, 187, 338, 187, 346, 252, 237, 252)
    poly('#913e48', 285, 187, 338, 187, 346, 252, 282, 252)
    rect(ink, 267, 337, 26, 58)
    rect(ink, 265, 268, 13, 26)
    rect(ink, 267, 148, 12, 20)
    rect(ink, 236, 113, 111, 15)
    rect(wood, 246, 52, 91, 56)
    rect(lemon, 250, 56, 82, 47)
    for (let x = 250; x <= 332; x += 20) rect(ink, x, 55, 5, 52)
    rect(ink, 287, 5, 6, 36)
    sun(ink, 290, 8, 7)
    poly(ink, 227, 54, 290, 17, 353, 54)
    poly(coral, 227, 54, 290, 17, 268, 54)
    line(ink, 5, 226, 114, 226, 92, 356, 92, 356, 114)
    for (let i = 0; i < 10; i++) rect(ink, 225 + 14 * i, 92, 3, 24)
    for (let i = 0; i < 4; i++) pine(440 + i * 38, 417 - i * 3, 0.42 + 0.32 * rnd(), ink)
  })
  put('Beacon island', lighthouse, { x: 2.8, y: -0.78, z: 13, w: 5.23, h: 4.9 })
  const gull = plate(640, 80, () => {
    for (let i = 0; i < 8; i++) {
      const x = 40 + 80 * i,
        y = Math.cos((i * Math.PI) / 4) * 25
      poly(
        ink,
        x - 38,
        38 + y,
        x - 17,
        24 + y * 0.45,
        x,
        35,
        x + 17,
        24 + y * 0.58,
        x + 37,
        33 + y,
        x + 18,
        32 + y * 0.58,
        x,
        46,
        x - 16,
        31 + y * 0.48
      )
    }
  })
  for (const [x, y, z, w] of [
    [-2.2, 2.12, 9, 0.48],
    [-1.51, 2.44, 9, 0.34],
    [-0.74, 2.03, 10, 0.27],
    [0.26, 2.68, 11, 0.36]
  ]) {
    put('Gull', gull, { x, y, z, w, h: w, frames: 8, step: w > 0.4 ? 3 : 4 })
    const key = { x, y, z, w, h: w, d: 0.7, yaw: 0, opacity: 100, glow: 100, ease: 'linear' }
    set.cards.at(-1).keys = {
      1: { ...key, x: x - 1.22, y: y - 0.13 },
      [length]: { ...key, x: x + 1.28, y: y + 0.14 }
    }
  }
  const deck = plate(900, 620, () => {
    rect(ink, 0, 0, 900, 620)
    for (let i = 0; i < 14; i++) {
      const y = i * 45
      rect(i % 3 ? wood : '#7b4746', 0, y, 900, 42)
      rect('#e88852', 0, y, 900, 4)
      for (let k = 0; k < 26; k++)
        rect(k % 2 ? '#43283996' : '#ffbd632f', rnd() * 890, y + 5 + rnd() * 36, rnd() * 95 + 12, 2)
    }
  })
  put('Jetty', deck, { kind: 'floor', z: 3.4, w: 9, h: 6.44 })
  const post = plate(152, 540, () => {
    poly(ink, 12, 540, 9, 20, 23, 5, 131, 6, 142, 25, 145, 540)
    rect(blue, 16, 20, 65, 520)
    rect(wood, 16, 20, 32, 520)
    rect('#ff9955', 17, 20, 8, 520)
    rect('#ce7847', 18, 6, 112, 12)
    for (let i = 0; i < 5; i++) {
      line('#724244', 17, 0, 89 + 18 * i, 82, 101 + 18 * i, 152, 84 + 18 * i)
      line('#d3915d', 7, 0, 86 + 18 * i, 82, 98 + 18 * i, 152, 81 + 18 * i)
    }
  })
  for (const x of [-2.4, -0.15, 2.1])
    put('Mooring post', post, { x, y: 0, z: 6.3, w: 0.26, h: 1.1, shadow: 80 })
  const rope = plate(640, 142, () => {
    for (const [c, w] of [
      [ink, 18],
      [wood, 10],
      [gold, 3]
    ]) {
      g.beginPath()
      g.moveTo(0, 9)
      g.quadraticCurveTo(320, 246, 640, 9)
      g.strokeStyle = c
      g.lineWidth = w
      g.stroke()
    }
  })
  for (const x of [-1.275, 0.975])
    put('Hawser', rope, { x, y: 0.35, z: 6.27, w: 2.25, h: 0.48, kind: 'wall' })
  function panel(hue) {
    return plate(340, 310, () => {
      rect(ink, 0, 0, 340, 310)
      for (let x = 10; x <= 295; x += 46) {
        rect(hue, x, 8, 43, 295)
        rect('#ffeb9c33', x, 8, 4, 295)
      }
      for (const y of [7, 267]) {
        rect(wood, 8, y, 324, 35)
        rect('#feae6b', 8, y, 324, 4)
      }
      line(ink, 36, 15, 266, 320, 43)
      line(hue, 27, 15, 265, 320, 42)
      for (const x of [26, 308]) for (const y of [24, 284]) sun(ink, x, y, 5)
    })
  }
  const front = panel('#c9643d'),
    side = panel('#804041'),
    top = panel('#e9914d')
  put('Freight · three views', front, {
    kind: 'box',
    side,
    top,
    x: 1.51,
    z: 4.52,
    yaw: 28,
    w: 0.93,
    h: 0.86,
    d: 0.84,
    shadow: 86,
    front: true
  })
  const reeds = plate(690, 550, () => {
    for (let i = 0; i < 110; i++) {
      const x = rnd() * 665,
        y = rnd() * 390 + x * 0.44
      poly(i % 5 ? ink : blue, x - 29, 550, x - 10, 365, x - 55 - rnd() * 100, y, x + 12, 339, x + 24, 550)
    }
  })
  put('Dune grass', reeds, { x: -1.24, y: 0.13, z: 2.6, w: 1.32, h: 1.4, front: true })
  if (length > 1)
    set.keys = {
      1: { ...set.eye, x: -0.42, z: -0.23, yaw: 2, ease: 'ease' },
      [length]: { ...set.eye, x: 0.44, z: 0.57, yaw: -2, ease: 'ease' }
    }
  return set
}
export function harborDemo() {
  const p = createProject('Tidewatch', 1152, 648, 72, 24, '#ec986f')
  p.layers[0].name = 'Animation'
  p.stage = tidewatch()
  return p
}
