// A frame can be sent to a paint application without the editor-specific rig.
// Each isolated effect group becomes one raster. Camera, opacity and masks
// are baked at the requested frame. Keep ordinary layer blend modes editable.
import { paint, cardPass, hasBranches } from './render.js'
const utf8 = new TextEncoder()
const png = async canvas => {
  const blob = await new Promise(done => canvas.toBlob(done, 'image/png'))
  if (!blob) throw Error('Could not encode the layered frame.')
  return new Uint8Array(await blob.arrayBuffer())
}
export async function* openRaster(p, f, ctx, signal, progress) {
  yield { name: 'mimetype', data: utf8.encode('image/openraster') }
  const { width, height } = p
  const xml = document.implementation.createDocument(null, 'image')
  const root = xml.documentElement
  for (const [key, value] of Object.entries({ version: '0.0.6', w: width, h: height, name: p.name }))
    root.setAttribute(key, value)
  const stack = xml.createElement('stack')
  root.append(stack)
  paint(ctx, p, f)
  yield { name: 'mergedimage.png', data: await png(ctx.canvas) }
  const thumb = document.createElement('canvas')
  const scale = Math.min(1, 256 / Math.max(width, height))
  thumb.width = Math.max(1, Math.round(width * scale))
  thumb.height = Math.max(1, Math.round(height * scale))
  thumb.getContext('2d').drawImage(ctx.canvas, 0, 0, thumb.width, thumb.height)
  yield { name: 'Thumbnails/thumbnail.png', data: await png(thumb) }
  function layer(name, blend = 'source-over') {
    const src = 'data/layer' + stack.children.length + '.png'
    const el = xml.createElement('layer')
    const mode = { 'source-over': 'src-over', lighter: 'plus' }[blend] || blend
    for (const [key, val] of Object.entries({ name, src, x: 0, y: 0, 'composite-op': 'svg:' + mode }))
      el.setAttribute(key, val)
    stack.append(el)
    return src
  }
  async function* cards(front) {
    if (
      !p.stage?.enabled ||
      (hasBranches(p) ? front : !p.stage.cards.some(c => c.visible && c.front === front))
    )
      return
    ctx.clearRect(0, 0, width, height)
    cardPass(ctx, p, f, front)
    yield { name: layer(front ? 'Foreground cards' : 'Background cards'), data: await png(ctx.canvas) }
  }
  yield* cards(true)
  const done = new Set()
  for (const [i, row] of p.layers.entries()) {
    signal?.throwIfAborted()
    const id = row.fxStack
    if (id && done.has(id)) continue
    if (id) done.add(id)
    const group = id && p.fxStacks.find(s => s.id === id)
    const member = (l, k) => (group ? l.fxStack === id : k === i)
    if (!p.layers.some((l, k) => l.visible && member(l, k))) continue
    const layers = p.layers.map((l, k) => ({ ...l, visible: l.visible && (member(l, k) || l.isGroup) }))
    if (!group) layers[i].blend = 'source-over'
    paint(ctx, { ...p, background: null, layers }, f, { include: member })
    yield {
      name: layer(group?.name || row.name, group ? 'source-over' : row.blend),
      data: await png(ctx.canvas)
    }
    progress((i + 1) / (p.layers.length + 1))
  }
  yield* cards(false)
  if (p.background || !stack.children.length) {
    ctx.clearRect(0, 0, width, height)
    if (p.background) {
      ctx.fillStyle = p.background
      ctx.fillRect(0, 0, width, height)
    }
    yield { name: layer('Background'), data: await png(ctx.canvas) }
  }
  const text = new XMLSerializer().serializeToString(xml)
  yield { name: 'stack.xml', data: utf8.encode(text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')) }
}
