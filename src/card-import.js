import { newStage, newCard, registered, validateStage } from './cards.js'

export const basename = path => String(path).split(/[\\/]/).at(-1).toLowerCase()
const stem = name => name.replace(/\.(png|webp|jpeg|jpg)$/i, '')
const label = name => stem(basename(name)).replaceAll('_', ' ').slice(0, 90)
const luminance = name => stem(name) + '_emit.png'
const dimensions = (w, h) => {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1 ||
    w > 8192 ||
    h > 8192 ||
    w * h > 16777216
  )
    throw Error('Choose a card up to 8192 px per side and 16 megapixels.')
}

export async function readPlate(file) {
  if (!file || file.size > 24 * 1024 * 1024) throw Error('Choose an image up to 24 MiB.')
  if (/\.png$/i.test(file.name)) {
    const bytes = await file.slice(0, 24).arrayBuffer(),
      dv = new DataView(bytes)
    if (
      bytes.byteLength < 24 ||
      dv.getUint32(0) !== 0x89504e47 ||
      dv.getUint32(4) !== 0x0d0a1a0a ||
      dv.getUint32(12) !== 0x49484452
    )
      throw Error('Invalid PNG card.')
    const width = dv.getUint32(16),
      height = dv.getUint32(20)
    dimensions(width, height)
    const data = await new Promise((done, fail) => {
      const r = new FileReader()
      r.onload = () => done('data:image/png;base64,' + r.result.split(',')[1])
      r.onerror = () => fail(Error('Could not read image.'))
      r.readAsDataURL(file)
    })
    return { data, width, height }
  }
  if (!/\.(jpe?g|webp)$/i.test(file.name)) throw Error('Choose PNG, JPEG or WebP cards.')
  const bmp = await createImageBitmap(file)
  try {
    const { width, height } = bmp
    dimensions(width, height)
    const canvas = Object.assign(document.createElement('canvas'), { width, height })
    canvas.getContext('2d').drawImage(bmp, 0, 0)
    return { width, height, data: canvas.toDataURL() }
  } finally {
    bmp.close()
  }
}
export function fromLayout(manifest, assets, aspect) {
  const s = newStage()
  const cache = new Map()
  function ref(name) {
    const key = basename(name)
    if (!assets.has(key))
      throw Error('Missing card · ' + key + '. Select its images together with the layout.')
    if (!cache.has(key)) cache.set(key, s.images.push(assets.get(key).data) - 1)
    return cache.get(key)
  }
  const has = name => assets.has(basename(name))
  const mask = (c, file) => {
    if (file) c.emit = ref(file)
    return c
  }
  if (Array.isArray(manifest?.props)) {
    const { wall_w: W, wall_h: H, props } = manifest
    dimensions(W, H)
    const wall = manifest.wall_file || 'wall_back_empty.png'
    const z = 6
    const parent = { ...registered('Shelf wall', ref(wall), z, [0, 0, W, H], W, H), kind: 'wall' }
    s.cards.push(mask(parent, has(luminance(wall)) ? luminance(wall) : null))
    const gap = { back: 0.056, mid: 0.096, front: 0.132, front_pilaster: 0.194 }
    for (const p of props) {
      const offset = p.bay_kind === 'plaster' ? 0.124 : gap[p.depth_layer]
      if (!Number.isFinite(offset)) throw Error('Unknown shelf depth.')
      const c = registered(label(p.file), ref(p.file), z - offset, [p.x0, p.y0, p.x1, p.y1], W, H)
      c.kind = 'wall'
      s.cards.push(mask(c, p.emit_file))
    }
  } else if (manifest) {
    const entries = Object.entries(manifest.cards ?? manifest)
    const W = manifest.width ?? 1280,
      H = manifest.height ?? 720
    dimensions(W, H)
    for (const [id, a] of entries) {
      if (!a?.path) throw Error('Expected a card layout with paths, depths and source bounds.')
      let file = a.path,
        emit = a.emit_path
      const name = label(id),
        z = a.depth_m
      if (!a.src_bounds) {
        if (z === 0) {
          s.cards.push(newCard(name, ref(file), { kind: 'floor', y: -0.03, z: 10, w: 42, h: 38 }))
        } else {
          const sky = registered(name, ref(file), z, [-W * 0.25, -H * 0.15, W * 1.25, H * 1.15], W, H)
          s.cards.push({ ...sky, kind: 'wall' })
        }
        continue
      }
      const [l, t, r, b] = a.src_bounds
      let n = 1,
        bounds = [l, t, r, b]
      const sheet = stem(basename(file)) + '_anim_sheet.png'
      if (has(sheet)) {
        const art = assets.get(sheet)
        n = art.width / a.w
        if (!Number.isInteger(n) || n < 1 || n > 64) throw Error('Unrecognized animation sheet width.')
        bounds[1] = b - (art.height * (b - t)) / a.h
        file = sheet
        emit = has(luminance(sheet)) ? luminance(sheet) : null
      }
      const c = registered(name, ref(file), z, bounds, W, H)
      c.frames = n
      c.front = a.category === 'foreground'
      if (['midground', 'character', 'structures'].includes(a.category)) c.shadow = 55
      s.cards.push(mask(c, emit))
    }
  } else {
    const names = [...assets.keys()]
    const first = regex => names.find(n => regex.test(n))
    const sky = first(/(^|_)backdrop\.png$/)
    const ground = first(/(^|_)(ground|floor|floor_rug)\.png$/)
    const wall = first(/^wall_back\.png$/)
    const consumed = new Set()
    function add(file, setup) {
      consumed.add(file)
      const c = newCard(label(file), ref(file), setup)
      if (has(luminance(file))) c.emit = ref(luminance(file))
      s.cards.push(c)
      return c
    }
    if (sky) {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        add(sky, {
          name: 'Backdrop ' + (i + 1),
          kind: 'wall',
          x: Math.sin(a) * 8.3,
          z: 6 + Math.cos(a) * 8.3,
          y: -0.055,
          yaw: i * 60,
          w: 9.75,
          h: 5.4
        })
      }
      s.eye.pitch = 5
    }
    if (wall) {
      for (const [file, x, z, yaw] of [
        [wall, 0, 9, 0],
        [first(/^wall_left.*\.png$/), -5, 4, -90],
        [first(/^wall_right.*\.png$/), 5, 4, 90],
        [first(/^wall_rear.*\.png$/), 0, -1, 180]
      ])
        if (file) add(file, { x, z, yaw, w: 10.01, h: 5.625, kind: 'wall' })
      s.eye.pitch = 5
    }
    if (ground) add(ground, { kind: 'floor', w: 20, h: 20, z: 6 })
    let pos = 0
    for (const file of names) {
      if (!/_front\.png$/.test(file)) continue
      const base = file.replace(/_front\.png$/, '')
      const side = base + '_side.png',
        top = base + '_top.png'
      if (!has(side) || !has(top)) continue
      const a = assets.get(file),
        b = assets.get(side)
      const w = 1.65
      add(file, {
        kind: 'box',
        name: label(base),
        w,
        h: (w * a.height) / a.width,
        d: (w * b.width) / a.width,
        side: ref(side),
        top: ref(top),
        x: -0.85 + (pos % 3) * 1.9,
        z: 5 + Math.floor(pos / 3) * 2,
        yaw: pos % 2 ? -24 : 19,
        shadow: 80
      })
      consumed.add(side)
      consumed.add(top)
      pos++
    }
    const loose = names.filter(n => !consumed.has(n) && !/_((emit|alpha|depth16|ao|normal))\.png$/.test(n))
    let i = 0
    for (const file of loose) {
      const { width, height } = assets.get(file)
      const tree = /tree|pine/.test(file),
        far = /sky|background|horizon/.test(file)
      const h = far ? 12 : tree ? 4.4 : /lantern/.test(file) ? 2.12 : 1.12
      if (far) add(file, { kind: 'wall', h, w: Math.max((12 * width) / height, 13 * aspect), z: 12, y: -4 })
      else if (tree && sky) {
        for (const [x, z] of [
          [-3.5, 8.5],
          [3.6, 8.3],
          [3.4, 1],
          [-3.4, 2],
          [-1, 12],
          [2.8, 12]
        ])
          add(file, { x, z, h, w: (h * width) / height, shadow: 72 })
      } else {
        add(file, {
          h,
          w: (h * width) / height,
          shadow: 70,
          x: (i % 2 ? 1 : -1) * (2.1 - (Math.floor(i / 2) % 4) * 0.54),
          z: 6.5 - (Math.floor(i / 2) % 3) * 0.9
        })
        i++
      }
    }
  }
  if (!s.cards.length) throw Error('No usable images found in the selection.')
  return validateStage(s)
}

