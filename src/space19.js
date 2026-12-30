// Geometry and per-character stage placement. All distances are metres.
import { viewPoint } from './cards.js'

const RAD = Math.PI / 180
export const GRID = 16
const valid = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi
const label = x => typeof x === 'string' && x.length > 0 && x.length <= 100
const assert = (ok, field) => {
  if (!ok) throw Error('Invalid stage ' + field + '.')
}

export function validateSpace(stage, length = 480) {
  function keys(values, lo, hi) {
    if (values === undefined) return
    assert(values && typeof values === 'object' && !Array.isArray(values), 'depth or hinge keys')
    for (const [frame, value] of Object.entries(values))
      assert(/^[1-9]\d{0,2}$/.test(frame) && +frame <= length && valid(value, lo, hi), 'depth or hinge key')
  }
  if (stage.branches !== undefined) {
    const ids = new Set()
    assert(Array.isArray(stage.branches) && stage.branches.length <= 48, 'branch list')
    for (const b of stage.branches) {
      assert(label(b?.layer) && !ids.has(b.layer), 'branch reference')
      ids.add(b.layer)
      if (b.z !== undefined) assert(valid(b.z, 0.1, 200), 'branch depth')
      if (b.holdout !== undefined && b.holdout !== false) assert(label(b.holdout), 'holdout reference')
      keys(b.keys, 0.1, 200)
    }
  }
  for (const card of stage.cards) {
    const { hinge, relief, projector, spill, matteOnly } = card
    if (matteOnly !== undefined) assert(typeof matteOnly === 'boolean', 'matte')
    if (hinge !== undefined) {
      assert(valid(hinge?.angle, 0, 160) && valid(hinge?.lip, 0, 2), 'lid')
      keys(hinge.keys, 0, 160)
    }
    if (relief !== undefined)
      assert(
        valid(relief?.amount, -2, 2) &&
          Array.isArray(relief.values) &&
          relief.values.length === (GRID + 1) ** 2 &&
          relief.values.every(n => Number.isInteger(n) && valid(n, 0, 255)),
        'depth map'
      )
    if (projector !== undefined) {
      const eye = projector?.eye
      assert(
        valid(projector?.aspect, 0.01, 100) &&
          ['x', 'y', 'z'].every(k => valid(eye?.[k], -500, 500)) &&
          valid(eye.yaw, -1440, 1440) &&
          valid(eye.pitch, -90, 90) &&
          valid(eye.fov, 1, 178),
        'projector'
      )
    }
    if (spill !== undefined)
      assert(
        valid(spill?.floor, -250, 250) &&
          valid(spill?.radius, 0.01, 50) &&
          valid(spill?.power, 0, 300) &&
          typeof spill.color === 'string' &&
          /^#[\da-f]{6}$/i.test(spill.color),
        'light pool'
      )
  }
  return stage
}
export function trimSpace(stage, length) {
  const cut = obj =>
    obj?.keys
      ? { ...obj, keys: Object.fromEntries(Object.entries(obj.keys).filter(([f]) => +f <= length)) }
      : obj
  return {
    ...stage,
    ...(stage.branches ? { branches: stage.branches.map(cut) } : {}),
    cards: stage.cards.map(c => (c.hinge ? { ...c, hinge: cut(c.hinge) } : c))
  }
}

