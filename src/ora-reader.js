import { crc32 } from './export.js'
import { createProject, layer, blends, serialize, parseProject, blank } from './model.js'
import { loadImages } from './render.js'
import { copyCel } from './rig.js'

const MiB = 1048576
function requireValue(value, message = 'Invalid ZIP archive.') {
  if (!value) throw Error(message)
}
async function decompress(input, limit) {
  const reader = new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const bytes = new Uint8Array(limit)
  let used = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      requireValue(used + value.byteLength <= limit)
      bytes.set(value, used)
      used += value.byteLength
    }
    requireValue(used === limit)
    return bytes
  } finally {
    await reader.cancel().catch(() => {})
  }
}
// ZIP32 offsets and central directory sizes. Entries are never extracted to
// paths. Only stack.xml and referenced local PNGs are unpacked on demand.
export function oraArchive(bytes) {
  requireValue(
    bytes instanceof Uint8Array && bytes.length >= 22 && bytes.length <= 128 * MiB,
    'Choose an archive up to 128 MiB.'
  )
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const u16 = i => view.getUint16(i, true),
    u32 = i => view.getUint32(i, true)
  let end = bytes.length - 22
  const min = Math.max(0, end - 65535)
  while (end >= min && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--
  requireValue(end >= min && u32(end + 4) === 0 && u16(end + 8) === u16(end + 10))
  const count = u16(end + 10),
    dir = u32(end + 16)
  requireValue(dir + u32(end + 12) === end && count >= 2 && count <= 512)
  let cursor = dir
  const table = new Map(),
    decode = new TextDecoder('utf-8', { fatal: true })
  for (let n = 0; n < count; n++) {
    requireValue(cursor + 46 <= end && u32(cursor) === 0x02014b50)
    const flags = u16(cursor + 8),
      method = u16(cursor + 10),
      crc = u32(cursor + 16)
    const packed = u32(cursor + 20),
      size = u32(cursor + 24),
      at = u32(cursor + 42)
    const len = u16(cursor + 28)
    requireValue(len > 0 && len <= 1024 && at + 30 <= dir && !(flags & 1) && [0, 8].includes(method))
    const name = decode.decode(bytes.subarray(cursor + 46, cursor + 46 + len))
    requireValue(
      !table.has(name) && !name.startsWith('/') && !/[\\:\0]/.test(name) && !name.split('/').includes('..')
    )
    requireValue(u32(at) === 0x04034b50 && u16(at + 8) === method && u16(at + 26) === len)
    requireValue(decode.decode(bytes.subarray(at + 30, at + 30 + len)) === name)
    const start = at + 30 + len + u16(at + 28)
    requireValue(start + packed <= dir)
    table.set(name, { start, method, packed, size, crc })
    cursor += 46 + len + u16(cursor + 30) + u16(cursor + 32)
  }
  requireValue(cursor === end)
  let inflated = 0
  return async (name, limit = 32 * MiB) => {
    const item = table.get(name)
    requireValue(item, 'Missing archive entry. Check the referenced files.')
    const { size, start, method, packed, crc } = item
    requireValue(
      size <= limit && (inflated += size) <= 160 * MiB,
      'Assets exceed the archive import limit.'
    )
    const raw = bytes.subarray(start, start + packed)
    const data = method === 0 ? raw : await decompress(raw, size)
    requireValue(data.length === size && crc32(data) === crc, 'An archive entry is damaged.')
    return data
  }
}
function numeric(node, name, min, max, fallback) {
  const raw = node.getAttribute(name)
  const value = raw === null ? fallback : Number(raw)
  requireValue(
    raw !== '' && Number.isFinite(value) && value >= min && value <= max,
    'Invalid OpenRaster ' + name + '.'
  )
  return value
}
function mode(node) {
  const svg = (node.getAttribute('composite-op') || 'svg:src-over').replace(/^svg:/, '')
  const result = svg === 'src-over' ? 'source-over' : svg === 'plus' ? 'lighter' : svg
  requireValue(
    Object.hasOwn(blends, result),
    'Unsupported OpenRaster blend mode. Convert to a standard raster blend first.'
  )
  return result
}
export async function readOra(file) {
  requireValue(file.size <= 128 * MiB, 'OpenRaster files can be up to 128 MiB.')
  const read = oraArchive(new Uint8Array(await file.arrayBuffer()))
  const decoder = new TextDecoder('utf-8', { fatal: true })
  requireValue(decoder.decode(await read('mimetype', 64)).trim() === 'image/openraster')
  const text = decoder.decode(await read('stack.xml', MiB))
  requireValue(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text))
  const root = new DOMParser().parseFromString(text, 'application/xml').documentElement
  requireValue(
    root.localName === 'image' && root.children.length === 1 && root.firstElementChild.localName === 'stack'
  )
  const w = numeric(root, 'w', 64, 2560),
    h = numeric(root, 'h', 64, 2560)
  requireValue(Number.isInteger(w) && Number.isInteger(h))
  const title = (root.getAttribute('name')?.trim() || file.name.replace(/\.ora$/i, '') || 'Artwork').slice(
    0,
    80
  )
  const p = createProject(title, w, h, 48, 24, null)
  p.layers = []
  const canvas = () => Object.assign(document.createElement('canvas'), { width: w, height: h })
  let area = 0,
    total = 0
  async function visit(stack, depth = 0, alpha = 1, visible = true, dest = null, path = '') {
    requireValue(depth <= 8, 'OpenRaster folders are nested too deeply.')
    const children = [...stack.children]
    if (dest) children.reverse()
    for (const el of children) {
      const group = el.localName === 'stack'
      requireValue(
        group || el.localName === 'layer',
        'Convert text and vector layers to PNG in the paint editor first.'
      )
      const name = (el.getAttribute('name')?.trim() || (group ? 'Group' : 'Layer ' + (total + 1))).slice(
        0,
        80
      )
      const opacity = alpha * numeric(el, 'opacity', 0, 1, 1)
      const show = visible && el.getAttribute('visibility') !== 'hidden'
      if (group && el.getAttribute('isolation') === 'auto') {
        await visit(el, depth + 1, opacity, show, dest, path + name + ' / ')
        continue
      }
      const blend = mode(el)
      const out = canvas()
      const ctx = out.getContext('2d')
      if (group) {
        await visit(el, depth + 1, 1, true, ctx)
      } else {
        requireValue(++total <= 48, 'Up to 48 OpenRaster layers are supported.')
        const data = await read(el.getAttribute('src'))
        requireValue(data.length > 24)
        const header = new DataView(data.buffer, data.byteOffset, data.length)
        const width = header.getUint32(16),
          height = header.getUint32(20)
        requireValue(
          header.getUint32(0) === 0x89504e47 &&
            header.getUint32(4) === 0x0d0a1a0a &&
            header.getUint32(12) === 0x49484452,
          'OpenRaster needs PNG layers.'
        )
        requireValue(
          width >= 1 &&
            height >= 1 &&
            width <= 8192 &&
            height <= 8192 &&
            width * height <= 16777216 &&
            (area += width * height) <= 48e6,
          'Layer images exceed 48 megapixels or the individual image limit.'
        )
        const bitmap = await createImageBitmap(new Blob([data], { type: 'image/png' }))
        try {
          ctx.drawImage(bitmap, numeric(el, 'x', -1e6, 1e6, 0), numeric(el, 'y', -1e6, 1e6, 0))
        } finally {
          bitmap.close()
        }
      }
      if (dest) {
        if (show) {
          dest.save()
          dest.globalAlpha = opacity
          dest.globalCompositeOperation = blend
          dest.drawImage(out, 0, 0)
          dest.restore()
        }
      } else {
        requireValue(
          (p.layers.length + 1) * w * h <= 48e6 && p.layers.length < 48,
          'Layer count or cropped artwork exceeds the scene limit.'
        )
        const r = layer((path + name).slice(0, 80), p.layers.length)
        r.cels[1].image = out.toDataURL()
        Object.assign(r, { blend, opacity: opacity * 100, visible: show })
        p.layers.push(r)
      }
      out.width = 0
    }
  }
  await visit(root.firstElementChild)
  requireValue(p.layers.length > 0, 'This OpenRaster file has no raster layers.')
  parseProject(serialize(p))
  await loadImages(p)
  return p
}

