import { setWarnings } from './sets18-board.js'
import { checkInputs } from './templates21.js'
import { setupSets } from './sets18-ui.js'
import { localPoint } from './sets18.js'
import { takeAt } from './camera20.js'
import { setupCamera } from './camera20-ui.js'
import { setupSpace } from './space19-ui.js'
import { setupExchange } from './exchange21-ui.js'
import {
  identify,
  worldCard,
  baseEyeAt,
  remapCard,
  limits,
  validateStage,
  coverMove,
  newStage,
  cleanStage,
  eyeAt,
  moveDepth,
  motionPreset
} from './cards.js'
import { importSet, readPlate } from './card-import.js'
import { tidewatch } from './tidewatch.js'
import { cardAt, cardPose, cardAxes, trimSet, focal } from './cards.js'
import { serialize, clamp } from './model.js'
import { paint, loadImages } from './render.js'
import { saveFile } from './storage.js'
import { cameraMatrix } from './drawing.js'
import { inverse, transformPoint } from './rig.js'
const html = `
<div class="csTop">
<h2>Card stage</h2><button class="secondary" id="csAdd">+ Images</button><button id="csFolder" class="secondary">Import folder…</button>
<button id="csOpen">Open set…</button><button id="csSave">Save set…</button><button id="csSample">Try Tidewatch</button>
<strong id="csCount"></strong><button id="csUndo">Undo</button><button id="csClear">Clear</button>
</div>
<div class="csGrid">
<section class="csRail csFiles"><div class="csRow"><b>Set pieces</b><button id="csSolo">Solo</button></div>
<input id="csSearch" placeholder="Find a card…" aria-label="Find a card"><div id="csList"></div>
<div class="csRow"><button class="secondary" id="csCopy">Duplicate</button><button id="csDelete">Remove</button></div>
</section>
<div class="csDeck">
<div id="csPreview"><canvas id="csShot"></canvas>
<div id="csHelp"><strong>Build a set from images</strong>Add a sky, a floor and transparent cutouts. Use a matching _front, _side and _top trio to fold a prop. Import a folder with cards_manifest.json or props_manifest.json to restore placements.<br><br>Try Tidewatch for a moving camera and a three-view crate.</div></div>
<div class="csRow">
<button id="csPlay" class="secondary">Play</button><input type="range" id="csFrame" min="1" aria-label="Preview frame">
<span id="csRead"></span>
<select id="csMode" aria-label="Preview mode"><option value="full">Composite</option><option value="only">Set only</option><option value="flat">Reference</option></select>
<button id="csAudit" title="Save four camera views as PNG">4 views</button></div>
<canvas id="csMap" aria-label="Top view. Drag a card or the camera to reposition."></canvas>
</div>
<section class="csRail csInspector">
<div id="csTabs" role="group" aria-label="Stage tools">
<button id="csTabEdit" data-tool="Edit">Edit</button><button id="csTabSets" data-tool="Sets">Sets</button><button id="csTabSpace" data-tool="Space">Space</button><button id="csTabCamera" data-tool="Camera">Camera</button><button id="csTabOutput" data-tool="Output">Output</button>
</div>
<div id="csEdit">
<div id="csDetails">
<h3>Selected card</h3>
<input id="csName" maxlength="90" aria-label="Card name">
<div class="csPair"><label>Shape<select id="csKind"><option value="face">Billboard</option><option value="wall">Wall</option><option value="floor">Floor</option><option value="box">Folded box</option></select></label>
<label>Draw order<select id="csFront"><option value="0">Behind cels</option><option value="1">In front</option></select></label></div>
<div class="csPair" id="csFields"></div>
<label class="inline"><input type="checkbox" id="csKeep">Keep framing on Z edits</label>
<div class="csRow"><button class="secondary" id="csObjKey">+ Card key</button><select id="csObjEase" aria-label="Card interpolation"><option value="ease">Ease</option><option value="linear">Linear</option><option value="hold">Hold</option></select></div>
<div class="csRow"><button class="secondary" id="csGround">On floor</button><button id="csHide">Hide</button><button id="csReplace">Replace…</button></div>
<div class="csRow"><button id="csCover" class="secondary" title="Fit this image at its current Z across the entire stage camera move">Fit backdrop to camera move</button></div>
<details><summary>Surfaces and animation</summary><div class="csPair" id="csExtra"></div>
<div class="csRow"><button id="csGlow">Glow mask…</button><button id="csSide">Side…</button><button id="csTop">Top…</button></div></details>
<hr></div>
<h3>Stage camera</h3><div id="csTakeNotice" hidden></div>
<div class="csPair" id="csLens"></div>
<div class="csPair"><label>Motion<select id="csPreset"><option value="">Preset…</option><option value="truck">Truck</option><option value="push">Dolly in</option><option value="arc">Arc</option><option value="still">Freeze</option></select></label>
<label>Outgoing<select id="csEase"><option value="ease">Ease</option><option value="linear">Linear</option><option value="hold">Hold</option></select></label></div>
<div class="csRow"><button id="csPrev">‹</button><button class="secondary" id="csKey">+ Key</button><button id="csNext">›</button></div>
<label class="inline"><input type="checkbox" id="csFollow">Carry cels with camera</label>
<div class="csPair" id="csPlane"></div>
<label class="inline"><input type="checkbox" id="csEnabled">Show card stage</label>
</div><div id="csSets" hidden></div><div id="csSpace" hidden></div><div id="csCamera" hidden></div><div id="csOutput" hidden></div>
</section></div>
<div class="csFoot"><span role="status" id="csStatus"></span><button id="csCancel">Cancel</button><button id="csApply" class="primary">Apply set</button></div>
<input type="file" multiple hidden id="csFiles" accept=".png,.jpg,.jpeg,.webp,.json">
<input type="file" multiple webkitdirectory hidden id="csDirectory">
<input type="file" hidden id="csSet" accept=".json">
<input type="file" hidden id="csSurface" accept=".png,.jpg,.jpeg,.webp">`

