import { drawing, clamp } from './model.js'
import { onionSamples } from './onion.js'
import { celBounds, displayMatrix } from './drawing.js'
import { drawPart } from './scene.js'
import { renderGroups } from './effects.js'
import { groupOpacity } from './rig.js'
import { closeGaps } from './finish.js'

const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const images = new Map()
const cache = new Map()
let pixels = 0
export function resetCache() {
  cache.clear()
  pixels = 0
  images.clear()
}

async function decode(url) {
  if (images.has(url)) return
  const bytes = atob(url.slice(url.indexOf(',') + 1, url.indexOf(',') + 33))
  const header = new DataView(Uint8Array.from(bytes, c => c.charCodeAt(0)).buffer)
  if (
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(12) !== 0x49484452 ||
    header.getUint32(16) > 8192 ||
    header.getUint32(20) > 8192 ||
    header.getUint32(16) * header.getUint32(20) > 16777216
  )
    throw Error('Invalid embedded PNG or image too large.')
  const image = new Image()
  image.src = url
  await image.decode()
  images.set(url, image)
}
export async function loadImages(p) {
  const sources = new Set(
    p.layers.flatMap(r => [...Object.values(r.cels), ...r.library].map(c => c.image).filter(Boolean))
  )
  let area = 0
  for (const url of sources) {
    await decode(url)
    const img = images.get(url)
    area += img.width * img.height
    if (area > 48e6) throw Error('Imported artwork exceeds 48 megapixels.')
  }
}

export async function importImage(file, project, original = false) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 24 * 1024 * 1024)
    throw Error('Choose a PNG, JPEG or WebP image under 24 MiB.')
  const bmp = await createImageBitmap(file)
  if (original && (bmp.width > 8192 || bmp.height > 8192 || bmp.width * bmp.height > 16777216)) {
    bmp.close()
    throw Error('Backgrounds may be up to 8192 px per side and 16 megapixels in total.')
  }
  const { width: w, height: h } = original ? bmp : project
  const k = Math.min(w / bmp.width, h / bmp.height)
  const c = makeCanvas(w, h),
    g = c.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(bmp, (w - bmp.width * k) / 2, (h - bmp.height * k) / 2, bmp.width * k, bmp.height * k)
  bmp.close()
  return original ? { image: c.toDataURL(), width: w, height: h } : { image: c.toDataURL() }
}

function flood(g, x, y, color, opacity, tolerance = 0, outline, gap = 0) {
  const { width: w, height: h } = g.canvas
  if (x < 0 || x >= w || y < 0 || y >= h) return
  const start = Math.floor(y) * w + Math.floor(x)
  // Use the visible ink as a fence. Only the requested plane receives paint.
  const pixels = g.getImageData(0, 0, w, h)
  const edges = outline?.getImageData(0, 0, w, h).data
  const data = pixels.data
  const sample = data.slice(start * 4, start * 4 + 4)
  const dest = [1, 3, 5]
    .map(i => parseInt(color.slice(i, i + 2), 16))
    .concat(Math.round((255 * opacity) / 100))
  const stack = new Uint32Array(w * h),
    seen = new Uint8Array(w * h)
  function blocked(i) {
    const off = i * 4
    if (edges && edges[off + 3] >= 96) return true
    for (let j = 0; j < 4; j++) if (Math.abs(data[off + j] - sample[j]) > tolerance) return true
    return false
  }
  const fence = gap ? closeGaps(w, h, gap, blocked) : null
  let top = 0
  function visit(i) {
    if (seen[i]) return
    seen[i] = 1
    if (fence?.[i] || blocked(i)) return
    data.set(dest, i * 4)
    stack[top++] = i
  }
  visit(start)
  while (top) {
    const i = stack[--top]
    if (i % w) visit(i - 1)
    if (i % w < w - 1) visit(i + 1)
    if (i >= w) visit(i - w)
    if (i < w * (h - 1)) visit(i + w)
  }
  g.putImageData(pixels, 0, 0)
}

function stroke(g, s, palette, outline, offset) {
  const { points, tool, size, opacity } = s
  const color = (s.swatch && palette.find(item => item.id === s.swatch)?.color) || s.color
  const [x, y, p] = points[0],
    [u, v] = points.at(-1)
  if (tool === 'fill')
    return flood(g, x - offset.left, y - offset.top, color, opacity, s.tolerance, outline, s.gap)
  g.save()
  g.translate(-offset.left, -offset.top)
  g.beginPath()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = size
  g.globalAlpha = opacity / 100
  g.fillStyle = g.strokeStyle = color
  if (tool === 'eraser') g.globalCompositeOperation = 'destination-out'
  if (tool === 'polygon') {
    g.moveTo(x, y)
    for (const [px, py] of points.slice(1)) g.lineTo(px, py)
    g.closePath()
    g.fill()
  } else if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
    if (tool === 'line') {
      g.moveTo(x, y)
      g.lineTo(u, v)
    }
    if (tool === 'rect') g.rect(x, y, u - x, v - y)
    if (tool === 'ellipse')
      g.ellipse((x + u) / 2, (y + v) / 2, Math.abs(u - x) / 2, Math.abs(v - y) / 2, 0, 0, Math.PI * 2)
    g.stroke()
  } else {
    // One non-zero fill avoids darker seams on translucent pressure strokes.
    let a = x,
      b = y,
      r = (size * p) / 2
    g.moveTo(a + r, b)
    g.arc(a, b, r, 0, Math.PI * 2)
    for (let i = 1; i < points.length; i++) {
      const [cx, cy, pressure] = points[i]
      const cr = (size * pressure) / 2,
        len = Math.hypot(cx - a, cy - b)
      if (len < 0.001) continue
      const ox = (cy - b) / len,
        oy = (a - cx) / len
      g.moveTo(a + ox * r, b + oy * r)
      g.lineTo(cx + ox * cr, cy + oy * cr)
      g.lineTo(cx - ox * cr, cy - oy * cr)
      g.lineTo(a - ox * r, b - oy * r)
      g.closePath()
      g.moveTo(cx + cr, cy)
      g.arc(cx, cy, cr, 0, Math.PI * 2)
      a = cx
      b = cy
      r = cr
    }
    g.fill()
  }
  g.restore()
}

