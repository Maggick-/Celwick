import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, parseProject, resize, serialize } from '../src/model.js'
import {
  baseEyeAt,
  cardPose,
  eyeAt,
  initialEye,
  motionPreset,
  newCard,
  newStage,
  projectPoint,
  stageFaces,
  validateStage,
  worldCard
} from '../src/cards.js'
import {
  aimAt,
  changeLens,
  cutTo,
  effectAt,
  focusAt,
  lensDefaults,
  loadTake,
  removeLensKey,
  saveTake,
  takeAt,
  treatment
} from '../src/camera20.js'
import { shutterFaces } from '../src/camera20-render.js'

function sample() {
  const c = newCard('Vase', 0, { uid: 'vase', h: 2, z: 5 })
  return { ...newStage(), cards: [c], images: ['data:image/png;base64,YWJj'] }
}

test('camera take snapshots, cut and return share one set, including after save and trim', () => {
  const s = changeLens(motionPreset(sample(), 48, 'arc', 1), 1, { focus: 8, haze: 25 }, true)
  const t = saveTake(changeLens(s, 33, { focus: 2 }), 'Arc', 'arc')
  const u = saveTake({ ...t, keys: {}, eye: { ...initialEye(), yaw: 157 }, optics: {} }, 'Reverse', 'back')
  const v = cutTo(cutTo(cutTo({ ...u, eye: initialEye() }, 3, 'arc'), 20, 'back'), 35, '')
  assert.equal(v.cards, s.cards)
  assert.equal(takeAt(v, 2), v)
  assert.equal(takeAt(v, 3).name, 'Arc')
  assert.equal(takeAt(v, 19).name, 'Arc')
  assert.equal(eyeAt(v, 20).yaw, 157)
  assert.deepEqual(eyeAt(v, 35), initialEye())
  assert.ok(effectAt(v, 15).focus < 8)
  assert.equal(effectAt(v, 20).haze, 0)
  assert.equal(Object.hasOwn(v.takes[0], 'images'), false)
  const copy = loadTake(v, 'arc')
  copy.keys[1].x = 25
  assert.notEqual(v.takes[0].keys[1].x, 25)
  const p = parseProject(serialize({ ...createProject(), stage: v }))
  assert.deepEqual(p.stage, v)
  const short = resize(p, 24)
  assert.deepEqual(short.stage.cuts, { 3: 'arc', 20: 'back' })
  assert.deepEqual(Object.keys(short.stage.takes[0].keys), ['1'])
  assert.deepEqual(Object.keys(short.stage.takes[0].optics.keys), ['1'])
  assert.doesNotThrow(() => serialize(short))
})

test('off-axis target stays at the upper-right third through a zoom and card crossing', () => {
  const s = sample(),
    c = s.cards[0]
  s.keys = {
    1: { ...s.eye, fov: 30, ease: 'linear' },
    48: { ...s.eye, fov: 80, ease: 'linear', x: 0.1, y: 2 }
  }
  c.keys = { 1: cardPose({ ...c, x: -1, y: 1 }, 'linear'), 48: cardPose({ ...c, x: 1, y: 0 }) }
  const aim = { uid: c.uid, x: 2 / 3, y: 1 / 3, aspect: 16 / 9, lift: 0.7 }
  s.optics = { aim }
  validateStage(s)
  let last
  for (let f = 1; f <= 48; f++) {
    const eye = eyeAt(s, f)
    const target = worldCard(s, c, f)
    const [x, y] = projectPoint([target.x, target.y + aim.lift * c.h, target.z], eye, 1920, 1080)
    assert.ok(Math.abs(x - 1280) < 1e-8 && Math.abs(y - 360) < 1e-8)
    if (last) assert.ok(Math.abs(last.yaw - eye.yaw) < 2)
    last = eye
  }
  const missing = { ...s, cards: [] }
  assert.deepEqual(eyeAt(missing, 1), baseEyeAt(missing, 1))
  assert.match(aimAt(missing, 1, initialEye(), aim).warning, /missing/)
  const behind = { ...s, cards: [{ ...c, keys: {}, z: -1 }] }
  assert.deepEqual(eyeAt(behind, 6), baseEyeAt(behind, 6))
  assert.match(aimAt(behind, 6, initialEye(), aim).warning, /behind/)
})

