import { stageFaces, eyeAt, focal } from './cards.js'
import { lensRender, clearLensBuffers } from './camera20-render.js'

// Isolate the perspective buffer from the editor's 2D rendering context.
// Use premultiplied textures, a depth test and far-to-near alpha compositing.
const vert = `
attribute vec3 pos;
attribute vec3 uv;
uniform vec2 lens;
varying vec3 mapping;
void main(){
 gl_Position=vec4(pos.xy*lens,pos.z-0.06,pos.z);
 mapping=uv;
}`
const frag = `
precision highp float;
uniform sampler2D base;
uniform sampler2D mask;
uniform float glow,alpha,limit,shade;
uniform vec2 sheet;
uniform vec4 spill;
uniform bool shadow;
varying vec3 mapping;
void main(){
 if(mapping.z<0.03 || 1./gl_FragCoord.w>limit)discard;
 vec2 t=mapping.xy/mapping.z;
 if(t.x<0.||t.x>1.||t.y<0.||t.y>1.)discard;
 t.x=sheet.x+sheet.y*t.x;
 vec4 c;
 if(shadow||spill.w>0.){
   vec2 r=(t-.5)*2.;
   float a=max(0.,1.-dot(r,r));
   c=shadow ? vec4(.035,.025,.08,1.)*a*a : vec4(spill.rgb,1.)*min(1.,spill.w*a*a);
 }else{
   c=texture2D(base,t);
   if(glow>0.){
     vec4 l=texture2D(mask,t);
     c.rgb=min(vec3(c.a),c.rgb+glow*l.rgb*c.a*vec3(1.,.68,.31));
   }
 }
 c.rgb*=shade;
 c*=alpha;
 if(c.a<.001)discard;
 gl_FragColor=c;
}`
function gpu(canvas) {
  const g = canvas.getContext('webgl', {
    premultipliedAlpha: true,
    antialias: true,
    preserveDrawingBuffer: true
  })
  if (!g) return null
  const program = g.createProgram()
  for (const [kind, code] of [
    [g.VERTEX_SHADER, vert],
    [g.FRAGMENT_SHADER, frag]
  ]) {
    const shader = g.createShader(kind)
    g.shaderSource(shader, code)
    g.compileShader(shader)
    if (!g.getShaderParameter(shader, g.COMPILE_STATUS)) return null
    g.attachShader(program, shader)
    g.deleteShader(shader)
  }
  g.linkProgram(program)
  if (!g.getProgramParameter(program, g.LINK_STATUS)) return null
  g.useProgram(program)
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
  for (const [name, count, offset] of [
    ['pos', 3, 0],
    ['uv', 3, 12]
  ]) {
    const loc = g.getAttribLocation(program, name)
    g.enableVertexAttribArray(loc)
    g.vertexAttribPointer(loc, count, g.FLOAT, false, 24, offset)
  }
  const u = Object.fromEntries(
    ['lens', 'base', 'mask', 'alpha', 'glow', 'shadow', 'sheet', 'spill', 'limit', 'shade'].map(k => [
      k,
      g.getUniformLocation(program, k)
    ])
  )
  g.uniform1i(u.base, 0)
  g.uniform1i(u.mask, 1)
  g.enable(g.BLEND)
  g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
  g.enable(g.DEPTH_TEST)
  g.depthFunc(g.LEQUAL)
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const textures = new Map()
  const cap = g.getParameter(g.MAX_TEXTURE_SIZE)
  let area = 0
  const empty = g.createTexture()
  g.bindTexture(g.TEXTURE_2D, empty)
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4))
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
  function bind(i, img) {
    g.activeTexture(g.TEXTURE0 + i)
    if (!img) {
      g.bindTexture(g.TEXTURE_2D, empty)
      return
    }
    let tex = textures.get(img)
    if (!tex) {
      tex = g.createTexture()
      g.bindTexture(g.TEXTURE_2D, tex)
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
        g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE)
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img)
      area += img.width * img.height
    } else {
      textures.delete(img)
      g.bindTexture(g.TEXTURE_2D, tex)
    }
    textures.set(img, tex)
  }
  return {
    draw(faces, imgs, W, H, F) {
      if (g.isContextLost() || imgs.some(i => i.width > cap || i.height > cap)) return
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      g.viewport(0, 0, W, H)
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
      g.uniform2f(u.lens, (2 * F) / W, (2 * F) / H)
      const counts = faces.map(a => (a.mesh ? a.mesh.triangles.length * 3 : 4))
      const data = new Float32Array(counts.reduce((a, b) => a + b, 0) * 6)
      let start = 0
      for (const a of faces) {
        const source = a.mesh || a
        const push = k => {
          data.set(source.q[k], start)
          data.set(source.uv?.[k] || defaultUV[k], start + 3)
          start += 6
        }
        if (a.mesh) for (const tri of a.mesh.triangles) for (const k of tri) push(k)
        else for (let k = 0; k < 4; k++) push(k)
      }
      g.bufferData(g.ARRAY_BUFFER, data, g.STREAM_DRAW)
      start = 0
      for (const [i, a] of faces.entries()) {
        bind(0, imgs[a.tex])
        bind(1, imgs[a.emit])
        const inset = a.count > 1 ? 0.5 / imgs[a.tex].width : 0
        g.uniform2f(u.sheet, a.tile / a.count + inset, 1 / a.count - 2 * inset)
        g.uniform1f(u.alpha, a.alpha)
        g.uniform1f(u.glow, a.emit === undefined ? 0 : a.glow)
        g.uniform1f(u.limit, a.limit ?? 1e5)
        g.uniform1f(u.shade, a.shade ?? 1)
        g.uniform1i(u.shadow, Number(a.mode === 'shadow'))
        const light = a.mode === 'spill'
        g.uniform4f(u.spill, ...(a.tint || [0, 0, 0]), a.strength || 0)
        if (light) {
          g.depthMask(false)
          g.blendFunc(g.ONE, g.ONE)
        }
        if (a.depthOnly) g.colorMask(false, false, false, false)
        g.drawArrays(a.mesh ? g.TRIANGLES : g.TRIANGLE_FAN, start, counts[i])
        if (a.depthOnly) g.colorMask(true, true, true, true)
        start += counts[i]
        if (light) {
          g.depthMask(true)
          g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
        }
      }
      while (textures.size && area > 48e6) {
        const [img, tex] = textures.entries().next().value
        textures.delete(img)
        g.deleteTexture(tex)
        area -= img.width * img.height
      }
      if (g.isContextLost() || g.getError() !== g.NO_ERROR) return
      return canvas
    },
    clear() {
      for (const tex of textures.values()) g.deleteTexture(tex)
      textures.clear()
      area = 0
    }
  }
}

