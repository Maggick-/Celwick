import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, parseProject, serialize, resize } from '../src/model.js'
import {
  newStage,
  newCard,
  cardPose,
  cardAt,
  eyeAt,
  validateStage,
  cleanStage,
  projectPoint,
  stageFaces
} from '../src/cards.js'
import { alphaReport, groupAt, localPoint, worldCard, regroup, snapCard, numbered } from '../src/sets18.js'
import { reviseSets, mergeSet, setWarnings } from '../src/sets18-board.js'
import { trackCard, anchorProblems } from '../src/card-track.js'
import { worldMatrix, transformPoint } from '../src/rig.js'
import { displayMatrix } from '../src/drawing.js'
import { newBoard, addSource, boardText, parseBoard, compile } from '../src/sequence.js'

const png = n => 'data:image/png;base64,' + Buffer.from(String(n)).toString('base64')
const group = () => ({
  id: 'dining',
  name: 'Dining table',
  pivot: { x: 1, z: 6 },
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  keys: {}
})
const location = () => ({
  ...newStage(),
  shared: { id: 'kitchen', name: 'Kitchen' },
  images: [png(0), png(1)],
  groups: [group()],
  cards: Array.from({ length: 8 }, (_, i) =>
    newCard('Plate ' + i, i % 2, { uid: 'plate' + i, x: 1 + i * 0.1, group: 'dining' })
  )
})
const approx = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' and ' + y)

test('a rotating table keeps seven local placements and one animated cup with invertible dragging', () => {
  const s = location(),
    table = s.groups[0],
    cup = s.cards[1]
  table.keys = {
    1: { x: 0, y: 0, z: 0, yaw: 0, ease: 'linear' },
    11: { x: 1, y: 2, z: 1, yaw: 90, ease: 'ease' }
  }
  cup.keys = { 1: cardPose(cup, 'linear'), 11: cardPose({ ...cup, x: 1.5, y: 0.2 }) }
  const before = structuredClone(cup)
  for (let f = 1; f <= 11; f++) {
    for (const raw of s.cards) {
      const c = worldCard(s, raw, f)
      assert.equal(c.keys, undefined)
      const pos = localPoint(s, raw, f, c)
      for (const a of ['x', 'y', 'z']) approx(pos[a], cardAt(raw, f)[a])
    }
  }
  const last = worldCard(s, cup, 11)
  approx(last.x, 2)
  approx(last.z, 6.5)
  approx(last.y, 2.2)
  assert.deepEqual(cup, before)
  assert.equal(groupAt(table, 6).yaw, 45)
  const free = regroup(s, cup, 6)
  const attached = regroup(s, free, 6, table.id)
  for (const k of ['x', 'y', 'z', 'yaw']) {
    approx(worldCard(s, free, 6)[k], worldCard(s, cup, 6)[k])
    approx(worldCard(s, attached, 11)[k], last[k])
  }
  const p = parseProject(serialize({ ...createProject(), stage: s }))
  assert.deepEqual(Object.keys(resize(p, 7).stage.groups[0].keys), ['1'])
  assert.throws(() => validateStage(s, 8), /card|group/i)
})

test('height guides keep ten objects touching two shelves and a sloping floor after moving the parent', () => {
  const s = location()
  s.contacts = [0.7, 1.3, 0].map((y, i) => ({
    name: 'Shelf ' + i,
    id: 's' + i,
    axis: i === 2 ? 'z' : 'x',
    origin: 4,
    y,
    slope: i === 2 ? -0.05 : 0
  }))
  s.cards = Array.from({ length: 10 }, (_, i) => ({
    ...s.cards[i % 8],
    uid: 'new' + i,
    snap: 's' + (i % 3)
  }))
  s.groups[0].z = 2
  s.groups[0].y = 1
  validateStage(s)
  for (const y of [0.7, 0.96]) {
    s.contacts[0].y = y
    s.cards.forEach((c, i) => approx(worldCard(s, c, 1).y, [y, 1.3, -0.2][i % 3]))
  }
  const c = s.cards[2],
    free = snapCard(s, c, 1)
  assert.equal(free.snap, undefined)
  approx(worldCard(s, free, 1).y, -0.2)
  assert.throws(() => validateStage({ ...s, contacts: [] }), /surface/)
})

test('one board revision updates five shots with independent camera moves and an explicit local variant', () => {
  let board = newBoard()
  for (let i = 0; i < 6; i++) {
    const s = location()
    s.eye.x = i / 10
    s.branches = []
    if (i === 0) {
      s.images = [png(4), png(5)]
      s.groups[0].yaw = 25
      s.cards[2].sequence = [1, null, 0]
      s.cards[4].name = 'Revised'
      s.cards.splice(6, 1)
    }
    if (i === 3) {
      s.cards[4].local = true
      s.cards[4].name = 'Broken plate'
      s.cards[4].sequence = [1, 0, 1]
      s.cards[6].local = true
    }
    board = addSource(board, { ...createProject('Take ' + i), stage: s })
  }
  board.cuts.push({ ...board.cuts[4] })
  const before = boardText(board)
  const targets = new Set(board.sources.slice(1).map(row => row.id))
  const updated = parseBoard(boardText(reviseSets(board, 0, targets)))
  assert.equal(boardText(board), before)
  for (const [i, row] of updated.sources.entries()) {
    const s = row.project.stage
    assert.equal(s.eye.x, i / 10)
    assert.equal(s.groups[0].yaw, 25)
    assert.equal(s.cards[4].name, i === 3 ? 'Broken plate' : 'Revised')
    assert.equal(s.images[s.cards[4].img], i === 3 ? png(0) : png(4))
    assert.equal(s.images[s.cards[2].sequence[0]], png(5))
    assert.equal(s.cards[2].sequence[1], null)
    if (i === 3) assert.equal(s.images[s.cards[4].sequence[0]], png(1))
    assert.equal(s.cards.length, i === 3 ? 8 : 7)
  }
  assert.equal(compile(updated).spans[0].review.number, 1)
  assert.ok(updated.cuts.slice(1).every(c => c.review.number === 2))
  assert.throws(() => mergeSet(location(), newStage(), 24), /shared set/)
  assert.throws(() => reviseSets(board, 0, new Set([board.sources[0].id])), /master/)
})

