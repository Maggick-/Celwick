import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createProject,
  parseProject,
  serialize,
  layer,
  defaultPose,
  editRow,
  addStroke,
  drawing,
  keyPose,
  poseAt
} from '../src/model.js'
import {
  expressionDemo,
  worldMatrix,
  parentMatrix,
  transformPoint,
  inverse,
  movePivot,
  reparent,
  removeLayer,
  copyLayer,
  copyCel,
  nameDrawing,
  expose,
  detach,
  forget,
  exportRig,
  importRig
} from '../src/rig.js'

const stroke = { tool: 'brush', color: '#372718', points: [[642, 401, 1]], size: 5, opacity: 100 }
const roundTrip = p => parseProject(serialize(p))
function close(a, b) {
  assert.equal(a.length, b.length)
  for (const [i, v] of a.entries()) assert.ok(Math.abs(v - b[i]) < 1e-7, v + ' differs from ' + b[i])
}
function fixture() {
  const p = createProject()
  p.layers.push(layer('Child'), layer('Grandchild'))
  p.layers[1].parent = p.layers[0].id
  p.layers[2].parent = p.layers[1].id
  p.layers[0].pivot = { x: 240, y: 80 }
  keyPose(p.layers[0], 1, { angle: 60, scale: 145, x: 25, y: 12 })
  keyPose(p.layers[1], 1, {
    angle: -5,
    x: -120,
    scale: 84,
    ease: 'curve',
    curve: [0.3, 0.4, 0.6, 0.8],
    bend: 120
  })
  keyPose(p.layers[1], 31, { angle: 75, y: 125, scale: 199 })
  return p
}

test('a real v1 project gains stable independent IDs without changing its picture', () => {
  const source = {
    version: 1,
    name: 'Archive',
    width: 1280,
    height: 720,
    length: 48,
    fps: 24,
    background: null,
    layers: [
      {
        name: 'Bird',
        visible: true,
        locked: false,
        opacity: 100,
        color: '#457189',
        cels: { 1: { strokes: [stroke] }, 2: { strokes: [stroke] } },
        keys: { 1: { ...defaultPose, x: 15, angle: 90 } }
      }
    ]
  }
  const p = parseProject(JSON.stringify(source)),
    row = p.layers[0]
  assert.equal(p.version, 5)
  assert.ok(row.id && row.cels[1].id)
  assert.notEqual(row.cels[1].id, row.cels[2].id)
  assert.equal(row.parent, null)
  assert.deepEqual(row.library, [])
  close(transformPoint(worldMatrix(p, 0, 1), [650, 360]), [655, 370])
  assert.deepEqual(roundTrip(p), p)
})

test('nested poses follow parent previews and invert back to the drawing', () => {
  const p = fixture(),
    frame = 17
  close(parentMatrix(p, 2, frame), worldMatrix(p, 1, frame))
  const m = worldMatrix(p, 2, frame)
  close(transformPoint(inverse(m), transformPoint(m, [330, 482])), [330, 482])
  const preview = { ...poseAt(p.layers[0], frame), angle: 85 }
  const q = editRow(p, 0, r => keyPose(r, frame, preview))
  close(worldMatrix(p, 2, frame, { index: 0, pose: preview }), worldMatrix(q, 2, frame))
  close(worldMatrix(p, 0, frame, preview), worldMatrix(q, 0, frame))
  assert.notDeepEqual(worldMatrix(q, 2, frame), m)
  assert.throws(() => inverse([0, 0, 0, 0, 0, 0]))
})

test('change parent, move pivot and remove a parent at a bent tween without a visible jump', () => {
  const p = fixture(),
    f = 16,
    m = worldMatrix(p, 2, f)
  const q = reparent(p, 1, null, f)
  close(worldMatrix(q, 2, f), m)
  const r = movePivot(q, 1, { x: 71, y: -59 }, f)
  close(worldMatrix(r, 2, f), m)
  const s = reparent(r, 1, p.layers[0].id, f)
  close(worldMatrix(s, 2, f), m)
  assert.deepEqual(Object.keys(s.layers[1].keys), ['1', '31'])
  assert.equal(q.layers[1].pivot, null)
  s.layers[2].mask = s.layers[1].id
  s.layers[2].invert = true
  const removed = removeLayer(s, 1, f)
  close(worldMatrix(removed, 1, f), m)
  assert.equal(removed.layers[1].parent, p.layers[0].id)
  assert.equal(removed.layers[1].mask, null)
  assert.equal(removed.layers[1].invert, false)
  assert.deepEqual(roundTrip(removed), removed)
})

test('bad links, pivots, locks, missing parents and deep cycles fail before a commit', () => {
  const p = fixture()
  assert.throws(() => reparent(p, 0, p.layers[2].id))
  assert.throws(() => reparent(p, 0, p.layers[0].id))
  assert.throws(() => reparent(p, 0, 'absent'))
  assert.throws(() => movePivot(p, 0, { x: 0, y: Infinity }))
  for (const changes of [
    { id: p.layers[1].id },
    { parent: 'absent' },
    { parent: p.layers[2].id },
    { parent: p.layers[0].id },
    { pivot: { x: 1 } },
    { library: [{ name: 'Bad', strokes: [] }] }
  ])
    assert.throws(() => roundTrip(editRow(p, 0, r => Object.assign(r, changes))))
  const bad = expressionDemo()
  bad.layers[1].cels[14] = { ...bad.layers[1].cels[14], strokes: [] }
  assert.throws(() => roundTrip(bad), /Conflicting/)
  p.layers[1].locked = true
  assert.throws(() => removeLayer(p, 0), /Unlock/)
  assert.throws(() => nameDrawing(p.layers[1], 1, 'Sad'), /Unlock/)
  assert.equal(p.layers.length, 3)
})