export function insertArtwork(p, source, index, frame, selected) {
  requireValue(
    source.width === p.width && source.height === p.height,
    'Canvas sizes differ. Choose New scene instead.'
  )
  const layers = [...p.layers]
  if (selected === null) {
    requireValue(p.layers.length + source.layers.length <= 48, 'Too many layers for this scene.')
    layers.splice(index, 0, ...source.layers.map(l => ({ ...l, cels: { [frame]: l.cels[1] } })))
  } else {
    const target = layers[index]
    requireValue(!target.locked && !target.isGroup, 'Select an unlocked drawing layer first.')
    const old = Object.keys(target.cels)
      .map(Number)
      .findLast(n => n <= frame)
    // A revision takes effect at the playhead and keeps vector corrections.
    const previous = target.cels[old] || blank()
    const cel = copyCel({ strokes: previous.strokes, image: source.layers[selected].cels[1].image })
    layers[index] = { ...target, cels: { ...target.cels, [frame]: cel } }
  }
  const next = { ...p, layers }
  parseProject(serialize(next))
  return next
}

export async function importOra(file, p, index, frame, dirty) {
  const source = await readOra(file)
  const d = document.createElement('dialog')
  d.id = 'oraImport'
  d.innerHTML =
    '<form><h2>Import OpenRaster</h2><p></p><label class="field">Destination<select id="oraWhere"><option value="new">New scene</option><option value="add">Insert all layers here</option><option value="replace">Revise the selected drawing</option></select></label><label class="field" id="oraLayer">Use artwork from<select></select></label><p id="oraHint"></p><div class="actions"><button type="button">Cancel</button><button class="primary">Import</button></div></form>'
  d.querySelector('p').textContent =
    source.name + ' · ' + source.width + ' × ' + source.height + ' · ' + source.layers.length + ' layers'
  const target = d.querySelector('#oraWhere'),
    field = d.querySelector('#oraLayer'),
    pick = field.querySelector('select')
  for (const [n, l] of source.layers.entries()) pick.add(new Option(l.name, n))
  const same = p.width === source.width && p.height === source.height
  target.options[1].disabled = !same
  target.options[2].disabled = !same || p.layers[index].locked || p.layers[index].isGroup
  target.onchange = () => {
    field.hidden = target.value !== 'replace'
    d.querySelector('#oraHint').textContent =
      target.value === 'replace'
        ? 'Replace the raster base on ' +
          p.layers[index].name +
          ' at frame ' +
          frame +
          '. The new cel is independent. Vector strokes and motion stay in place.'
        : target.value === 'add'
          ? 'Insert above ' + p.layers[index].name + ' at frame ' + frame + '.'
          : (dirty
              ? 'This closes the current scene with unsaved changes. Save it first if you need to keep it. '
              : '') + 'Open a new two-second shot. Isolated folders become a single image each.'
  }
  target.onchange()
  document.body.append(d)
  return new Promise(resolve => {
    let choice
    d.querySelector('button').onclick = () => d.close()
    d.querySelector('form').onsubmit = async e => {
      e.preventDefault()
      try {
        const project =
          target.value === 'new'
            ? source
            : insertArtwork(p, source, index, frame, target.value === 'add' ? null : +pick.value)
        await loadImages(project)
        choice = { project, fresh: target.value === 'new' }
        d.close()
      } catch (error) {
        d.querySelector('#oraHint').textContent = error.message
      }
    }
    d.onclose = () => {
      d.remove()
      resolve(choice)
    }
    d.showModal()
  })
}
