import { stageFaces, eyeAt, focal } from './cards.js'

// Isolate the perspective buffer from the editor's 2D rendering context.
// Use premultiplied textures, a depth test and far-to-near alpha compositing.
const vert = `
attribute vec3 pos;
attribute vec2 uv;
uniform vec2 lens;
varying vec2 t;
void main(){
 gl_Position=vec4(pos.xy*lens,pos.z-0.06,pos.z);
 t=uv;
}`
const frag = `
precision highp float;
uniform sampler2D base;
uniform sampler2D mask;
uniform float glow,alpha;
uniform bool shadow;
varying vec2 t;
void main(){
 vec4 c;
 if(shadow){
   vec2 r=(t-.5)*2.;
   float a=max(0.,1.-dot(r,r));
   c=vec4(.035,.025,.08,1.)*a*a;
 }else{
   c=texture2D(base,t);
   if(glow>0.){
     vec4 l=texture2D(mask,t);
     c.rgb=min(vec3(c.a),c.rgb+glow*l.rgb*c.a*vec3(1.,.68,.31));
   }
 }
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
    ['uv', 2, 12]
  ]) {
    const loc = g.getAttribLocation(program, name)
    g.enableVertexAttribArray(loc)
    g.vertexAttribPointer(loc, count, g.FLOAT, false, 20, offset)
  }
  const u = Object.fromEntries(
    ['lens', 'base', 'mask', 'alpha', 'glow', 'shadow'].map(k => [k, g.getUniformLocation(program, k)])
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
      const data = new Float32Array(faces.length * 20)
      for (const [i, a] of faces.entries()) {
        const inset = a.count > 1 ? 0.5 / imgs[a.tex].width : 0
        for (const [k, p] of a.q.entries()) {
          const right = k === 1 || k === 2
          data.set(
            [...p, (a.tile + Number(right)) / a.count + (right ? -inset : inset), Number(k > 1)],
            20 * i + k * 5
          )
        }
      }
      g.bufferData(g.ARRAY_BUFFER, data, g.STREAM_DRAW)
      for (const [i, a] of faces.entries()) {
        bind(0, imgs[a.tex])
        bind(1, imgs[a.emit])
        g.uniform1f(u.alpha, a.alpha)
        g.uniform1f(u.glow, a.emit === undefined ? 0 : a.glow)
        g.uniform1i(u.shadow, Number(a.mode === 'shadow'))
        g.drawArrays(g.TRIANGLE_FAN, 4 * i, 4)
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
let cpu
export function software(faces, imgs, W, H, F) {
  cpu ??= document.createElement('canvas')
  if (cpu.width !== W || cpu.height !== H) {
    cpu.width = W
    cpu.height = H
  }
  const g = cpu.getContext('2d')
  const frame = g.createImageData(W, H),
    pix = frame.data,
    depth = new Float32Array(W * H)
  depth.fill(Infinity)
  for (const a of faces) {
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
    let x0 = 0,
      y0 = 0,
      x1 = W,
      y1 = H
    if (a.q.every(pt => pt[2] > 0.03)) {
      const xs = a.q.map(([x, , z]) => W / 2 + (F * x) / z),
        ys = a.q.map(([, y, z]) => H / 2 - (F * y) / z)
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
        if (!(z >= 0.03 && z <= depth[index] + 0.00001)) continue
        const u = (sx * A[0] + au) / den,
          v = (sx * B[0] + bu) / den
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue
        const tx = (a.tile + u) / a.count
        const at = t ? sample(t, tx, v) : 0,
          m = mask ? sample(mask, tx, v) : 0
        const alpha =
          a.alpha * (t ? t.data[at + 3] / 255 : Math.max(0, 1 - (u * 2 - 1) ** 2 - (v * 2 - 1) ** 2) ** 2)
        if (alpha < 0.001) continue
        const offset = index * 4,
          under = ((1 - alpha) * pix[offset + 3]) / 255,
          opacity = under + alpha
        for (let j = 0; j < 3; j++) {
          const c = t ? t.data[at + j] : [9, 6, 20][j]
          const light = mask
            ? ((a.glow * mask.data[m + j] * mask.data[m + 3]) / 255) * [1, 0.68, 0.31][j]
            : 0
          pix[offset + j] = (Math.min(255, c + light) * alpha + pix[offset + j] * under) / opacity
        }
        pix[offset + 3] = opacity * 255
        depth[index] = z
      }
    }
  }
  g.putImageData(frame, 0, 0)
  return cpu
}
let engine
export const clearStageTextures = () => engine?.clear()
export function renderStage(g, p, f, front, images, transform) {
  const s = p.stage
  if (!s?.enabled) return
  const eye = eyeAt(s, f)
  const faces = stageFaces(s, eye, f, front)
  if (!faces.length) return
  const imgs = s.images.map(src => images.get(src))
  if (imgs.some(i => !i)) throw Error('Load all card textures before rendering.')
  if (engine === undefined) engine = gpu(document.createElement('canvas'))
  const args = [faces, imgs, p.width, p.height, focal(p.width, eye.fov)]
  const canvas = engine?.draw(...args) || software(...args)
  g.save()
  if (transform) g.transform(...transform)
  g.drawImage(canvas, 0, 0)
  g.restore()
}