export function scalarAt(base, keys, f) {
  if (!keys) return base
  const frames = Object.keys(keys).map(Number)
  const l = frames.findLast(n => n <= f),
    r = frames.find(n => n > f)
  if (!l) return r ? keys[r] : base
  return !r ? keys[l] : keys[l] + ((keys[r] - keys[l]) * (f - l)) / (r - l)
}
function branchRule(p, index) {
  if (!p.stage?.enabled || !p.stage.branches?.length) return
  let row = p.layers[index],
    plane,
    holdout
  // A child can have its own matte and still inherit the parent's plane.
  for (let n = 0; row && n < p.layers.length; n++) {
    const b = p.stage.branches.find(b => b.layer === row.id)
    if (b) {
      if (b.z !== undefined || Object.keys(b.keys || {}).length) plane ??= b
      holdout ??= b.holdout
    }
    if (!row.parent || (plane && holdout !== undefined)) break
    row = p.layers.find(r => r.id === row.parent)
  }
  if (plane || holdout !== undefined) return { z: plane?.z, keys: plane?.keys, holdout }
}
export function branchAt(p, index, f) {
  const b = branchRule(p, index)
  if (b) return { z: scalarAt(b.z, b.keys, f), holdout: b.holdout }
}
// Independent particle layers inherit the emitter's sampled plane, including
// its parent keys, but must not inherit the 2D rig transformation again.
export function copyPlane(p, index, layer) {
  const b = branchRule(p, index)
  if (!b) return p
  const branches = p.stage.branches.filter(r => p.layers.some(l => l.id === r.layer))
  branches.push({ ...b, layer })
  return { ...p, stage: { ...p.stage, branches } }
}
export function branchProject(p, i, f) {
  const z = branchAt(p, i, f)?.z
  return z === undefined ? p : { ...p, stage: { ...p.stage, actorZ: z } }
}
export function holdoutProblems(p) {
  const warnings = []
  for (const b of p.stage?.branches || []) {
    if (!b.holdout) continue
    const row = p.layers.find(r => r.id === b.layer)
    if (!row) continue
    const card = p.stage.cards.find(c => c.uid === b.holdout)
    if (!card) warnings.push(row.name + ' · Missing holdout. Choose a replacement in Space.')
    else if (!card.visible) warnings.push(row.name + ' · Holdout “' + card.name + '” is hidden.')
  }
  return warnings
}
const offset = (a, b) => a.map((v, i) => v - b[i])
const plane = (a, b, c, u, v) => a.map((s, i) => s + u * (b[i] - s) + v * (c[i] - s))
const dotNormal = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]
const triangles = []
for (let y = 0; y < GRID; y++)
  for (let x = 0; x < GRID; x++) {
    const k = y * (GRID + 1) + x
    triangles.push([k, k + 1, k + GRID + 1], [k + GRID + 2, k + GRID + 1, k + 1])
  }
export function surfacePoint(surface, u, v) {
  const [o, r, , b] = surface.points
  if (!surface.mesh) return plane(o, r, b, u, v)
  const x = Math.min(GRID - 1, Math.floor(u * GRID)),
    y = Math.min(GRID - 1, Math.floor(v * GRID))
  const k = y * (GRID + 1) + x,
    a = u * GRID - x,
    d = v * GRID - y
  const p = surface.mesh.points
  return a + d <= 1
    ? plane(p[k], p[k + 1], p[k + GRID + 1], a, d)
    : plane(p[k + GRID + 2], p[k + GRID + 1], p[k + 1], 1 - a, 1 - d)
}
// Homogeneous coordinates are divided after perspective interpolation. This
// keeps a painting registered across differently tilted adjoining planes.
export function projectUV(projector, point) {
  const [x, y, z] = viewPoint(point, projector.eye)
  const k = 0.5 / Math.tan((projector.eye.fov * RAD) / 2)
  return [z / 2 + x * k, z / 2 - y * k * projector.aspect, z]
}

function displaced(surface, relief, projector, eye) {
  const [o, r, , b] = surface.points
  const normal = dotNormal(offset(r, o), offset(b, o))
  const k = relief.amount / (255 * (Math.hypot(...normal) || 1))
  const points = [],
    q = [],
    uv = []
  for (const [i, height] of relief.values.entries()) {
    const u = (i % (GRID + 1)) / GRID,
      v = Math.floor(i / (GRID + 1)) / GRID
    const p = plane(o, r, b, u, v).map((val, j) => val + normal[j] * height * k)
    points.push(p)
    q.push(viewPoint(p, eye))
    uv.push(projector ? projectUV(projector, p) : [u, v, 1])
  }
  return { points, uv, q, triangles }
}