test('Sidelong Glance plays the blink and moves eyes and mouth around the neck', () => {
  const p = expressionDemo()
  assert.equal(drawing(p.layers[0], 10).name, 'Blink')
  assert.equal(drawing(p.layers[0], 12).name, 'Side glance')
  close(transformPoint(worldMatrix(p, 2, 20), [614, 510]), [614, 510])
  for (let f = 1; f <= 48; f++) {
    close(worldMatrix(p, 0, f), worldMatrix(p, 2, f))
    close(worldMatrix(p, 1, f), worldMatrix(p, 2, f))
  }
  assert.notDeepEqual(worldMatrix(p, 1, 1), worldMatrix(p, 1, 18))
  assert.deepEqual(roundTrip(p), p)
})

test('an edit on a linked hold reaches every use and survives save, while detached art stays independent', () => {
  const p = expressionDemo(),
    base = p.layers[1].cels[14]
  const a = editRow(p, 1, r => expose(r, 43, base.id))
  const b = editRow(a, 1, r => detach(r, 43))
  const q = roundTrip(editRow(b, 1, r => addStroke(r, 15, stroke)))
  const row = q.layers[1]
  assert.equal(row.cels[15], undefined)
  assert.equal(row.cels[14], row.cels[20])
  assert.equal(row.cels[14], row.library[1])
  assert.equal(row.cels[14].strokes.length, base.strokes.length + 1)
  assert.notEqual(row.cels[43].id, base.id)
  assert.deepEqual(row.cels[43].strokes, base.strokes)
  assert.equal(row.cels[43].name, undefined)
  assert.equal(p.layers[1].cels[43], undefined)
  const copy = copyLayer(row)
  assert.notEqual(copy.id, row.id)
  assert.equal(copy.cels[14], copy.cels[20])
  assert.notEqual(copy.cels[14].id, base.id)
  assert.notEqual(copyCel(base).id, base.id)
})

test('library retains an unexposed drawing and allows linked swaps or independent copies', () => {
  const p = createProject(),
    row = p.layers[0]
  nameDrawing(row, 1, 'Open')
  const id = row.cels[1].id
  delete row.cels[1]
  const restored = roundTrip(p).layers[0]
  expose(restored, 2, id)
  expose(restored, 6, id, false)
  expose(restored, 11, id)
  assert.equal(restored.cels[2], restored.cels[11])
  assert.notEqual(restored.cels[2].id, restored.cels[6].id)
  nameDrawing(restored, 4, 'Talking')
  assert.equal(restored.cels[11].name, 'Talking')
  assert.throws(() => nameDrawing(restored, 6, 'Talking'))
  forget(restored, id)
  assert.equal(restored.library.length, 0)
  assert.equal(restored.cels[2].name, undefined)
  assert.equal(restored.cels[2], restored.cels[11])
})

test('template instances rebase nested poses, remap masks, resolve swatches and never share IDs', () => {
  const p = fixture(),
    f = 12
  p.layers[1].mask = p.layers[0].id
  p.layers[2].mask = p.layers[1].id
  p.layers[2].cels[1].strokes = [{ ...stroke, swatch: p.palette[3].id }]
  nameDrawing(p.layers[2], 1, 'Linked')
  expose(p.layers[2], 12, p.layers[2].library[0].id)
  const text = exportRig(p, 1, f)
  const start = createProject('New', 1280, 720, 12)
  const a = importRig(start, text)
  const b = importRig(a.project, text)
  const result = roundTrip(b.project)
  assert.equal(a.index, 0)
  assert.equal(result.layers.length, 5)
  assert.equal(result.length, 48)
  assert.equal(result.layers[0].parent, null)
  assert.equal(result.layers[0].mask, null)
  assert.equal(result.layers[1].mask, result.layers[0].id)
  assert.equal(result.layers[3].parent, result.layers[2].id)
  assert.notEqual(result.layers[1].cels[1].id, result.layers[3].cels[1].id)
  assert.equal(result.layers[1].cels[1], result.layers[1].cels[12])
  assert.equal(result.layers[1].cels[1].strokes[0].color, p.palette[3].color)
  assert.equal(result.layers[1].cels[1].strokes[0].swatch, undefined)
  close(worldMatrix(result, 1, f), worldMatrix(p, 2, f))
  assert.throws(() => importRig(start, serialize(p)))
  assert.throws(() => importRig(start, 'not JSON'))
  assert.throws(() => importRig(start, JSON.stringify({ ...JSON.parse(text), rigRoot: 'unknown' })))
})

test('vector templates fit a new aspect ratio and keep local pivot and artwork aligned', () => {
  const text = exportRig(expressionDemo(), 2)
  const { project, index } = importRig(createProject('Square', 640, 640), text)
  assert.equal(index, 2)
  assert.deepEqual(project.layers[index].pivot, { x: 307, y: 395 })
  const pt = project.layers[index].cels[1].strokes[0].points[0]
  assert.deepEqual(pt, [245, 321.5, 1])
})