// Two independent drawing planes. Legacy strokes remain on the ink plane.
// A cel's palette identity is part of its cache key, including across Undo.
function drawCel(cel, p) {
  const bounds = celBounds(cel, p)
  const { width: w, height: h } = bounds
  const c = makeCanvas(w, h),
    g = c.getContext('2d')
  if (cel.art) {
    g.save()
    g.scale(w / 1280, h / 720)
    drawPart(g, ...cel.art)
    g.restore()
  }
  if (cel.image) g.drawImage(images.get(cel.image), 0, 0, w, h)
  let back
  for (const s of cel.strokes) {
    if (s.plane === 'paint') {
      back ??= makeCanvas(w, h).getContext('2d')
      stroke(back, s, p.palette, g, bounds)
    } else stroke(g, s, p.palette, null, bounds)
  }
  if (back) {
    g.globalCompositeOperation = 'destination-over'
    g.drawImage(back.canvas, 0, 0)
    back.canvas.width = 0
    g.globalCompositeOperation = 'source-over'
  }
  return c
}
export function raster(cel, p) {
  if (!cel) return
  if (cache.has(cel)) {
    const hit = cache.get(cel)
    cache.delete(cel)
    if (hit.palette === p.palette) {
      cache.set(cel, hit)
      return hit.canvas
    }
    pixels -= hit.canvas.width * hit.canvas.height
  }
  const c = drawCel(cel, p)
  while (cache.size && pixels + c.width * c.height > 24e6) {
    const [old, entry] = cache.entries().next().value
    pixels -= entry.canvas.width * entry.canvas.height
    cache.delete(old)
  }
  cache.set(cel, { canvas: c, palette: p.palette })
  pixels += c.width * c.height
  return c
}

const scratch = {}
function buffer(name, w, h) {
  let canvas = scratch[name]
  if (!canvas || canvas.width !== w || canvas.height !== h) {
    canvas = scratch[name] = makeCanvas(w, h)
  }
  const g = canvas.getContext('2d')
  g.clearRect(0, 0, w, h)
  return g
}

function composite(g, p, i, f, options, tint = null, asMask = false) {
  const layer = p.layers[i]
  const inherited = asMask ? 1 : groupOpacity(p, i)
  if (!inherited) return
  const { index, ink, pose, camera, edit } = options
  const active = i === index && !tint && !asMask
  const cel = active && edit ? edit : drawing(layer, f)
  if (!cel && !(active && ink)) return
  const bounds = celBounds(cel, p)
  let image
  if (active && ink && (ink.plane === 'paint' || ink.tool === 'eraser')) {
    image = drawCel({ ...cel, strokes: [...(cel?.strokes || []), ink] }, p)
  } else {
    image = active && edit ? drawCel(edit, p) : raster(cel, p)
    if (tint || (active && ink)) {
      const temp = buffer('overlay', bounds.width, bounds.height)
      if (image) temp.drawImage(image, 0, 0)
      temp.save()
      if (tint) {
        temp.globalCompositeOperation = 'source-in'
        temp.fillStyle = tint
        temp.fillRect(0, 0, bounds.width, bounds.height)
      } else stroke(temp, ink, p.palette, null, bounds)
      temp.restore()
      image = temp.canvas
    }
  }
  const maskIndex = asMask || !layer.mask ? -1 : p.layers.findIndex(r => r.id === layer.mask)
  const dest = maskIndex === -1 ? g : buffer('clipped', p.width, p.height)
  g.save()
  if (!asMask) g.globalCompositeOperation = layer.blend
  g.globalAlpha = inherited * clamp(layer.opacity / 100, 0, 1) * (tint ? (options.ghostOpacity ?? 0.3) : 1)
  dest.save()
  dest.transform(...displayMatrix(p, i, f, pose ? { index, pose } : null, camera))
  dest.drawImage(image, bounds.left, bounds.top)
  dest.restore()
  if (maskIndex !== -1) {
    // A hidden layer can still drive the matte. Take its raw transformed alpha.
    const matte = buffer('mask', p.width, p.height)
    composite(matte, p, maskIndex, f, options, null, true)
    dest.save()
    dest.globalCompositeOperation = layer.invert ? 'destination-out' : 'destination-in'
    dest.drawImage(matte.canvas, 0, 0)
    dest.restore()
    g.drawImage(dest.canvas, 0, 0)
  }
  g.restore()
}
export function paint(g, p, f, options = {}) {
  g.clearRect(0, 0, p.width, p.height)
  if (p.background) {
    g.fillStyle = p.background
    g.fillRect(0, 0, p.width, p.height)
  }
  renderGroups(
    g,
    p,
    (g, i) => {
      const row = p.layers[i]
      if (!row.visible || (options.include && !options.include(row, i))) return
      if (i === options.index && options.onion) {
        for (const ghost of onionSamples(row, f, p.length, options.onionPreview)) {
          g.save()
          g.translate(ghost.x, ghost.y)
          composite(g, p, i, ghost.frame, { ghostOpacity: ghost.opacity }, ghost.tint)
          g.restore()
        }
      }
      composite(g, p, i, f, options)
    },
    buffer,
    (g, i) => composite(g, p, i, f, options, null, true),
    options.include
  )
}
