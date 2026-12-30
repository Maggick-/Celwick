import { paint } from './render.js'
import { trackCard } from './card-track.js'
import { displayMatrix } from './drawing.js'
import { mixPose, setGaze, bakeGaze, handoff, continuedGrip, setPass, bakePass } from './character.js'
import { controllerSize } from './acting.js'
import { canParent, activeContact, pivotOf } from './rig.js'
import { clamp, serialize, parseProject } from './model.js'

function actionWindow(p, index, f, title, fields, controls, commit, guide) {
  const dialog = document.createElement('dialog')
  dialog.className = 'actingWindow'
  dialog.innerHTML = `<div class="heading"><h2></h2><span></span></div>
  <div class="actingBody"><aside>
    <div class="actingScene"><canvas id="actingPreview"></canvas><button id="actingCompare">Before</button></div>
    <label class="actingFrame">Preview frame<input id="actingFrame" type="range" min="1" step="1"><output id="actingNumber"></output></label>
  </aside><section>${fields}</section></div>
  <div class="actions"><span id="actingMessage" role="status"></span><button id="actingCancel">Cancel</button>${controls}<button class="primary" id="actingApply"></button></div>`
  document.body.append(dialog)
  const get = id => dialog.querySelector('#' + id)
  dialog.querySelector('h2').textContent = title
  dialog.querySelector('.heading span').textContent = p.layers[index].name + '   /   ' + p.fps + ' fps'
  const canvas = get('actingPreview'),
    scrub = get('actingFrame'),
    apply = get('actingApply')
  scrub.max = p.length
  scrub.value = f
  canvas.width = p.width
  canvas.height = p.height
  const ctx = canvas.getContext('2d')
  let before = false,
    next = p
  function draw() {
    const n = +scrub.value
    scrub.style.setProperty('--pos', p.length === 1 ? '0%' : (100 * (n - 1)) / (p.length - 1) + '%')
    get('actingNumber').textContent = n + ' / ' + p.length
    paint(ctx, before ? p : next, n)
    if (!before && next !== p) guide?.(ctx, next, n)
  }
  function preview(build) {
    next = p
    try {
      next = build()
      get('actingMessage').textContent = ''
      apply.disabled = false
    } catch (e) {
      get('actingMessage').textContent = e.message
      apply.disabled = true
    }
    draw()
  }
  function save(produce) {
    try {
      const result = produce ? produce() : next
      parseProject(serialize(result))
      commit(result, index)
      dialog.close()
    } catch (e) {
      get('actingMessage').textContent = e.message
    }
  }
  apply.onclick = () => save()
  get('actingCancel').onclick = () => dialog.close()
  get('actingCompare').onclick = e => {
    before = !before
    e.target.textContent = before ? 'After' : 'Before'
    draw()
  }
  scrub.oninput = draw
  dialog.onclose = () => {
    canvas.width = 0
    dialog.remove()
  }
  dialog.showModal()
  return { get, apply, preview, save, scrub }
}

