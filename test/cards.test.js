import { test } from 'node:test'
import { coverMove } from '../src/cards.js'
import assert from 'node:assert/strict'
import { createProject, parseProject, serialize, resize } from '../src/model.js'
import { cameraMatrix } from '../src/drawing.js'
import {
  newStage,
  newCard,
  eyeAt,
  initialEye,
  registered,
  moveDepth,
  stageFaces,
  projectPoint,
  surfaces,
  cleanStage,
  motionPreset,
  validateStage
} from '../src/cards.js'
import { fromLayout } from '../src/card-import.js'
import { cardAt, cardPose } from '../src/cards.js'

const item = { data: 'data:image/png;base64,YWJj', width: 60, height: 90 }
test('fit a static background around every frame including intermediate camera moves', () => {
  const s = motionPreset(newStage(), 48, 'arc', 1)
  s.keys[24] = { ...initialEye(), pitch: 9, yaw: 18, ease: 'linear' }
  const wall = newCard('Hills', 0, { w: 8, h: 4, z: 15 })
  const fit = coverMove(s, wall, { width: 1280, height: 720, length: 48 })
  assert.equal(fit.w / fit.h, 2)
  assert.ok(fit.w > 16)
  assert.ok(fit.x > 0)
  assert.throws(() => coverMove(s, { ...wall, z: -1 }, { width: 1280, height: 720, length: 48 }), /frame 1/)
})
const art = (...keys) => new Map(keys.map(k => [k, item]))
test('perspective registration preserves framing while the truck moves near art faster', () => {
  const c = registered('Trees', 0, 4, [100, 150, 400, 450], 1280, 720)
  const far = moveDepth(c, 12)
  const point = (card, eye = initialEye()) => projectPoint([card.x, card.y, card.z], eye, 1280, 720)
  for (const [card, z] of [
    [c, 4],
    [far, 12]
  ]) {
    const [x, y, depth] = point(card)
    assert.ok(Math.abs(x - 250) < 1e-6 && Math.abs(y - 450) < 1e-6)
    assert.equal(depth, z)
  }
  const eye = { ...initialEye(), x: 0.7 }
  assert.ok(Math.abs((250 - point(c, eye)[0]) / (250 - point(far, eye)[0]) - 3) < 1e-6)
  assert.throws(() => moveDepth(c, -1))
})
test('box surfaces, billboards, sheet holds and render passes', () => {
  const s = newStage(),
    eye = initialEye()
  const crate = newCard('A', 0, { kind: 'box', side: 1, top: 2, yaw: 20, shadow: 70 })
  const flat = newCard('B', 3, { frames: 8, front: true })
  s.cards = [crate, flat]
  const list = stageFaces(s, eye, 1, false)
  assert.deepEqual(list.map(f => f.mode).sort(), ['main', 'shadow', 'side', 'top'])
  assert.equal(stageFaces(s, eye, 16, true)[0].tile, 7)
  assert.equal(stageFaces(s, eye, 17, true)[0].tile, 0)
  assert.equal(surfaces(flat, { ...eye, yaw: 180 }, 2).length, 0)
  assert.equal(surfaces(crate, { ...eye, yaw: 180 }, 2).length, 0)
})
test('local layout import never dereferences a path and uses the eight-column animation override', () => {
  const files = art('glow.png', 'glow_anim_sheet.png', 'glow_anim_sheet_emit.png')
  files.set('glow_anim_sheet.png', { ...item, width: 480 })
  const s = fromLayout(
    {
      lamp: {
        path: 'D:\\example\\glow.png',
        w: 60,
        h: 70,
        depth_m: 4,
        src_bounds: [30, 22, 90, 92],
        category: 'foreground'
      }
    },
    files
  )
  assert.equal(s.cards[0].frames, 8)
  assert.equal(s.cards[0].emit, 1)
  assert.ok(s.cards[0].front)
  assert.ok(!JSON.stringify(s).includes('example'))
  assert.throws(
    () => fromLayout({ bad: { path: 'https://invalid.example/img.png', depth_m: 34 } }, files),
    /Missing card/
  )
})
test('a shelf layout supports 102 props independently of drawing layer count', () => {
  const props = Array.from({ length: 102 }, (_, n) => ({
    file: 'bottle.png',
    x0: 120,
    y0: 40,
    x1: 130,
    y1: 100,
    depth_layer: n % 2 ? 'back' : 'front'
  }))
  const s = fromLayout({ wall_w: 900, wall_h: 500, props }, art('wall_back_empty.png', 'bottle.png'))
  assert.equal(s.cards.length, 103)
  assert.equal(s.images.length, 2)
  assert.ok(s.cards[1].z < s.cards[2].z)
  assert.equal(cleanStage({ ...s, cards: s.cards.slice(1) }).images.length, 1)
  assert.throws(() => validateStage({ ...s, cards: Array(193).fill(s.cards[1]) }))
})
test('room and perimeter textures, three-view props and camera key constraints', () => {
  const s = fromLayout(
    null,
    art('ext_backdrop.png', 'ext_ground.png', 'seat_front.png', 'seat_side.png', 'seat_top.png'),
    16 / 9
  )
  assert.equal(s.cards.filter(c => c.kind === 'wall').length, 6)
  assert.equal(s.cards.filter(c => c.kind === 'box').length, 1)
  const stage = motionPreset(s, 20, 'truck', 1)
  assert.ok(eyeAt(stage, 1).x < eyeAt(stage, 10).x)
  assert.throws(() => validateStage({ ...stage, images: ['file:///not-a-texture'] }))
  assert.throws(() => validateStage({ ...stage, eye: { ...s.eye, fov: 0 } }))
  assert.throws(() => validateStage({ ...stage, keys: { '01': stage.keys[1] } }))
  assert.throws(() => validateStage({ ...stage, cards: [newCard('Unknown', 90)] }))
  const p = { ...createProject(), stage }
  const parsed = parseProject(serialize(p))
  assert.equal(parsed.version, 5)
  assert.deepEqual(parsed.stage, stage)
  assert.deepEqual(Object.keys(resize(parsed, 10).stage.keys), ['1'])
  assert.ok(cameraMatrix(p, 1)[4] > 0)
  assert.equal(cameraMatrix({ ...p, stage: { ...stage, follow: false } }, 1)[4], 0)
})
test('previous v4 pictures migrate cleanly without a stage', () => {
  const p = { ...createProject(), version: 4 }
  const q = parseProject(serialize(p))
  assert.equal(q.version, 5)
  assert.equal(q.stage, undefined)
  assert.deepEqual(q.layers, p.layers)
})
test('card keys move a sheet through depth, hold timing and trim on scene resize', () => {
  const s = newStage(),
    c = newCard('Bird', 0, { frames: 8 })
  c.keys = {
    1: cardPose(c, 'linear'),
    11: cardPose({ ...c, x: 3, z: 4, opacity: 30 }, 'hold'),
    15: cardPose({ ...c, x: 9 })
  }
  s.cards = [c]
  s.images = [item.data]
  assert.equal(cardAt(c, 6).x, 1.5)
  assert.equal(cardAt(c, 14).x, 3)
  const pass = stageFaces(s, initialEye(), 6, false)[0]
  assert.equal(pass.depth, 5)
  assert.equal(pass.alpha, 0.65)
  assert.deepEqual(Object.keys(resize({ ...createProject(), stage: s }, 8).stage.cards[0].keys), ['1'])
  assert.throws(() => validateStage(s, 8))
})