test('a shared revision flags missing holdouts, camera targets and light masks before approval', () => {
  const p = createProject('Room')
  const s = location()
  s.branches = [{ layer: p.layers[0].id, holdout: 'plate2' }]
  s.optics = { aim: { uid: 'plate2', lift: 0.5, x: 0.5, y: 0.5, aspect: 16 / 9 } }
  s.looks = [{ name: 'Lamp', id: 'lamp', mask: 'Emission', shadow: 20, glow: 90 }]
  s.cards[1].local = true
  s.cards[1].look = 'lamp'
  const master = location()
  master.cards.splice(2, 1)
  const stage = mergeSet(master, s, p.length)
  const out = setWarnings({ ...p, stage }).join(' ')
  assert.match(out, /holdout/)
  assert.match(out, /Emission/)
  assert.match(out, /framing target/)
})

test('live contact tracks a renamed object among 102 cards after a lens change and survives a missing surface', () => {
  const s = location()
  s.cards = Array.from({ length: 102 }, (_, i) => ({ ...s.cards[i % 8], uid: 'object' + i }))
  const p = { ...createProject('Anchors', 960, 540, 12), stage: s }
  const tracked = trackCard(p, 0, 78, { face: 'main', u: 50, v: 50, live: true })
  const q = parseProject(serialize(tracked))
  q.stage.cards.reverse()
  q.stage.eye.x = 0.8
  q.stage.eye.yaw = 7
  q.stage.eye.fov = 62
  q.stage.groups[0].yaw = 22
  q.stage.branches = [{ layer: q.layers[0].id, z: 3 }]
  const item = q.stage.cards.find(c => c.uid === 'object78')
  Object.assign(item, { name: 'Changed', x: 1.3 })
  assert.deepEqual(anchorProblems(q), [])
  const c = worldCard(q.stage, item, 4)
  const [x, y] = projectPoint([c.x, c.y + c.h / 2, c.z], eyeAt(q.stage, 4), q.width, q.height)
  const [u, v] = transformPoint(displayMatrix(q, 0, 4), [480, 270])
  approx(x, u)
  approx(y, v)
  q.stage.cards = q.stage.cards.filter(c => c !== item)
  assert.match(anchorProblems(q)[0], /Missing/)
  assert.deepEqual(worldMatrix(q, 0, 4), worldMatrix(tracked, 0, 4))
  assert.equal(q.layers[0].cardTrack.uid, 'object78')
  q.layers[0].cardTrack.uid = ''
  assert.throws(() => parseProject(serialize(q)), /tracking point/)
})

test('numbered sequences handle 48 drawings on twos, holes and loop seams at two frame rates', () => {
  const files = Array.from({ length: 48 }, (_, i) => ({ name: 'ink_' + (1001 + i) + '.png' }))
  files.splice(16, 1)
  files.reverse()
  const hold = numbered(files)
  assert.deepEqual(hold.missing, [1017])
  assert.equal(hold.order[16], hold.order[15])
  const blank = numbered(files, 'blank')
  assert.equal(blank.order[16], null)
  const s = location()
  s.images = Array.from({ length: 50 }, (_, i) => png(i))
  s.cards = [{ ...s.cards[0], sequence: blank.order.map((file, i) => (file ? i + 2 : null)), step: 2 }]
  const clean = cleanStage(s)
  for (const fps of [12, 24]) {
    const p = parseProject(serialize({ ...createProject('Ink', 640, 360, 100, fps), stage: clean }))
    const current = f => worldCard(p.stage, p.stage.cards[0], f)
    for (const f of [1, 2, 97, 98]) assert.equal(p.stage.images[current(f).img], png(2))
    for (const f of [33, 34]) assert.equal(stageFaces(p.stage, s.eye, f, false).length, 0)
    p.stage.cards[0].sequenceOnce = true
    assert.equal(p.stage.images[current(97).img], png(49))
  }
  assert.throws(() => numbered([...files, files[0]]), /duplicate/)
  assert.throws(() => numbered([...files, { name: 'ink_9999.png' }]), /480/)
  assert.throws(() => numbered([...files, { name: 'ink_1099.jpg' }]), /sequence/)
  s.cards[0].sequence = [111]
  assert.throws(() => validateStage(s), /sequence/)
})

test('a seam audit separates interior pinholes, antialiasing and the minimum uniform edge crop', () => {
  const data = new Uint8ClampedArray(8 * 8 * 4).fill(255)
  const check = () => alphaReport(data, 8, 8)
  assert.equal(check().first, null)
  for (const i of [3, 11, 19, 20, 37]) data[4 * i + 3] = 0
  data[4 * 38 + 3] = 254
  assert.deepEqual(check(), { first: [3, 0], edge: 4, holes: 1, margin: 3 })
  assert.deepEqual(alphaReport(data, 8, 8, 255), { first: [3, 0], edge: 4, holes: 2, margin: 3 })
})