export function cardTrackEditor(p, index, f, commit) {
  const old = p.layers[index].cardTrack
  const layerIndex = old ? index : 0
  const { get, apply, preview } = actionWindow(
    p,
    index,
    f,
    'Track a card',
    `
    <label class="field">Card<select id="trackSource"></select></label>
    <label class="field">Surface<select id="trackFace"><option value="main">Main</option><option value="side">Box side</option><option value="top">Box top</option></select></label>
    <div class="pair">
      <label class="field">From left %<input id="trackU" type="number" min="0" max="100"></label>
      <label class="field">From top %<input id="trackV" type="number" min="0" max="100"></label>
    </div>
    <p>Follow the crosshair as you scrub. The hidden layer can drive a gaze, hand or prop. Use 100% camera parallax on the character.</p>
    <p id="trackHint"></p>
    <label class="inline"><input id="trackLive" type="checkbox">Follow camera and card edits live</label>
    <p>Saved motion keys take over if a surface disappears. Turn off live tracking to bake the current motion.</p>`,
    '',
    q => commit(q, layerIndex),
    (ctx, q, n) => {
      const [a, b, c, d, x, y] = displayMatrix(q, layerIndex, n),
        u = x + (a * q.width) / 2 + (c * q.height) / 2,
        v = y + (b * q.width) / 2 + (d * q.height) / 2
      ctx.save()
      ctx.translate(u, v)
      const k = q.width / 880
      ctx.scale(k, k)
      ctx.beginPath()
      ctx.arc(0, 0, 13, 0, Math.PI * 2)
      ctx.moveTo(-20, 0)
      ctx.lineTo(20, 0)
      ctx.moveTo(0, -20)
      ctx.lineTo(0, 20)
      ctx.lineWidth = 4
      ctx.strokeStyle = '#17243b'
      ctx.stroke()
      ctx.lineWidth = 2
      ctx.strokeStyle = '#89ffe4'
      ctx.stroke()
      ctx.restore()
    }
  )
  const source = get('trackSource'),
    face = get('trackFace')
  p.stage.cards.forEach((c, i) => source.add(new Option(i + 1 + ' · ' + c.name, i)))
  if (old)
    source.value = String(
      old.uid
        ? p.stage.cards.findIndex(c => c.uid === old.uid)
        : p.stage.cards[old.slot]?.name === old.name
          ? old.slot
          : p.stage.cards.findIndex(c => c.name === old.name)
    )
  face.value = old?.face ?? 'main'
  get('trackLive').checked = !old || !!old.live
  get('trackU').value = old?.u ?? 50
  get('trackV').value = old?.v ?? 50
  get('trackHint').textContent =
    old && source.selectedIndex < 0
      ? 'Missing target. Select a replacement or cancel to keep the sampled motion.'
      : old
        ? 'Replace all motion keys on this helper and reset its pivot. Check the card selection first.'
        : 'Create one motion key per frame. The card rectangle is sampled independently of sprite changes and occlusion.'
  apply.textContent = old ? 'Replace track' : 'Create track'
  function refresh() {
    const box = p.stage.cards[source.selectedIndex]?.kind === 'box'
    face.disabled = !box
    if (!box) face.value = 'main'
    preview(() =>
      trackCard(p, index, source.selectedIndex, {
        u: get('trackU').valueAsNumber,
        v: get('trackV').valueAsNumber,
        face: face.value,
        live: get('trackLive').checked
      })
    )
  }
  source.closest('section').oninput = refresh
  refresh()
}

