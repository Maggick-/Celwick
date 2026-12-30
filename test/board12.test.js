import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject } from '../src/model.js'
import { compile, addSource, newBoard, boardText, parseBoard, relink } from '../src/sequence.js'
import { freshReview, readReview, revise, reviseField } from '../src/review.js'
import { conform, readOtio, writeOtio, suggestions } from '../src/otio.js'

function edit() {
  const b = addSource(
    addSource(newBoard(), createProject('Portrait & test')),
    createProject('Line', 1280, 720, 48, 30)
  )
  b.cuts[0] = {
    ...b.cuts[0],
    first: 7,
    last: 18,
    note: 'Hold',
    review: { ...freshReview(), state: 'approved', comment: 'Timing works' }
  }
  b.cuts[1] = { ...b.cuts[1], first: 11, last: 40, note: 'Turn' }
  b.cuts.push({ ...b.cuts[0], first: 31, last: 36 })
  return b
}

test('trims and relinking invalidate only affected cuts, with independent decision history', () => {
  const old = edit()
  const altered = reviseField(old.cuts[0], 'last', 15)
  assert.equal(altered.review.state, 'review')
  assert.equal(old.cuts[0].review.state, 'approved')
  assert.equal(altered.review.history[0].last, 18)
  const next = relink(old, old.cuts[0].id, createProject('New'))
  const restored = compile(parseBoard(boardText(next)))
  assert.deepEqual(
    restored.spans.map(s => s.review.number),
    [2, 1, 2]
  )
  assert.deepEqual(
    restored.spans.map(s => s.review.state),
    ['review', 'draft', 'review']
  )
  assert.equal(restored.spans[2].review.history[0].comment, 'Timing works')
  let latest = old.cuts[1]
  for (let i = 0; i < 15; i++) latest = revise(latest)
  assert.equal(readReview(latest.review).history.length, 12)
  latest.review.history[0].state = 'bad state'
  assert.throws(() => readReview(latest.review), /Invalid shot/)
})

test('one-track OTIO keeps exact 24/30 fps in and out points, notes and shared sources', () => {
  const b = edit(),
    text = writeOtio(b)
  const json = JSON.parse(text),
    clips = json.tracks.children[0].children
  assert.equal(clips[0].source_range.start_time.value, 6)
  assert.equal(clips[1].source_range.duration.rate, 30)
  assert.equal(clips[1].markers[0].name, 'Turn')
  assert.equal(clips[2].media_references.DEFAULT_MEDIA.target_url, 'cw-01-Portrait-test.webm')
  assert.ok(!text.includes('"layers":'))
  const plan = readOtio(text)
  const next = conform(plan, suggestions(plan, b.sources))
  assert.equal(next.sources.length, 2)
  assert.equal(compile(next).length, 42)
  assert.deepEqual(
    next.cuts.map(s => [s.first, s.last, s.note]),
    [
      [7, 18, 'Hold'],
      [11, 40, 'Turn'],
      [31, 36, 'Hold']
    ]
  )
  assert.equal(next.cuts[0].review.state, 'approved')
  clips.reverse()
  clips[0].source_range.start_time.value = 29
  const changed = readOtio(JSON.stringify(json))
  const result = conform(changed, suggestions(changed, b.sources))
  assert.equal(result.cuts[0].first, 30)
  assert.equal(result.cuts[0].review.state, 'review')
  assert.equal(result.cuts[2].review.state, 'approved')
})

test('OTIO Clip.1 reference origins and Clip.2 metadata-free mapping preserve timing across a nonzero media start', () => {
  const b = edit(),
    data = JSON.parse(writeOtio(b))
  const clips = data.tracks.children[0].children
  for (const c of clips) {
    const ref = c.media_references.DEFAULT_MEDIA
    delete ref.metadata
    delete c.metadata
    ref.target_url = 'file:///Example/' + (c.name === 'Line' ? 'Line.mov' : 'Portrait.mov')
    ref.available_range.start_time.value = 1000
    c.source_range.start_time.value += 1000
    if (c.name === 'Line') {
      c.OTIO_SCHEMA = 'Clip.1'
      c.media_reference = ref
      delete c.active_media_reference_key
      delete c.media_references
    }
  }
  const plan = readOtio(JSON.stringify(data))
  const links = suggestions(plan, b.sources)
  assert.equal(links[0], undefined)
  assert.equal(links[1], b.sources[1])
  assert.throws(() => conform(plan, links), /Relink/)
  const result = conform(plan, b.sources)
  assert.equal(compile(result).length, 42)
  assert.equal(result.cuts[1].note, 'Turn')
  assert.ok(!boardText(result).includes('file:///'))
})

test('OTIO rejects missing or short media, trims, transitions and corrupt times without changing the board', () => {
  const b = edit(),
    before = boardText(b),
    data = JSON.parse(writeOtio(b))
  const plan = readOtio(JSON.stringify(data))
  assert.throws(() => conform(plan, []), /Relink/)
  assert.throws(() => conform(plan, [{ id: 'a', project: createProject('A', 64, 64, 1) }]), /too short/)
  const track = data.tracks.children[0]
  track.source_range = track.children[1].source_range
  assert.throws(() => readOtio(JSON.stringify(data)), /trim/)
  track.source_range = null
  track.children[0].OTIO_SCHEMA = 'Transition.1'
  assert.throws(() => readOtio(JSON.stringify(data)), /straight cuts/)
  track.children[0].OTIO_SCHEMA = 'Clip.2'
  track.children[0].source_range.start_time.rate = 0
  assert.throws(() => readOtio(JSON.stringify(data)), /Invalid OTIO time/)
  assert.equal(boardText(b), before)
})

test('a stale editorial approval cannot override changes to a relinked project', () => {
  const b = edit()
  const exported = readOtio(writeOtio(b))
  const updated = parseBoard(boardText(relink(b, b.sources[0].id, createProject('New opening'))))
  const returned = conform(exported, suggestions(exported, updated.sources))
  assert.equal(returned.cuts[0].review.state, 'review')
  assert.equal(returned.cuts[2].review.state, 'review')
  assert.equal(returned.cuts[1].review.state, 'draft')
})

test('poster survives editorial round trips until trimmed away and OTIO start time is retained', () => {
  const b = edit()
  b.cuts[0].poster = 15
  b.cuts[0].note = '  Fade in\nCue'
  const raw = JSON.parse(writeOtio(b))
  raw.global_start_time.value = 86400
  const plan = readOtio(JSON.stringify(raw))
  const next = parseBoard(boardText(conform(plan, suggestions(plan, b.sources))))
  assert.equal(next.cuts[0].poster, 15)
  assert.equal(next.cuts[0].note, b.cuts[0].note)
  assert.equal(JSON.parse(writeOtio(next)).global_start_time.value, 86400)
  assert.equal(reviseField(next.cuts[0], 'last', 14).poster, undefined)
})