test('a six-frame impulse has reproducible falloff, no lead-in, no tail and no residual pose', () => {
  const s = sample()
  s.optics = { shakes: { 4: { frames: 6, pixels: 24, seed: 223 } } }
  const v = Array.from({ length: 12 }, (_, i) => eyeAt(s, i + 1))
  for (const i of [1, 2, 3, 10, 11, 12]) assert.deepEqual(v[i - 1], s.eye)
  for (let i = 9; i >= 4; i--) {
    assert.notDeepEqual(v[i - 1], s.eye)
    assert.deepEqual(eyeAt(s, i), v[i - 1])
    assert.ok(Math.abs(v[i - 1].yaw) < 1.2 * ((10 - i) / 6) ** 2)
  }
  s.optics.shakes[4].seed = 222
  assert.notDeepEqual(eyeAt(s, 4), v[3])
  assert.deepEqual(s.eye, initialEye())
})

test('lens keys animate focus, grade, mist, shutter and hold exposed values', () => {
  const s = sample()
  assert.equal(focusAt(s, 1, s.cards[0]), 5)
  const near = changeLens(s, 1, { ease: 'linear', focus: 2, blur: 10, haze: 50, mist: '#112233' }, true)
  const far = changeLens(near, 11, { ease: 'hold', focus: 8, grade: 40, shutter: 180, mist: '#998877' })
  const last = changeLens(far, 21, { focus: 5 })
  const mid = effectAt(last, 6)
  assert.equal(mid.focus, 5)
  assert.equal(mid.grade, 20)
  assert.equal(mid.shutter, 90)
  assert.equal(mid.mist, '#555555')
  assert.deepEqual(treatment(mid, 5, 1280), { blur: 0, fog: 0.04 })
  assert.deepEqual(treatment(mid, 20, 1280), { blur: 7.5, fog: 0.5 })
  assert.equal(effectAt(last, 20).focus, 8)
  assert.equal(effectAt(last, 21).focus, 5)
  assert.equal(effectAt(s, 1), lensDefaults)
  assert.equal(effectAt(removeLensKey(near, 1), 20).focus, 2)
  validateStage(last)
})

test('forward shutter samples projected movement and keeps tile and current camera until cut', () => {
  let s = sample()
  const c = s.cards[0]
  c.keys = { 1: cardPose(c, 'linear'), 3: cardPose({ ...c, x: 2 }) }
  c.frames = 8
  c.step = 2
  s = saveTake({ ...s, eye: { ...initialEye(), yaw: 180 } }, 'Reverse', 'back')
  s = cutTo({ ...s, eye: initialEye() }, 3, 'back')
  const faces = stageFaces(s, eyeAt(s, 2), 2, false)
  const sampleFaces = shutterFaces(s, 2, 2.96, faces, 54)
  assert.equal(sampleFaces[0].tile, 0)
  assert.ok(Math.abs(sampleFaces[0].q[0][0] - faces[0].q[0][0] - 0.96) < 1e-6)
  assert.equal(eyeAt(s, 3).yaw, 180)
})

test('invalid take references, ranges and timing fail before rendering', () => {
  const s = saveTake(sample(), 'First', 'first')
  const bad = [
    { cuts: { 10: 'other' } },
    { cuts: { '01': 'first' } },
    { takes: [...s.takes, ...s.takes] },
    { takes: [{ ...s.takes[0], eye: { ...s.eye, fov: 5 } }] },
    { optics: { near: 8, far: 2 } },
    { optics: { grade: -5 } },
    { optics: { mist: 'blue' } },
    { optics: { keys: { 1: { focus: 1 } } } },
    { optics: { shakes: { 49: { frames: 1, pixels: 2, seed: 3 } } } },
    { optics: { aim: { uid: 'a', x: 1, y: 1, lift: 3, aspect: 1 } } },
    { cards: [{ ...s.cards[0], motionBlur: 'true' }] }
  ]
  for (const v of bad) assert.throws(() => validateStage({ ...s, ...v }, 48))
})