// Software fallback. Solve the ray/rectangle intersection at each pixel using
// the three reciprocal basis vectors of [right, down, top-left].
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]
const sub = (a, b) => a.map((v, i) => v - b[i])
const defaultUV = [
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1]
]
const raw = new WeakMap()
function texture(image) {
  if (!image) return
  if (!raw.has(image)) {
    const { width, height } = image,
      c = Object.assign(document.createElement('canvas'), { width, height })
    const g = c.getContext('2d')
    g.drawImage(image, 0, 0)
    raw.set(image, g.getImageData(0, 0, width, height))
    c.width = 0
  }
  return raw.get(image)
}
function sample(t, x, y) {
  return (
    4 *
    (Math.min(t.width - 1, Math.floor(x * t.width)) +
      Math.min(t.height - 1, Math.floor(y * t.height)) * t.width)
  )
}
// A mesh triangle uses the same ray / plane solve as a flat card. Build
// its fourth vertex only for conservative bounds, then reject the far half.
function* planes(faces) {
  for (const face of faces) {
    if (!face.mesh) {
      yield face
      continue
    }
    const { q, uv, triangles } = face.mesh
    for (const [i, j, k] of triangles) {
      if (q[i][2] < 0.03 && q[j][2] < 0.03 && q[k][2] < 0.03) continue
      const fourth = q[i].map((n, axis) => q[j][axis] + q[k][axis] - n)
      yield { ...face, tri: true, q: [q[i], q[j], fourth, q[k]], uv: [uv[i], uv[j], null, uv[k]] }
    }
  }
}
let cpu
export function software(faces, imgs, W, H, F, data) {
  let g
  if (!data) {
    cpu ??= document.createElement('canvas')
    if (cpu.width !== W || cpu.height !== H) {
      cpu.width = W
      cpu.height = H
    }
    g = cpu.getContext('2d')
  }
  const frame = data ? null : g.createImageData(W, H),
    pix = frame?.data,
    depth = data?.depth || new Float32Array(W * H)
  depth.fill(Infinity)
  for (const a of planes(faces)) {
    const [o, r, , b] = a.q,
      du = sub(r, o),
      dv = sub(b, o)
    const A = cross(dv, o),
      B = cross(o, du),
      C = cross(du, dv)
    const D = o[0] * C[0] + o[1] * C[1] + o[2] * C[2]
    if (Math.abs(D) < 1e-12) continue
    const t = texture(imgs[a.tex]),
      mask = texture(imgs[a.emit])
    const oa = a.uv?.[0],
      right = oa && sub(a.uv[1], oa),
      down = oa && sub(a.uv[3], oa)
    const limit = a.limit ?? Infinity
    const spill = a.mode === 'spill'
    let x0 = 0,
      y0 = 0,
      x1 = W,
      y1 = H
    const corners = a.tri ? [o, r, b] : a.q
    if (corners.every(pt => pt[2] > 0.03)) {
      const xs = corners.map(([x, , z]) => W / 2 + (F * x) / z),
        ys = corners.map(([, y, z]) => H / 2 - (F * y) / z)
      x0 = Math.max(0, Math.floor(Math.min(...xs)))
      x1 = Math.min(W, Math.ceil(Math.max(...xs)))
      y0 = Math.max(0, Math.floor(Math.min(...ys)))
      y1 = Math.min(H, Math.ceil(Math.max(...ys)))
    }
    for (let y = y0; y < y1; y++) {
      const sy = H / 2 - y - 0.5,
        au = sy * A[1] + F * A[2],
        bu = sy * B[1] + F * B[2],
        cu = sy * C[1] + F * C[2]
      for (let x = x0; x < x1; x++) {
        const index = y * W + x,
          sx = x + 0.5 - W / 2,
          den = sx * C[0] + cu
        const z = (F * D) / den
        if (!(z >= 0.03 && Number.isFinite(z) && z <= depth[index] + 0.00001 && z <= limit)) continue
        const u = (sx * A[0] + au) / den,
          v = (sx * B[0] + bu) / den
        if (u < 0 || u >= 1 || v < 0 || v >= 1 || (a.tri && u + v > 1)) continue
        let tx = u,
          ty = v
        if (oa) {
          const w = oa[2] + right[2] * u + down[2] * v
          if (w < 0.03) continue
          tx = (oa[0] + right[0] * u + down[0] * v) / w
          ty = (oa[1] + right[1] * u + down[1] * v) / w
          if (tx < 0 || tx > 1 || ty < 0 || ty > 1) continue
        }
        tx = (a.tile + tx) / a.count
        const at = t ? sample(t, tx, ty) : 0,
          m = mask ? sample(mask, tx, ty) : 0
        let alpha =
          a.alpha * (t ? t.data[at + 3] / 255 : Math.max(0, 1 - (u * 2 - 1) ** 2 - (v * 2 - 1) ** 2) ** 2)
        if (spill) alpha = Math.min(a.alpha, alpha * a.strength)
        if (alpha < 0.001) continue
        if (a.depthOnly) {
          if (!spill) depth[index] = z
          continue
        }
        if (data) {
          depth[index] = z
          data.ids[index] = a.index + 1
          data.alpha[index] = Math.round(alpha * 255)
          continue
        }
        const offset = index * 4,
          under = ((spill ? 1 : 1 - alpha) * pix[offset + 3]) / 255,
          opacity = Math.min(1, under + alpha)
        for (let j = 0; j < 3; j++) {
          const c = t ? t.data[at + j] : spill ? a.tint[j] * 255 : [9, 6, 20][j]
          const light = mask
            ? ((a.glow * mask.data[m + j] * mask.data[m + 3]) / 255) * [1, 0.68, 0.31][j]
            : 0
          pix[offset + j] =
            (Math.min(255, c + light) * (a.shade ?? 1) * alpha + pix[offset + j] * under) / opacity
        }
        pix[offset + 3] = opacity * 255
        if (!spill) depth[index] = z
      }
    }
  }
  if (data) return data
  g.putImageData(frame, 0, 0)
  return cpu
}
let engine
export function clearStageTextures() {
  engine?.clear()
  clearLensBuffers()
}
function textureList(stage, images) {
  const imgs = stage.images.map(src => images.get(src))
  if (imgs.some(i => !i)) throw Error('Load all card textures before rendering.')
  return imgs
}
function renderer(p, eye, images) {
  const imgs = textureList(p.stage, images)
  if (engine === undefined) engine = gpu(document.createElement('canvas'))
  const args = [imgs, p.width, p.height, focal(p.width, eye.fov)]
  return faces => engine?.draw(faces, ...args) || software(faces, ...args)
}
export function renderStage(g, p, f, front, images, transform) {
  const s = p.stage
  if (!s?.enabled) return
  const eye = eyeAt(s, f)
  const faces = stageFaces(s, eye, f, front)
  if (faces.length) lensRender(g, p, f, faces, renderer(p, eye, images), transform)
}
export function renderHoldout(g, p, f, images, transform, limit, uid) {
  const s = p.stage,
    eye = eyeAt(s, f)
  const faces = []
  for (const front of [false, true])
    for (const face of stageFaces(s, eye, f, front, true)) {
      if (face.mode === 'shadow' || face.mode === 'spill') continue
      const card = s.cards[face.index]
      if (uid && uid === card.uid) faces.push(face)
      else if (!card.matteOnly) {
        if (limit !== undefined) faces.push({ ...face, limit })
        else if (front) faces.push(face)
      }
    }
  if (!faces.length) return
  faces.sort((a, b) => b.depth - a.depth)
  g.save()
  if (transform) g.transform(...transform)
  g.drawImage(renderer(p, eye, images)(faces), 0, 0)
  g.restore()
}