const positions = [
  'Upper left',
  'Up',
  'Upper right',
  'Left',
  'Center',
  'Right',
  'Lower left',
  'Down',
  'Lower right'
]
export function passEditor(p, index, f, commit) {
  const { get, apply, preview, save } = actionWindow(
    p,
    index,
    f,
    'Pass a prop',
    `
    <div class="pair">
      <label class="field">From<select id="passFrom"></select></label>
      <label class="field">To<select id="passTo"></select></label>
      <label class="field">Start frame<input type="number" id="passStart" min="1"></label>
      <label class="field">End frame<input type="number" id="passEnd" min="2"></label>
      <label class="field">From X offset<input type="number" id="passFromX"></label>
      <label class="field">To X offset<input type="number" id="passToX"></label>
      <label class="field">From Y offset<input type="number" id="passFromY"></label>
      <label class="field">To Y offset<input type="number" id="passToY"></label>
    </div>
    <label class="field">Timing<select id="passCurve"><option value="smooth">Ease in and out</option><option value="linear">Linear</option></select></label>
    <p>The prop’s pivot follows the first hand before the transfer, then follows the second. Offsets rotate and scale with each hand.</p>
    <p>Position keys are overridden while the pass is active. Rotation and scale remain editable. Bake to write motion keys on every frame.</p>`,
    '<button id="passRemove">Remove</button><button class="secondary" id="passBake">Bake pass</button>',
    commit
  )
  const stored = p.layers[index].pass
  apply.textContent = 'Follow hands'
  for (const [part, key] of [
    ['From', 'from'],
    ['To', 'to']
  ]) {
    const anchor = stored?.[key]
    chooseTarget(p, index, get('pass' + part), anchor?.id)
    get('pass' + part + 'X').value = anchor?.x ?? 0
    get('pass' + part + 'Y').value = anchor?.y ?? 0
  }
  if (!stored && get('passTo').length > 1) get('passTo').selectedIndex = 1
  get('passStart').value = stored?.first ?? Math.max(1, Math.min(f, p.length - 1))
  get('passEnd').value = stored?.last ?? Math.min(p.length, f + 5)
  get('passCurve').value = stored?.curve ?? 'smooth'
  const read = key => ({
    id: get('pass' + key).value,
    x: get('pass' + key + 'X').valueAsNumber,
    y: get('pass' + key + 'Y').valueAsNumber
  })
  const build = () =>
    setPass(p, index, {
      first: +get('passStart').value,
      last: +get('passEnd').value,
      curve: get('passCurve').value,
      from: read('From'),
      to: read('To')
    })
  function refresh() {
    preview(build)
    get('passBake').disabled = apply.disabled
  }
  get('passRemove').disabled = !stored
  get('passRemove').onclick = () => save(() => setPass(p, index, null))
  get('passBake').onclick = () => save(() => bakePass(build(), index))
  get('passCurve').closest('section').oninput = refresh
  refresh()
}
export function poseController(p, index, f, commit) {
  const row = p.layers[index],
    book = row.poseBook
  const { get, apply, preview, save } = actionWindow(
    p,
    index,
    f,
    'Pose controller',
    `
  <label class="field">Control<select id="mixMode">
   <option value="pair">Slider · 2 poses</option><option value="three">Slider · 3 poses</option>
   <option value="grid">Grid · 3 × 3</option></select></label>
  <div id="mixGrid"></div>
  <div id="mixAxes"><label>X <input type="range" id="mixX"><output id="mixXOut"></output></label>
  <label>Y <input type="range" id="mixY"><output id="mixYOut"></output></label></div>
  <div id="mixNames"></div>
  <label class="inline"><input id="mixDrawings" type="checkbox">Switch saved drawings</label>
  <label class="field">Switch at % of each step<input type="number" id="mixThreshold" min="1" max="99"></label>
  <p>Choose a preset for each stop. Drag the marker or use the sliders. Keying writes the current mix on this branch and releases live grips from this frame.</p>`,
    '<button class="secondary" id="mixKeep">Save controls only</button>',
    commit
  )
  apply.textContent = 'Key frame ' + f
  const mode = get('mixMode'),
    grid = get('mixGrid'),
    names = get('mixNames'),
    x = get('mixX'),
    y = get('mixY')
  const stored = row.controller
  mode.value = stored?.mode ?? (book.length === 3 ? 'three' : 'pair')
  x.value = stored?.x ?? 50
  y.value = stored?.y ?? 50
  get('mixThreshold').value = stored?.threshold ?? 50
  get('mixDrawings').checked = stored?.drawings ?? false
  const marker = document.createElement('span')
  const stops = document.createElement('div')
  stops.id = 'mixStops'
  get('actingFrame').closest('aside').append(stops)
  let stripKey = ''
  function updateStops(c) {
    // Reuse the preview raster for thumbnails. No permanent frame cache.
    const key = JSON.stringify([c.mode, c.poses, c.drawings])
    if (stripKey === key) return
    stripKey = key
    stops.replaceChildren()
    const canvas = get('actingPreview')
    const columns = c.mode === 'pair' ? 2 : 3
    for (const [i, name] of c.poses.entries()) {
      const u = ((i % columns) * 100) / (columns - 1),
        v = c.mode === 'grid' ? Math.floor(i / 3) * 50 : 50
      const stop = document.createElement('button'),
        thumb = document.createElement('canvas')
      const title = document.createElement('span')
      title.textContent = name
      stop.title = name
      stop.append(thumb, title)
      thumb.width = 162
      thumb.height = 94
      try {
        const pose = mixPose(p, index, f, { ...c, x: u, y: v })
        paint(canvas.getContext('2d'), pose, f)
        const scale = Math.min(thumb.width / canvas.width, thumb.height / canvas.height)
        const w = canvas.width * scale,
          h = canvas.height * scale
        thumb.getContext('2d').drawImage(canvas, (thumb.width - w) / 2, (thumb.height - h) / 2, w, h)
      } catch (e) {
        stop.title = e.message
      }
      stop.onclick = () => {
        x.value = u
        y.value = v
        refresh()
      }
      stops.append(stop)
    }
  }
  const choices = new Map()
  if (stored) choices.set(stored.mode, stored.poses)
  function config() {
    return {
      mode: mode.value,
      x: +x.value,
      y: +y.value,
      threshold: get('mixThreshold').valueAsNumber,
      drawings: get('mixDrawings').checked,
      poses: Array.from(names.querySelectorAll('select'), s => s.value)
    }
  }
  function refresh() {
    const c = config()
    choices.set(mode.value, c.poses)
    get('mixXOut').value = c.x + '%'
    get('mixYOut').value = c.y + '%'
    x.style.setProperty('--pos', c.x + '%')
    y.style.setProperty('--pos', c.y + '%')
    marker.style.left = x.value + '%'
    marker.style.top = y.value + '%'
    for (const [i, b] of [...grid.querySelectorAll('button')].entries()) b.title = c.poses[i]
    updateStops(c)
    preview(() => mixPose(p, index, f, c))
  }
  function setup() {
    const isGrid = mode.value === 'grid',
      count = controllerSize(mode.value)
    grid.hidden = !isGrid
    y.parentElement.hidden = !isGrid
    grid.replaceChildren(marker)
    names.replaceChildren()
    names.style.gridTemplateColumns = 'repeat(' + Math.min(3, count) + ',minmax(0,1fr))'
    for (let i = 0; i < count; i++) {
      const sel = document.createElement('select')
      for (const pose of book) sel.add(new Option(pose.name, pose.name))
      sel.value = choices.get(mode.value)?.[i] ?? book[Math.min(i, book.length - 1)].name
      const key = isGrid ? positions[i] : 'Stop ' + (i + 1)
      const label = document.createElement('label')
      label.textContent = key
      sel.setAttribute('aria-label', key)
      label.append(sel)
      names.append(label)
      if (isGrid) {
        const stop = document.createElement('button')
        stop.style.left = (i % 3) * 50 + '%'
        stop.style.top = Math.floor(i / 3) * 50 + '%'
        stop.setAttribute('aria-label', 'Show ' + key.toLowerCase())
        const jump = () => {
          x.value = (i % 3) * 50
          y.value = Math.floor(i / 3) * 50
          refresh()
        }
        stop.onclick = e => {
          if (!e.detail) jump()
        }
        stop.onpointerdown = e => {
          if (e.button !== 0) return
          e.stopPropagation()
          grid.setPointerCapture(e.pointerId)
          jump()
        }
        grid.append(stop)
      }
    }
    refresh()
  }
  const drag = e => {
    const b = grid.getBoundingClientRect()
    x.value = clamp((100 * (e.clientX - b.left)) / b.width, 0, 100)
    y.value = clamp((100 * (e.clientY - b.top)) / b.height, 0, 100)
    refresh()
  }
  grid.onpointerdown = e => {
    if (e.button !== 0 || e.target.closest('button')) return
    grid.setPointerCapture(e.pointerId)
    drag(e)
  }
  grid.onpointermove = e => {
    if (grid.hasPointerCapture(e.pointerId)) drag(e)
  }
  get('mixKeep').onclick = () => save(() => mixPose(p, index, f, config(), false))
  mode.onchange = setup
  for (const el of [names, x, y, get('mixThreshold'), get('mixDrawings')]) el.oninput = refresh
  setup()
}

