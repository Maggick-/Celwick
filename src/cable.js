import { createProject, defaultPose, layer } from './model.js'
import { savePose } from './character.js'

// The strap and the wrist have the same world coordinates. Their parents
// follow different motion tracks, so drift is immediately visible.
export function cableDemo() {
  const p = createProject('Cable Car', 1280, 720, 48, 24, '#95dbd4')
  const [hand, strap, head, lower, upper, body, floor, land] = (p.layers = [
    'Glove',
    'Strap',
    'Helmet',
    'Forearm',
    'Upper arm',
    'Courier',
    'Cabin',
    'High pass'
  ].map(layer))
  const ink = '#15293b',
    dark = '#204758',
    teal = '#377b85',
    amber = '#fb993e',
    sun = '#ffda86',
    white = '#fff6d6',
    red = '#d64534'
  const stroke = (r, tool, color, size, xy) =>
    r.cels[1].strokes.push({
      tool,
      color,
      size,
      opacity: 100,
      points: Array.from({ length: xy.length / 2 }, (_, i) => [xy[i * 2], xy[i * 2 + 1], 1])
    })
  const poly = (r, c, ...xy) => stroke(r, 'polygon', c, 1, xy)
  const pen = (r, c, size, ...xy) => stroke(r, 'brush', c, size, xy)
  const bar = (r, c, x, y, w, h) => poly(r, c, x, y, x + w, y, x + w, y + h, x, y + h)
  bar(land, '#c1ebd7', 0, 240, 1280, 480)
  bar(land, '#f7ecc4', 0, 355, 1280, 370)
  pen(land, white, 140, 332, 208)
  for (const [x, y, w] of [
    [120, 225, 150],
    [97, 231, 60],
    [745, 172, 190],
    [870, 168, 90],
    [1072, 302, 140],
    [437, 318, 180]
  ])
    pen(land, white, 10, x, y, x + w, y)
  poly(
    land,
    '#60b6b6',
    0,
    320,
    180,
    274,
    290,
    367,
    571,
    245,
    870,
    413,
    1076,
    245,
    1280,
    330,
    1280,
    720,
    0,
    720
  )
  poly(
    land,
    '#388d9b',
    0,
    500,
    292,
    286,
    420,
    352,
    520,
    281,
    803,
    503,
    1014,
    433,
    1198,
    356,
    1280,
    352,
    1280,
    720,
    0,
    720
  )
  poly(
    land,
    '#e7f6dc',
    184,
    365,
    292,
    286,
    420,
    352,
    520,
    281,
    607,
    350,
    515,
    318,
    483,
    350,
    465,
    341,
    437,
    387,
    292,
    306,
    262,
    338,
    259,
    325
  )
  poly(land, teal, 0, 435, 268, 566, 442, 480, 809, 575, 1080, 504, 1280, 398, 1280, 720, 0, 720)
  for (const x of [138, 184, 230, 959, 997, 1024, 1059, 1096, 1138]) {
    const y = 450 + Math.abs(x % 82)
    poly(
      land,
      dark,
      x - 45,
      638,
      x - 20,
      y + 69,
      x - 32,
      y + 71,
      x,
      y,
      x + 39,
      y + 80,
      x + 18,
      y + 76,
      x + 61,
      638
    )
  }
  bar(floor, ink, 0, 0, 1280, 72)
  bar(floor, teal, 0, 28, 1280, 13)
  bar(floor, ink, 0, 599, 1280, 121)
  bar(floor, teal, 0, 611, 1280, 109)
  bar(floor, dark, 0, 645, 1280, 60)
  for (const x of [71, 1184]) {
    bar(floor, ink, x - 23, 0, 61, 720)
    bar(floor, teal, x, 0, 23, 720)
    for (const y of [46, 665]) pen(floor, sun, 13, x + 11, y)
  }
  pen(floor, ink, 28, 0, 499, 1280, 499)
  pen(floor, teal, 9, 0, 494, 1280, 494)
  for (const [c, w] of [
    [ink, 35],
    [amber, 17]
  ])
    pen(strap, c, w, 859, 31, 859, 139, 813, 195, 819, 215, 899, 215, 905, 195, 859, 139)
  pen(strap, ink, 42, 859, 78)
  pen(strap, sun, 21, 859, 78)
  Object.assign(body.cels[1], { width: 1280, height: 924 })
  poly(body, ink, 310, 805, 345, 508, 396, 422, 534, 405, 612, 469, 699, 805)
  poly(body, red, 324, 805, 364, 505, 409, 437, 528, 423, 597, 489, 683, 805)
  poly(body, amber, 326, 805, 364, 505, 409, 437, 494, 431, 453, 538, 462, 805)
  pen(body, ink, 85, 345, 790, 387, 558, 417, 488)
  pen(body, red, 56, 345, 790, 387, 558, 417, 488)
  pen(body, sun, 7, 381, 545, 404, 491)
  bar(body, ink, 429, 389, 123, 121)
  bar(body, teal, 451, 411, 78, 78)
  pen(body, ink, 15, 404, 535, 442, 560, 504, 560, 534, 543)
  pen(body, sun, 12, 496, 596, 511, 596)
  pen(body, sun, 12, 496, 619, 511, 619)
  pen(body, sun, 12, 496, 642, 511, 642)
  poly(head, ink, 314, 290, 363, 187, 542, 151, 646, 229, 629, 390, 570, 446, 367, 431, 317, 379)
  poly(head, amber, 329, 291, 375, 201, 536, 168, 624, 231, 590, 344, 498, 423, 370, 415, 333, 374)
  poly(head, sun, 339, 288, 377, 202, 536, 168, 590, 209, 424, 243, 379, 333)
  pen(head, ink, 140, 488, 320, 593, 302)
  pen(head, dark, 105, 489, 320, 593, 302)
  pen(head, '#79eacf', 23, 534, 297, 534, 327)
  pen(head, '#79eacf', 23, 598, 286, 598, 316)
  pen(head, ink, 96, 380, 350)
  pen(head, red, 70, 380, 350)
  pen(head, sun, 36, 380, 350)
  pen(head, ink, 18, 402, 209, 361, 130)
  pen(head, ink, 49, 361, 130)
  pen(head, red, 28, 361, 130)
  for (const [c, w] of [
    [ink, 96],
    [teal, 64]
  ]) {
    pen(upper, c, w, 571, 489, 784, 596)
    pen(lower, c, w, 784, 596, 938, 399)
  }
  pen(upper, ink, 141, 571, 489)
  pen(upper, red, 110, 571, 489)
  pen(upper, sun, 17, 541, 483, 551, 464, 571, 456)
  pen(lower, ink, 118, 784, 596)
  pen(lower, amber, 90, 784, 596)
  pen(lower, ink, 46, 784, 596)
  pen(lower, ink, 106, 865, 492, 916, 425)
  pen(lower, red, 80, 865, 492, 916, 425)
  pen(lower, amber, 14, 851, 486, 905, 416)
  pen(hand, ink, 101, 938, 399)
  pen(hand, amber, 75, 938, 399)
  for (const x of [909, 937, 965]) {
    pen(hand, ink, 35, x, 371, x, 403)
    pen(hand, sun, 21, x, 371, x, 403)
  }
  body.pivot = { x: 482, y: 697 }
  head.parent = upper.parent = body.id
  head.pivot = { x: 492, y: 447 }
  upper.pivot = { x: 571, y: 489 }
  lower.parent = upper.id
  lower.pivot = { x: 784, y: 596 }
  hand.parent = lower.id
  hand.pivot = { x: 938, y: 399 }
  upper.chain = {
    lower: lower.id,
    tip: hand.id,
    contacts: [{ first: 1, last: p.length, prop: strap.id, x: 859, y: 215, pole: 1 }]
  }
  strap.pivot = { x: 859, y: 215 }
  for (const [f, x, y] of [
    [1, 0, 0],
    [13, 42, 10],
    [25, 0, 0],
    [37, -34, -6],
    [48, 0, 0]
  ]) {
    const k = { ...defaultPose, ease: 'smooth' }
    strap.keys[f] = { ...k, x, y }
    upper.keys[f] = { ...k, ik: { x: x + 859, y: y + 215, pole: 1, enabled: true } }
    body.keys[f] = { ...k, angle: -x / 5, y: -y / 2 }
    head.keys[f] = { ...k, angle: x / 4 }
  }
  floor.locked = land.locked = true
  return savePose(savePose(p, 4, 1, 'Reach'), 4, 13, 'Sway')
}
