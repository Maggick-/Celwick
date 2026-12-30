import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alignLine, defaults } from '../src/guides.js'

test('camera-space lines snap to either vanishing point, verticals, and off-canvas guides', () => {
  const frame = { width: 1000, height: 500 }
  const start = [500, 425]
  for (const [x, dx] of [
    [100, -200],
    [900, 200],
    [-500, -500]
  ]) {
    const options = x < 0 ? { ...defaults, left: x / 10 } : defaults
    const [endX, endY] = alignLine(start, [500 + dx, 322], frame, options)
    assert.ok(Math.abs((endX - 500) * -200 - (endY - 425) * (x - 500)) < 0.000001)
    assert.ok(Math.abs(endY - 322) < 4)
  }
  assert.deepEqual(alignLine(start, [503, 380], frame, defaults), [500, 380])
  assert.deepEqual(alignLine([100, 225], [103, 250], frame, defaults), [100, 250])
})