function overhead(canvas, s, f, selected) {
  const eye = eyeAt(s, f)
  const g = canvas.getContext('2d')
  const w = (canvas.width = canvas.clientWidth * 2),
    h = (canvas.height = canvas.clientHeight * 2)
  const scale = Math.min(w / 17, h / 15),
    cx = w * 0.5,
    cy = h * 0.85
  const X = x => cx + (x - eye.x) * scale,
    Y = z => cy - (z - eye.z) * scale
  const hits = []
  g.lineWidth = 1
  g.strokeStyle = '#343941'
  for (let i = -13; i < 25; i++) {
    const x = X(Math.floor(eye.x) + i),
      y = Y(Math.floor(eye.z) + i)
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, h)
    g.moveTo(0, y)
    g.lineTo(w, y)
    g.stroke()
  }
  const rad = Math.PI / 180
  g.save()
  g.translate(cx, cy)
  g.rotate(eye.yaw * rad)
  g.fillStyle = '#60b5d218'
  g.strokeStyle = '#5cbfdc'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(-2 * h * Math.tan((eye.fov * rad) / 2), -2 * h)
  g.lineTo(2 * h * Math.tan((eye.fov * rad) / 2), -2 * h)
  g.closePath()
  g.stroke()
  g.fill()
  g.fillStyle = '#91dbea'
  g.fillRect(-12, -8, 24, 18)
  g.restore()
  if (s.follow) {
    g.strokeStyle = '#c7a2eb'
    g.setLineDash([10, 7])
    g.beginPath()
    g.moveTo(0, Y(s.actorZ))
    g.lineTo(w, Y(s.actorZ))
    g.stroke()
    g.setLineDash([])
  }
  for (const [i, source] of s.cards.entries()) {
    const c = worldCard(s, source, f)
    if (!c.visible && selected !== i) continue
    const x = X(c.x),
      y = Y(c.z),
      size = c.w * scale,
      d = c.kind === 'floor' ? c.h * scale : c.kind === 'box' ? c.d * scale : 5
    g.save()
    g.translate(x, y)
    g.rotate((c.kind === 'face' ? eye.yaw : c.yaw) * rad)
    g.fillStyle = i === selected ? '#ffc061' : c.front ? '#e0806b' : '#66b5b2'
    g.strokeStyle = g.fillStyle
    if (c.kind === 'floor' || c.kind === 'box') g.strokeRect(-size / 2, -d / 2, size, d)
    else g.fillRect(-size / 2, -d / 2, size, d)
    g.beginPath()
    g.arc(0, 0, selected === i ? 9 : 5, 0, Math.PI * 2)
    g.fill()
    g.restore()
    hits.push({ x, y, i })
  }
  g.font = 'bold 21px system-ui'
  g.fillStyle = '#bcc6d5'
  g.fillText('TOP   /   1 m grid', 20, 32)
  g.font = '21px system-ui'
  g.fillText('Drag to place', 20, h - 17)
  const c = s.cards[selected] && worldCard(s, s.cards[selected], f)
  if (c) {
    g.fillStyle = '#ffc061'
    g.textAlign = 'right'
    g.fillText(c.name.slice(0, 24) + '   ·   ' + c.z.toFixed(2) + ' m', w - 20, 32)
  }
  const selectedHit = hits.find(v => v.i === selected)
  return {
    scale,
    hits: [...(selectedHit ? [selectedHit] : []), { x: cx, y: cy, i: -1 }, ...hits.reverse()]
  }
}
export function cardStudio(p, at, apply) {
  const dlg = document.createElement('dialog')
  dlg.id = 'cardStudio'
  dlg.innerHTML = html
  document.body.append(dlg)
  const el = k => dlg.querySelector('#cs' + k)
  const shot = el('Shot'),
    map = el('Map'),
    slider = el('Frame')
  shot.width = p.width
  shot.height = p.height
  slider.max = p.length
  let stage = identify(p.stage || newStage()),
    index = 0,
    f = at,
    playing = false,
    solo = false,
    busy = false,
    plot,
    drag,
    surface
  const stack = []
  let tool = 'Edit'
  const panels = {}
  function seek(frame) {
    stop()
    f = clamp(Math.round(frame), 1, p.length)
    draw()
  }
  const active = () => stage.cards[index]
  const msg = (text, bad = false) => {
    el('Status').textContent = text
    el('Status').classList.toggle('error', bad)
  }
  function remember() {
    stack.push({ stage, index })
    if (stack.length > 48) stack.shift()
  }
  function preview(s = stage, n = f) {
    const mode = el('Mode').value
    if (mode === 'flat') s = { ...s, keys: {}, eye: newStage().eye, cuts: undefined, optics: undefined }
    if (solo) s = { ...s, cards: s.cards.map((c, i) => (i === index ? c : { ...c, visible: false })) }
    return {
      ...p,
      stage: s,
      ...(mode === 'only' || solo ? { layers: [], fxStacks: [] } : {}),
      ...(mode === 'flat' ? { camera: { keys: {} } } : {})
    }
  }
  function draw() {
    exchange.paint(shot.getContext('2d'), preview(), f)
    plot = overhead(map, stage, f, index)
    el('Read').textContent = f + ' / ' + p.length
    const card = cardAt(active(), f)
    if (card) {
      for (const i of dlg.querySelectorAll('[data-card]')) i.value = +card[i.dataset.card].toFixed(4)
      el('ObjKey').textContent = card.keys?.[f] ? '− Card key ' + f : '+ Card key ' + f
      el('ObjEase').value = card.ease || 'ease'
    }
    const dots = (keys, color) =>
      Object.keys(keys || {}).map(
        k =>
          'radial-gradient(circle at ' +
          (100 * (k - 1)) / Math.max(1, p.length - 1) +
          '% 50%,' +
          color +
          ' 3px, transparent 4px)'
      )
    slider.style.background = [
      ...dots(stage.keys, '#7ad8ea'),
      ...dots(card?.keys, '#fcbc61'),
      'linear-gradient(transparent 46%,#777e8f 46% 54%,transparent 54%)'
    ].join(',')
    slider.value = f
    const take = takeAt(stage, f)
    const pinned = take !== stage
    el('TakeNotice').hidden = !pinned
    el('TakeNotice').textContent = pinned
      ? 'Showing ' + take.name + '. Return to Working in Camera to edit.'
      : ''
    for (const input of el('Lens').querySelectorAll('input')) input.disabled = pinned
    for (const id of ['Key', 'Ease', 'Preset']) el(id).disabled = pinned
    const eye = baseEyeAt(take, f)
    for (const k of Object.keys(newStage().eye)) el('cam' + k).value = +eye[k].toFixed(3)
    el('Ease').value = eye.ease || 'ease'
    el('Key').textContent = stage.keys[f] ? '− Key ' + f : '+ Key ' + f
    el('Prev').disabled = el('Next').disabled = pinned || !Object.keys(stage.keys).length
    panels[tool]?.()
  }
  function cards() {
    const list = el('List'),
      search = el('Search').value.toLowerCase()
    list.replaceChildren()
    stage.cards.forEach((c, i) => {
      if (!c.name.toLowerCase().includes(search)) return
      const row = document.createElement('button')
      row.innerHTML = '<img alt=""><span></span><small></small>'
      row.firstChild.src = stage.images[c.img]
      row.children[1].textContent = c.name
      row.lastChild.textContent =
        (c.visible ? { face: 'Billboard', wall: 'Wall', box: 'Box', floor: 'Floor' }[c.kind] : 'Hidden') +
        '  ·  ' +
        +c.z.toFixed(2) +
        ' m'
      row.title = c.name
      if (i === index) row.className = 'chosen'
      row.onclick = () => {
        index = i
        refresh()
      }
      list.append(row)
    })
  }
  function refresh() {
    const c = active()
    el('Count').textContent = stage.cards.length + ' cards'
    el('Details').hidden = !c
    el('Help').hidden = !!c
    el('Clear').disabled =
      el('Delete').disabled =
      el('Copy').disabled =
      el('Solo').disabled =
      el('Save').disabled =
        !c
    if (!c) solo = false
    el('Solo').textContent = solo ? 'Show all' : 'Solo'
    el('Undo').disabled = !stack.length
    el('Enabled').checked = stage.enabled
    el('Follow').checked = stage.follow
    el('stageactorZ').value = stage.actorZ
    if (c) {
      el('Name').value = c.name
      el('Kind').value = c.kind
      el('Front').value = Number(c.front)
      el('Hide').textContent = c.visible ? 'Hide' : 'Show'
      for (const i of dlg.querySelectorAll('[data-card]')) i.value = +c[i.dataset.card].toFixed(4)
      el('objyaw').disabled = c.kind === 'face'
      el('objd').disabled = c.kind !== 'box'
    }
    cards()
    draw()
  }
  function stop() {
    playing = false
    el('Play').textContent = 'Play'
  }
  function set(s, i = index, record = true) {
    s = identify(s)
    validateStage(s, p.length)
    if (record) remember()
    stage = s
    index = clamp(i, 0, Math.max(0, s.cards.length - 1))
    refresh()
  }
  function patch(values, record = true) {
    const c = active()
    if (Object.keys(c.keys || {}).length && !('keys' in values) && cardAxes.some(k => k in values)) {
      const next = { ...cardAt(c, f), ...values }
      values = {
        ...Object.fromEntries(Object.entries(values).filter(([k]) => !cardAxes.includes(k))),
        keys: { ...c.keys, [f]: cardPose(next, el('ObjEase').value) }
      }
    }
    set(
      { ...stage, cards: stage.cards.map((c, i) => (i === index ? { ...c, ...values } : c)) },
      index,
      record
    )
  }
  function camera(values, record = true) {
    const next = { ...baseEyeAt(stage, f), ease: el('Ease').value, ...values }
    if (!Object.keys(stage.keys).length) set({ ...stage, eye: next }, index, record)
    else set({ ...stage, keys: { ...stage.keys, [f]: next } }, index, record)
  }
  function handle(fn) {
    return async e => {
      if (busy) return
      stop()
      try {
        await fn(e)
      } catch (error) {
        msg(error.message, true)
        refresh()
      }
    }
  }
  async function run(fn) {
    if (busy) return
    busy = true
    dlg.inert = true
    try {
      await fn()
    } finally {
      busy = false
      dlg.inert = false
    }
  }
  function click(k, fn) {
    el(k).onclick = handle(fn)
  }
  function change(k, fn) {
    el(k).onchange = handle(e => fn(e.target.value))
  }
  function fields(group, id, labels) {
    for (const [k, title] of Object.entries(labels)) {
      const [min, max] = limits[k],
        name = id + k
      const label = document.createElement('label')
      label.innerHTML =
        title +
        '<input type="number" step="' +
        (['frames', 'step', 'opacity', 'shadow', 'glow'].includes(k) ? 1 : 0.01) +
        '" min="' +
        min +
        '" max="' +
        max +
        '" id="cs' +
        name +
        '">'
      if (id === 'obj') label.lastChild.dataset.card = k
      el(group).append(label)
      change(name, v => {
        if (!v.trim()) return refresh()
        const val = clamp(Number(v), min, max)
        if (id === 'cam') camera({ [k]: val })
        else if (id === 'stage') set({ ...stage, [k]: val })
        else if (k === 'z' && el('Keep').checked) {
          const moved = moveDepth(cardAt(active(), f), val)
          patch(Object.fromEntries(cardAxes.map(k => [k, moved[k]])))
        } else patch({ [k]: val })
      })
    }
  }
  fields('Fields', 'obj', {
    x: 'X · right',
    z: 'Z · depth',
    y: 'Y · bottom',
    yaw: 'Turn °',
    w: 'Width · m',
    h: 'Height / floor length',
    d: 'Box depth',
    shadow: 'Shadow %'
  })
  fields('Extra', 'obj', {
    opacity: 'Opacity %',
    glow: 'Glow %',
    frames: 'Sheet columns',
    step: 'Hold frames'
  })
  fields('Lens', 'cam', {
    x: 'Truck X',
    z: 'Dolly Z',
    y: 'Height',
    fov: 'Lens FOV °',
    yaw: 'Pan °',
    pitch: 'Tilt down °'
  })
  fields('Plane', 'stage', { actorZ: 'Cel depth · m' })
  function reset() {
    solo = false
    el('Search').value = ''
    el('Mode').value = 'full'
  }
  async function install(s, i = 0) {
    validateStage(s, p.length)
    const next = { ...p, stage: s }
    serialize(next)
    await loadImages(next)
    reset()
    set(s, i)
    msg(
      'Ready · ' +
        s.cards.length +
        ' cards. Drag a point in the top view or change its coordinates in metres.'
    )
  }
  function picker(button, input, fn) {
    click(button, () => el(input).click())
    el(input).onchange = handle(async e => {
      const files = [...e.target.files]
      e.target.value = ''
      if (!files.length) return
      msg('Reading local artwork…')
      await run(() => fn(files))
    })
  }
  picker('Folder', 'Directory', async files => install(await importSet(files, p)))
  picker('Open', 'Set', async ([file]) => {
    if (file.size > 32 * 1024 * 1024) throw Error('Choose a set under 32 MiB.')
    const data = JSON.parse(await file.text())
    if (![1, 2].includes(data.celwickSet)) throw Error('Choose a Celwick .set.json file.')
    const s = validateStage(data.stage)
    const keys = Object.fromEntries(Object.entries(s.keys).filter(([n]) => +n <= p.length))
    await install(trimSet(s, p.length))
    if (Object.keys(keys).length !== Object.keys(s.keys).length)
      msg('Camera keys beyond the scene duration were omitted.')
  })
  picker('Add', 'Files', async files => {
    const add = identify(await importSet(files, p))
    if (!active() || files.some(f => f.name.endsWith('.json'))) return install(add)
    const off = stage.images.length
    const cards = add.cards.map(c => remapCard(c, i => i + off))
    await install(
      { ...stage, cards: [...stage.cards, ...cards], images: [...stage.images, ...add.images] },
      stage.cards.length
    )
  })
  for (const [k, type] of [
    ['Replace', 'img'],
    ['Glow', 'emit'],
    ['Side', 'side'],
    ['Top', 'top']
  ]) {
    click(k, () => {
      surface = type
      el('Surface').click()
    })
  }
  el('Surface').onchange = handle(async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    await run(async () => {
      const { data } = await readPlate(file)
      const cards = [...stage.cards]
      cards[index] = {
        ...active(),
        [surface]: stage.images.length,
        ...(surface === 'img' && active().sequence
          ? { sequence: undefined, sequenceOnce: undefined, frames: 1 }
          : {}),
        ...(['top', 'side'].includes(surface) ? { kind: 'box' } : {})
      }
      await install(cleanStage({ ...stage, cards, images: [...stage.images, data] }), index)
    })
  })
  click('Sample', () => run(() => install(tidewatch(p.length))))
  click('Clear', () => {
    reset()
    set(newStage(), 0)
  })
  click('Copy', () => {
    const c = cardAt(active(), f)
    set(
      {
        ...stage,
        cards: [
          ...stage.cards,
          { ...c, uid: crypto.randomUUID(), keys: {}, x: c.x + 0.4, name: c.name.slice(0, 84) + ' copy' }
        ]
      },
      stage.cards.length
    )
    el('List').lastElementChild?.scrollIntoView({ block: 'nearest' })
  })
  click('Delete', () => set(cleanStage({ ...stage, cards: stage.cards.filter((_, i) => i !== index) })))
  click('Solo', () => {
    solo = !solo
    refresh()
  })
  click('Undo', () => {
    const prior = stack.pop()
    reset()
    set(prior.stage, prior.index, false)
  })
  click('Ground', () => patch({ y: 0 }))
  click('Cover', () => {
    patch(coverMove(stage, active(), p))
    msg(
      'Wall fitted to all ' +
        p.length +
        ' stage camera frames with 4% extra coverage. Check transparency and the final 2D crop separately.'
    )
  })
  click('Hide', () => patch({ visible: !active().visible }))
  change('Kind', kind => patch({ kind }))
  change('Name', v => patch({ name: v.trim() || active().name }))
  change('Front', v => patch({ front: v === '1' }))
  change('Mode', draw)
  el('Search').oninput = cards
  for (const k of ['Follow', 'Enabled'])
    change(k, () => set({ ...stage, [k.toLowerCase()]: el(k).checked }))
  change('Ease', ease => camera({ ease }))
  function objectKey(remove) {
    const c = cardAt(active(), f)
    const keys = { ...c.keys }
    if (remove && keys[f]) delete keys[f]
    else keys[f] = cardPose(c, el('ObjEase').value)
    patch(Object.keys(keys).length ? { keys } : { ...c, keys })
  }
  click('ObjKey', () => objectKey(true))
  change('ObjEase', () => objectKey(false))
  change('Preset', v => {
    el('Preset').value = ''
    if (v) set(motionPreset(stage, p.length, v, f))
  })
  click('Key', () => {
    const keys = { ...stage.keys }
    const eye = baseEyeAt(stage, f)
    if (keys[f]) delete keys[f]
    else keys[f] = { ...eye, ease: el('Ease').value }
    set({ ...stage, keys, ...(!Object.keys(keys).length ? { eye } : {}) })
  })
  for (const k of ['Prev', 'Next'])
    click(k, () => {
      const keys = Object.keys(stage.keys).map(Number)
      f = k === 'Prev' ? (keys.findLast(i => i < f) ?? keys.at(-1)) : (keys.find(i => i > f) ?? keys[0])
      draw()
    })
  slider.oninput = () => {
    stop()
    f = +slider.value
    draw()
  }
  el('Play').onclick = () => {
    if (playing) return stop()
    el('Play').textContent = 'Pause'
    playing = true
    exchange.start()
    const start = performance.now(),
      first = f
    function tick(t) {
      if (!playing || !dlg.open) return
      const n = 1 + ((first - 1 + Math.max(0, Math.floor(((t - start) * p.fps) / 1000))) % p.length)
      if (n !== f) {
        exchange.tick(f, n, p.length)
        f = n
        draw()
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  map.onpointerdown = e => {
    stop()
    const hit = plot.hits.find(pt => Math.hypot(pt.x - e.offsetX * 2, pt.y - e.offsetY * 2) < 26)
    if (!hit) return
    if (hit.i < 0 && takeAt(stage, f) !== stage)
      return msg('Switch to Working in Camera before moving this view.')
    if (hit.i >= 0) index = hit.i
    const pos = hit.i < 0 ? baseEyeAt(stage, f) : worldCard(stage, active(), f)
    drag = { x: e.clientX, y: e.clientY, origin: pos, scale: plot.scale, cam: hit.i < 0, moved: false }
    map.setPointerCapture(e.pointerId)
    refresh()
    el('List').querySelector('.chosen')?.scrollIntoView({ block: 'nearest' })
  }
  map.onpointermove = e => {
    if (!drag) return
    if (!drag.moved) remember()
    drag.moved = true
    const delta = {
      x: clamp(drag.origin.x + ((e.clientX - drag.x) * 2) / drag.scale, -250, 250),
      z: clamp(drag.origin.z - ((e.clientY - drag.y) * 2) / drag.scale, -250, 250)
    }
    if (drag.cam) camera(delta, false)
    else patch(localPoint(stage, active(), f, { ...drag.origin, ...delta }), false)
  }
  map.onlostpointercapture = () => {
    drag = null
  }
  // Convert a pointer ray to the card's bottom plane. Dragging preserves Z
  // on a vertical card, or Y on the ground. Lens and framing stay unchanged.
  function place(e, c) {
    const v = preview(),
      eye = eyeAt(v.stage, f)
    const r = shot.getBoundingClientRect()
    const k = Math.min(r.width / p.width, r.height / p.height)
    const [px, py] = transformPoint(inverse(cameraMatrix({ ...v, stage: null }, f)), [
      (e.clientX - r.x - r.width / 2) / k + p.width / 2,
      (e.clientY - r.y - r.height / 2) / k + p.height / 2
    ])
    const rad = Math.PI / 180,
      a = eye.yaw * rad,
      b = eye.pitch * rad
    const F = focal(p.width, eye.fov),
      sx = (px - p.width / 2) / F,
      sy = (p.height / 2 - py) / F
    const z = Math.cos(b) + sy * Math.sin(b)
    const dx = sx * Math.cos(a) + z * Math.sin(a),
      dy = sy * Math.cos(b) - Math.sin(b),
      dz = z * Math.cos(a) - sx * Math.sin(a)
    const floor = c.kind === 'floor'
    const t = floor ? (c.y - eye.y) / dy : (c.z - eye.z) / dz
    if (!Number.isFinite(t) || t <= 0 || t > 500) return
    return { x: t * dx, y: floor ? 0 : t * dy, z: floor ? t * dz : 0 }
  }
  shot.onpointerdown = e => {
    if (!active() || e.button !== 0) return
    stop()
    const origin = worldCard(stage, active(), f),
      start = place(e, origin)
    if (!start) return
    drag = { origin, start, moved: false }
    shot.setPointerCapture(e.pointerId)
  }
  shot.onpointermove = e => {
    if (!drag?.start) return
    const here = place(e, drag.origin)
    if (!here) return
    if (!drag.moved) remember()
    drag.moved = true
    patch(
      localPoint(
        stage,
        active(),
        f,
        Object.fromEntries(
          ['x', 'y', 'z'].map(k => [k, clamp(drag.origin[k] + here[k] - drag.start[k], -250, 250)])
        )
      ),
      false
    )
  }
  shot.onlostpointercapture = () => {
    drag = null
  }
  click('Save', () =>
    run(async () => {
      const data = new TextEncoder().encode(JSON.stringify({ celwickSet: 2, stage: cleanStage(stage) }))
      if (data.length > 32 * 1024 * 1024) throw Error('Set exceeds 32 MiB.')
      if (await saveFile({ name: p.name + '.set.json', data }))
        msg('Reusable set saved with camera keys and embedded textures.')
    })
  )
  click('Audit', () =>
    run(async () => {
      const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 808 }),
        g = c.getContext('2d')
      g.fillStyle = '#1b1e24'
      g.fillRect(0, 0, c.width, c.height)
      const eye = eyeAt(stage, f)
      const views = [
        ['CAMERA', {}],
        ['TRUCK LEFT', { x: eye.x - 0.6 }],
        ['TRUCK RIGHT', { x: eye.x + 0.6 }],
        ['HIGH ANGLE', { y: eye.y + 1, pitch: eye.pitch + 9 }]
      ]
      for (const [i, [name, delta]] of views.entries()) {
        const v = {
          ...preview(),
          stage: { ...stage, eye: { ...eye, ...delta }, keys: {}, cuts: undefined, optics: undefined }
        }
        paint(shot.getContext('2d'), v, f)
        const x = (i % 2) * 640,
          y = Math.floor(i / 2) * 404,
          k = Math.min(632 / p.width, 360 / p.height)
        g.drawImage(
          shot,
          x + 320 - (p.width * k) / 2,
          y + 185 - (p.height * k) / 2,
          p.width * k,
          p.height * k
        )
        g.fillStyle = '#f6cd83'
        g.font = 'bold 15px sans-serif'
        g.fillText(name + '    /    ' + f, x + 12, y + 390)
      }
      draw()
      const blob = await new Promise(done => c.toBlob(done))
      if (await saveFile({ name: p.name + '-views.png', data: new Uint8Array(await blob.arrayBuffer()) }))
        msg('Four-view sheet saved.')
    })
  )
  click('Cancel', () => dlg.close())
  click('Apply', () => {
    checkInputs(stage)
    const [warning] = setWarnings({
      ...p,
      stage: stage.cards.length ? stage : { ...stage, enabled: false }
    })
    if (warning && !window.confirm(warning + ' Apply with this warning?')) return
    const project = { ...p }
    if (stage.cards.length) project.stage = cleanStage(stage)
    else delete project.stage
    serialize(project)
    dlg.close()
    apply(project, f)
  })
  dlg.oncancel = e => {
    if (busy) e.preventDefault()
  }
  const resize = new ResizeObserver(() => {
    if (dlg.open) plot = overhead(map, stage, f, index)
  })
  const context = id => ({
    root: el(id),
    p,
    stage: () => stage,
    index: () => index,
    frame: () => f,
    active,
    set,
    patch,
    install,
    msg,
    handle,
    run,
    draw,
    seek,
    preview,
    stop,
    dlg
  })
  panels.Sets = setupSets(context('Sets'))
  panels.Space = setupSpace(context('Space'))
  panels.Camera = setupCamera(context('Camera'))
  const exchange = setupExchange(context('Output'))
  panels.Output = exchange.refresh
  function openTool(next) {
    tool = next
    for (const b of el('Tabs').children) {
      const selected = b.dataset.tool === tool
      b.setAttribute('aria-pressed', selected)
      el(b.dataset.tool).hidden = !selected
    }
    el('Tabs').parentNode.scrollTop = 0
  }
  for (const b of el('Tabs').children)
    b.onclick = handle(() => {
      openTool(b.dataset.tool)
      draw()
    })
  openTool(tool)
  dlg.onclose = () => {
    exchange.dispose()
    stop()
    resize.disconnect()
    shot.width = 0
    dlg.remove()
  }
  msg(
    'Drag points in the top view. Camera edits change the whole shot until you add a key. Folder imports replace this set.'
  )
  dlg.showModal()
  resize.observe(map)
  refresh()
}