// Local file handles are the only inputs. Layout paths are just labels, never
// opened, fetched, interpolated into markup or written to a project.
export async function importSet(list, p) {
  const files = Array.from(list)
  if (files.length > 2000) throw Error('Select just the layout folder or texture directory.')
  const layouts = files.filter(f => /^(cards_manifest|props_manifest)\.json$/i.test(f.name))
  if (layouts.length > 1) throw Error('Select one layout at a time.')
  let data, required
  if (layouts.length) {
    if (layouts[0].size > 1024 * 1024) throw Error('Layout is too large.')
    data = JSON.parse(await layouts[0].text())
    required = new Set()
    function use(name) {
      if (name) required.add(basename(name))
    }
    if (Array.isArray(data.props)) {
      const file = data.wall_file || 'wall_back_empty.png'
      use(file)
      use(luminance(file))
      for (const prop of data.props) {
        use(prop.file)
        use(prop.emit_file)
      }
    } else
      for (const a of Object.values(data.cards ?? data)) {
        if (typeof a?.path !== 'string') throw Error('Invalid card layout.')
        use(a.path)
        use(a.emit_path)
        const sheet = stem(a.path) + '_anim_sheet.png'
        use(sheet)
        use(luminance(sheet))
      }
  }
  const art = new Map()
  let area = 0,
    size = 0
  for (const f of files) {
    const key = basename(f.name)
    if (!/\.(png|jpe?g|webp)$/.test(key) || (required && !required.has(key))) continue
    if (!required && /_(alpha|normal|ao|depth16)\.png$/.test(key)) continue
    if (art.has(key)) throw Error('Two images have the same filename · ' + key)
    const item = await readPlate(f)
    area += item.width * item.height
    size += item.data.length
    if (area > 48e6 || size > 32 * 1024 * 1024)
      throw Error('Choose fewer or smaller images. Sets share the 48 megapixel and 32 MiB scene limits.')
    art.set(key, item)
  }
  return fromLayout(data, art, p.width / p.height)
}
