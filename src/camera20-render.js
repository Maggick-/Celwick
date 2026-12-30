import { focal, surfaces, viewPoint, worldCard } from './cards.js'
import { cameraAt, effectAt, treatment } from './camera20.js'

// Keep the original full-depth renderer for untreated frames. Isolate only
// consecutive faces that share a treatment, preserving painter order and
// keeping a folded box in one pass whenever its faces are adjacent.
const buffers = {}
function scratch(name, width, height) {
  const c = (buffers[name] ??= document.createElement('canvas'))
  if (c.width !== width || c.height !== height) {
    c.width = width
    c.height = height
  }
  const g = c.getContext('2d')
  g.clearRect(0, 0, width, height)
  return g
}
export function clearLensBuffers() {
  for (const c of Object.values(buffers)) c.width = 0
}

function grade(source, o, fog) {
  if (!fog && !o.grade) return source
  const { width, height } = source
  const g = scratch('grade', width, height)
  g.drawImage(source, 0, 0)
  g.save()
  g.globalCompositeOperation = 'source-atop'
  for (const [color, amount] of [
    [o.mist, fog],
    [o.tint, o.grade / 100]
  ]) {
    if (!amount) continue
    g.globalAlpha = amount
    g.fillStyle = color
    g.fillRect(0, 0, width, height)
  }
  g.restore()
  return g.canvas
}

// Extend the edge before filtering to avoid a transparent frame around a
// wall that already covers the lens. Internal cutouts keep their own alpha.
function focus(source, blur) {
  if (!blur) return source
  const { width: w, height: h } = source
  const b = Math.ceil(3 * blur)
  const pad = scratch('pad', w + b * 2, h + b * 2)
  for (const [sx, sw, dx, dw] of [
    [0, 1, 0, b],
    [0, w, b, w],
    [w - 1, 1, w + b, b]
  ])
    for (const [sy, sh, dy, dh] of [
      [0, 1, 0, b],
      [0, h, b, h],
      [h - 1, 1, h + b, b]
    ])
      pad.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh)
  const g = scratch('blur', w, h)
  g.save()
  g.filter = 'blur(' + blur + 'px)'
  g.drawImage(pad.canvas, -b, -b)
  g.restore()
  return g.canvas
}

// Forward shutter. Every sample precedes the next integer frame, avoiding
// the next drawing, held-pose jump or camera cut. Keep current artwork even
// if a sequence swaps pictures and reproject only its geometry. Adapt the
// view coordinates to the renderer's original focal length during a zoom.
export function shutterFaces(s, f, time, faces, baseFov) {
  if (time < f || time >= f + 1) throw Error('A shutter sample must stay inside its frame.')
  const eye = cameraAt(s, time)
  const scale = focal(1, eye.fov) / focal(1, baseFov)
  const adapt = q => (scale === 1 ? q : q.map(([x, y, z]) => [x * scale, y * scale, z]))
  const cache = new Map()
  return faces.map(face => {
    const i = face.index
    if (!cache.has(i)) {
      const c = worldCard(s, s.cards[i], time)
      cache.set(i, surfaces(c, eye, time))
    }
    const sample = cache.get(i).find(a => a.mode === face.mode)
    if (!sample) return face
    return {
      ...face,
      q: adapt(sample.q),
      points: sample.points,
      uv: sample.uv,
      ...(sample.mesh && { mesh: { ...sample.mesh, q: adapt(sample.mesh.q) } })
    }
  })
}
// Held cards should preserve their exact colour. Accumulating the same
// image repeatedly in an 8-bit target would introduce quantisation noise.
function unchanged(faces, sample) {
  return faces.every((face, i) => {
    const a = face.mesh?.q || face.q
    const b = sample[i].mesh?.q || sample[i].q
    return a.length === b.length && a.every((v, j) => v.every((x, k) => x === b[j][k]))
  })
}
function expose(draw, p, f, faces, angle, eye) {
  if (!angle || f >= p.length) return draw(faces)
  const sample = i => shutterFaces(p.stage, f, f + ((i + 0.5) * angle) / (360 * 15), faces, eye.fov)
  const first = sample(0)
  if (unchanged(faces, first) && unchanged(faces, sample(7)) && unchanged(faces, sample(14)))
    return draw(faces)
  const g = scratch('shutter', p.width, p.height)
  // Fifteen equal taps sum to exactly 255 in an 8-bit additive buffer.
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.globalAlpha = 1 / 15
  for (let i = 0; i < 15; i++) {
    g.drawImage(draw(i ? sample(i) : first), 0, 0)
  }
  g.restore()
  return g.canvas
}
export function celLensActive(p, f) {
  if (!p.stage?.enabled) return false
  const o = effectAt(p.stage, f)
  return Boolean(o.blur || o.haze || o.grade)
}
export function celLens(g, source, p, f, z) {
  const o = effectAt(p.stage, f)
  const { fog, blur } = treatment(o, z, p.width)
  g.drawImage(focus(grade(source, o, fog), blur), 0, 0)
}
export function lensRender(g, p, f, faces, draw, transform) {
  if (!faces.length) return
  const s = p.stage
  const o = effectAt(s, f)
  g.save()
  if (transform) g.transform(...transform)
  if (!o.blur && !o.haze && !o.grade && !o.shutter) {
    g.drawImage(draw(faces), 0, 0)
    g.restore()
    return
  }
  const eye = cameraAt(s, f)
  const depths = new Map()
  const runs = []
  // The ordinary renderer draws the floor first and relies on its depth
  // buffer to reject distant surfaces. A filter needs a separate buffer.
  // Place the floor ahead of the distant sky and behind everything that
  // touches it, then restore intersecting prior geometry as a depth mask.
  const layers = faces.map(face => {
    let near = Infinity,
      far = -Infinity
    for (const point of face.mesh?.q || face.q) {
      near = Math.min(near, point[2])
      far = Math.max(far, point[2])
    }
    return { face, near, far, sort: Number.isFinite(face.depth) ? face.depth : far }
  })
  layers.sort((a, b) => b.sort - a.sort)
  for (const layer of layers) {
    const { face, far } = layer
    const i = face.index
    if (!depths.has(i)) {
      const c = worldCard(s, s.cards[i], f)
      const mid = [c.x, c.y + (c.kind === 'floor' ? 0 : c.h / 2), c.z]
      depths.set(i, treatment(o, viewPoint(mid, eye)[2], p.width))
    }
    const { fog, blur } = depths.get(i)
    const angle = s.cards[i].motionBlur ? o.shutter : 0
    const last = runs.at(-1)
    if (!last || last.fog !== fog || last.blur !== blur || last.angle !== angle)
      runs.push({ fog, blur, angle, faces: [], layers: [], far })
    const run = runs.at(-1)
    run.faces.push(face)
    run.layers.push(layer)
    run.far = Math.max(run.far, far)
  }
  const prior = []
  for (const run of runs) {
    const mask = prior.filter(v => v.near < run.far - 1e-5).map(v => v.mask)
    const render = mask.length ? batch => draw(mask.concat(batch)) : draw
    const source = expose(render, p, f, run.faces, run.angle, eye)
    g.drawImage(focus(grade(source, o, run.fog), run.blur), 0, 0)
    for (const { face, near } of run.layers)
      if (face.mode !== 'spill') prior.push({ near, mask: { ...face, depthOnly: true } })
  }
  g.restore()
}