export function shapeFaces(out, c, eye, f) {
  if (!c.hinge && !c.spill && !c.relief && !c.projector) return out
  function append(tex, points, mode, extra = {}) {
    const q = points.map(p => viewPoint(p, eye))
    if (q.every(p => p[2] < 0.03)) return
    out.push({
      tex,
      points,
      q,
      mode,
      depth: q.reduce((s, p) => s + p[2] / 4, 0),
      tile: 0,
      count: 1,
      alpha: c.opacity / 100,
      glow: 0,
      ...extra
    })
  }
  if (c.kind === 'box' && c.hinge) {
    // Rear edge runs from left to right. Positive angles lift the front lip.
    out = out.filter(a => a.mode !== 'top')
    const { angle, lip, keys } = c.hinge
    const a = scalarAt(angle, keys, f) * RAD,
      yaw = c.yaw * RAD
    const h = c.h,
      w = c.w / 2 + lip
    const point = (x, dist) => {
      const z = c.d / 2 - dist * Math.cos(a)
      return [
        c.x + Math.cos(yaw) * x + Math.sin(yaw) * z,
        c.y + h + dist * Math.sin(a),
        c.z + Math.cos(yaw) * z - Math.sin(yaw) * x
      ]
    }
    if (a > 0 && eye.y > c.y + h) {
      // A painted box has no unseen rear wall. Keep a shaded insert across
      // the rim so lifting its lid never reveals a floating panel of sky.
      const rim = (x, z) => [
        c.x + Math.cos(yaw) * x + Math.sin(yaw) * z,
        c.y + h,
        c.z + Math.cos(yaw) * z - Math.sin(yaw) * x
      ]
      const u = c.w / 2,
        v = c.d / 2
      append(c.top ?? c.img, [rim(-u, v), rim(u, v), rim(u, -v), rim(-u, -v)], 'inside', { shade: 0.2 })
    }
    append(c.top ?? c.img, [point(-w, 0), point(w, 0), point(w, c.d + lip), point(-w, c.d + lip)], 'top')
  }
  const face = out.find(a => a.mode === 'main')
  if (face) {
    if (c.projector) face.uv = face.points.map(p => projectUV(c.projector, p))
    if (c.relief?.amount) face.mesh = displaced(face, c.relief, c.projector, eye)
  }
  if (c.spill && c.spill.power && c.glow) {
    const { color, radius: r, power, floor } = c.spill
    const point = (x, z) => [c.x + x, floor + 0.003, c.z + z]
    const tint = color
      .slice(1)
      .match(/../g)
      .map(s => parseInt(s, 16) / 255)
    append(null, [point(-r, r), point(r, r), point(r, -r), point(-r, -r)], 'spill', {
      tint,
      strength: (power * c.glow) / 10000
    })
  }
  return out
}

// Clip each visible planar patch in homogeneous painting space. Returned
// polygons are exactly the parts of the card outside the projector frustum.
export function uncovered(face) {
  if (!face.uv) return []
  const { uv, points, triangles: polys } = face.mesh || face
  const holes = []
  const planes = [([, , z]) => z - 0.03, ([u]) => u, ([u, , z]) => z - u, ([, v]) => v, ([, v, z]) => z - v]
  for (const indices of polys || [[0, 1, 2, 3]]) {
    let inside = indices.map(i => ({ p: points[i], uv: uv[i] }))
    for (const dist of planes) {
      if (!inside.length) break
      const kept = [],
        missed = []
      let a = inside.at(-1)
      for (const b of inside) {
        const da = dist(a.uv),
          db = dist(b.uv)
        if (da < 0 !== db < 0) {
          const mix = (v, i) => v + ((b.p[i] - v) * da) / (da - db)
          const cut = { p: a.p.map(mix), uv: a.uv.map((v, i) => v + ((b.uv[i] - v) * da) / (da - db)) }
          missed.push(cut)
          kept.push(cut)
        }
        ;(db < 0 ? missed : kept).push(b)
        a = b
      }
      if (missed.length >= 3) holes.push(missed.map(v => v.p))
      inside = kept
    }
  }
  return holes
}