// IDs use the one-based card index. Depth is camera-space Z in metres.
// Ignore cast shadows and additive effects. Zero is reserved for no coverage.
export function dataPass(p, f, images, transform) {
  const { stage: s, width: w, height: h } = p
  const blank = () => ({
    depth: new Float32Array(w * h),
    ids: new Uint16Array(w * h),
    alpha: new Uint8ClampedArray(w * h)
  })
  const result = blank()
  if (!s?.enabled) return result
  const eye = eyeAt(s, f),
    imgs = textureList(s, images),
    F = focal(w, eye.fov)
  for (const front of [false, true]) {
    const faces = stageFaces(s, eye, f, front).filter(a => a.mode !== 'shadow' && a.mode !== 'spill')
    if (!faces.length) continue
    const layer = software(faces, imgs, w, h, F, blank())
    for (let i = 0; i < w * h; i++)
      if (layer.ids[i]) {
        result.depth[i] = layer.depth[i]
        result.ids[i] = layer.ids[i]
        result.alpha[i] = layer.alpha[i]
      }
  }
  if (!transform || transform.every((v, i) => v === [1, 0, 0, 1, 0, 0][i])) return result
  const [a, b, c, d, e, g] = transform,
    det = a * d - b * c
  const out = blank()
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - e,
        dy = y + 0.5 - g
      const u = Math.floor((d * dx - c * dy) / det),
        v = Math.floor((a * dy - b * dx) / det)
      if (u < 0 || u >= w || v < 0 || v >= h) continue
      const dest = y * w + x,
        src = v * w + u
      out.depth[dest] = result.depth[src]
      out.ids[dest] = result.ids[src]
      out.alpha[dest] = result.alpha[src]
    }
  return out
}