function chooseTarget(p, index, select, value) {
  for (const [i, r] of p.layers.entries()) {
    if (canParent(p, index, i)) select.add(new Option(r.name, r.id))
  }
  if (value) select.value = value
  if (!select.options.length) select.add(new Option('Add another layer first', ''))
}

export function gazeEditor(p, index, f, commit) {
  const row = p.layers[index]
  const { get, apply, preview, save } = actionWindow(
    p,
    index,
    f,
    'Gaze target',
    `
    <label class="field">Follow pivot of<select id="aimTarget"></select></label>
    <label class="field">Drive<select id="aimMode"><option value="turn">Head or prop · rotate</option><option value="eyes">Pupils · move</option></select></label>
    <div class="pair">
      <label class="field">Strength %<input type="number" id="aimWeight" min="0" max="100"></label>
      <label class="field">Delay · frames<input type="number" id="aimLag" min="0" max="24"></label>
    </div>
    <div class="pair" id="aimTurn">
      <label class="field">Facing °<input type="number" id="aimAxis" min="-180" max="180"></label>
      <label class="field">Max turn °<input type="number" id="aimLimit" min="0" max="180"></label>
    </div>
    <label class="field" id="aimTravel">Travel · px<input type="number" id="aimRadius" min="0" max="20000"></label>
    <p id="aimHelp"></p>
    <p>The target may be hidden. Scrub to check the whole shot. Bake writes one local motion key per frame and disconnects this layer.</p>`,
    '<button id="aimRemove">Remove</button><button id="aimBake" class="secondary">Bake gaze</button>',
    commit
  )
  apply.textContent = 'Follow target'
  const g = row.gaze ?? { mode: 'turn', axis: 0, weight: 100, lag: 0, limit: 25, radius: 7 }
  const target = get('aimTarget'),
    mode = get('aimMode')
  chooseTarget(p, index, target, g.target)
  mode.value = g.mode
  const fields = ['Weight', 'Lag', 'Axis', 'Limit', 'Radius']
  const read = () => ({
    target: target.value,
    mode: mode.value,
    ...Object.fromEntries(fields.map(k => [k.toLowerCase(), get('aim' + k).valueAsNumber]))
  })
  function refresh() {
    const eyes = mode.value === 'eyes'
    get('aimTurn').hidden = eyes
    get('aimTravel').hidden = !eyes
    get('aimHelp').textContent = eyes
      ? 'Use a separate pupil layer. Travel limits the displacement in the parent’s local space.'
      : 'Facing is the artwork’s resting direction. Right is 0°, up is −90°. Max turn limits correction around the keyed angle.'
    preview(() => setGaze(p, index, read()))
    get('aimBake').disabled = apply.disabled
  }
  for (const k of fields) {
    get('aim' + k).value = g[k.toLowerCase()]
    get('aim' + k).oninput = refresh
  }
  get('aimRemove').disabled = !row.gaze
  get('aimRemove').onclick = () => save(() => setGaze(p, index, null))
  get('aimBake').onclick = () => save(() => bakeGaze(setGaze(p, index, read()), index))
  target.onchange = mode.onchange = refresh
  refresh()
}

export function gripEditor(p, index, f, commit) {
  const row = p.layers[index],
    c = activeContact(row, f)
  const { get, apply, preview, scrub } = actionWindow(
    p,
    index,
    f,
    'Transfer a grip',
    `
    <label class="field">Move to pivot of<select id="gripTarget"></select></label>
    <div class="pair">
      <label class="field">Start frame<input type="number" id="gripFirst" min="1"></label>
      <label class="field">End frame<input type="number" id="gripLast" min="1"></label>
    </div>
    <div class="pair">
      <label class="field">Local X offset<input type="number" id="gripX" value="0"></label>
      <label class="field">Local Y offset<input type="number" id="gripY" value="0"></label>
    </div>
    <label class="field">Timing<select id="gripCurve"><option value="smooth">Ease in and out</option><option value="linear">Linear</option></select></label>
    <label class="inline"><input type="checkbox" checked id="gripHold">Continue to end of original range</label>
    <p id="gripFrom"></p>
    <p>Starts on a contact established in Contact range. Both grips remain live. Scrub to check reach and edit the offset if the hand falls short.</p>`,
    '',
    commit
  )
  apply.textContent = 'Transfer grip'
  const target = get('gripTarget'),
    first = get('gripFirst'),
    last = get('gripLast')
  chooseTarget(p, index, target)
  if (c?.prop === target.value && target.length > 1) target.selectedIndex = 1
  first.max = last.max = p.length
  first.value = f
  last.value = Math.min(p.length, f + 5)
  if (c?.handoff) {
    const h = c.handoff
    target.value = h.prop
    const pivot = pivotOf(
      p,
      p.layers.find(r => r.id === h.prop)
    )
    get('gripX').value = h.x - pivot.x
    get('gripY').value = h.y - pivot.y
    get('gripCurve').value = h.curve
    get('gripHold').checked = !!continuedGrip(row, c)
    first.value = c.first
    last.value = c.last
  }
  function refresh() {
    const source = activeContact(row, +first.value)
    get('gripFrom').textContent = source
      ? 'From ' +
        (p.layers.find(r => r.id === source.prop)?.name ?? 'scene point') +
        ' · original range ends at ' +
        (continuedGrip(row, source)?.last ?? source.last) +
        '.'
      : ''
    preview(() =>
      handoff(p, index, {
        first: +first.value,
        last: +last.value,
        target: target.value,
        curve: get('gripCurve').value,
        dx: get('gripX').valueAsNumber,
        dy: get('gripY').valueAsNumber,
        hold: get('gripHold').checked
      })
    )
  }
  for (const id of ['gripTarget', 'gripFirst', 'gripLast', 'gripX', 'gripY', 'gripCurve', 'gripHold'])
    get(id).oninput = refresh
  scrub.value = last.value
  refresh()
}
