import {
  clamp,
  blends,
  defaultCurve,
  layer,
  blank,
  demo,
  poseAt,
  keyPose,
  drawing,
  frames,
  editRow,
  addStroke,
  parseProject,
  serialize,
  projectLimit
} from './model.js'
import {
  uid,
  inverse,
  transformPoint,
  writeCel,
  copyCel,
  copyLayer,
  groupOpacity,
  removeLayer,
  expressionDemo
} from './rig.js'
import { rigPanel } from './rig-ui.js'
import { opacityAt, opacityDialog, setOpacity } from './opacity.js'
import { cableDemo } from './cable.js'
import { firefly, doubleStrap } from './acting-demo.js'
import { onionPanel } from './onion.js'
import { ravineDemo } from './ravine.js'
import { petalDemo } from './petal.js'
import { lanternDemo } from './lantern21.js'
import { harborDemo } from './tidewatch.js'
import { finishPanel } from './finish-ui.js'
import { effectEditor } from './effects.js'
import { editLight } from './light-ui.js'
import { importOra } from './ora-reader.js'
import { alignLine, getGuides, guideDialog, guideOverlay } from './guides.js'
import { syncDemo } from './calibration.js'
import { windowDemo } from './window.js'
import { audioTrack, importWav } from './audio.js'
import { curveEditor, motionPath, timingPatch } from './curve.js'
import {
  pressure,
  stabilize,
  displayMatrix,
  dragDelta,
  hitTest,
  moveStroke,
  strokeOverlay
} from './drawing.js'
import { paint, raster, loadImages, importImage, resetCache } from './render.js'
import { icon } from './icons.js'
import { timeline } from './timeline.js'
import { retakePanel } from './retakes-ui.js'
import { inkPanel } from './ink-ui.js'
import { scanPanel } from './scans.js'
import { draft, saveFile, snapshot } from './storage.js'
import { recovery, customKeys, binding, updateHints, keyHint } from './workspace.js'
import { showBoard } from './board.js'
import { toast, colorDialog, confirmChange, rename, settings, exportDialog, shortcuts } from './dialogs.js'

const $ = id => document.getElementById(id)
const all = s => document.querySelectorAll(s)
const active = (key, on) =>
  all('[data-action="' + key + '"]').forEach(b => b.classList.toggle('active', on))
const disable = (key, on) => all('[data-action="' + key + '"]').forEach(b => (b.disabled = on))
const viewport = $('viewport'),
  canvas = $('canvas'),
  ctx = canvas.getContext('2d')
const tools = {
  move: ['Move layer', 'V'],
  points: ['Edit points', 'A'],
  brush: ['Brush', 'B'],
  eraser: ['Eraser', 'E'],
  fill: ['Fill', 'F'],
  line: ['Line', 'U'],
  rect: ['Rectangle', 'R'],
  ellipse: ['Ellipse', 'O'],
  dropper: ['Eyedropper', 'I'],
  hand: ['Hand', 'H']
}
const menus = {
  File: [
    ['new', 'New scene', 'Ctrl N'],
    ['open', 'Open project…', 'Ctrl O'],
    ['recovery', 'Recover a scene…'],
    ['save', 'Save project…', 'Ctrl S'],
    ['image', 'Import image…'],
    ['backdrop', 'Full-size background…'],
    ['ora', 'Import OpenRaster…'],
    ['scans', 'Clean scanned drawings…'],
    ['audio', 'Import WAV…'],
    null,
    ['settings', 'Scene settings…'],
    ['export', 'Export…'],
    null,
    ['demo', 'Open Windward example'],
    ['expression', 'Open Sidelong Glance rig'],
    ['cable', 'Open Cable Car · IK'],
    ['firefly', 'Open Firefly · Acting'],
    ['doubleStrap', 'Open Double Strap · Handoff'],
    ['petal', 'Open Petal'],
    ['signal', 'Open The Signal · 2.5D'],
    ['harbor', 'Open Tidewatch · Cards'],
    ['ravine', 'Open Across the Ravine']
  ],
  Edit: [
    ['undo', 'Undo', 'Ctrl Z'],
    ['redo', 'Redo', 'Ctrl Shift Z'],
    null,
    ['copy', 'Copy drawing', 'Ctrl C'],
    ['retakes', 'Timing and exposure sheet…'],
    ['inkSetup', 'Ink and color…'],
    ['paste', 'Paste drawing', 'Ctrl V'],
    ['blank', 'Insert blank cel', 'F7'],
    ['duplicate', 'Duplicate drawing', 'F6'],
    ['delete', 'Delete cel', 'Del'],
    ['key', 'Toggle motion key', 'K']
  ],
  View: [
    ['fit', 'Fit scene', '0'],
    ['more', 'Zoom in', '+'],
    ['less', 'Zoom out', '−'],
    null,
    ['camera', 'Animate camera', 'C'],
    ['guides', 'Composition guides', 'G'],
    ['guidePrefs', 'Drawing guide settings…'],
    ['cards', 'Card stage…'],
    ['onion', 'Onion skin', 'N'],
    ['onionOptions', 'Onion skin settings…'],
    ['loop', 'Loop playback', 'L']
  ],
  Help: [
    ['help', 'Keyboard shortcuts', '?'],
    ['customKeys', 'Customize shortcuts…'],
    ['demo', 'Open Windward example'],
    ['expression', 'Open Sidelong Glance rig']
  ],
  Layer: [
    ['addLayer', 'New layer'],
    ['image', 'Import image…'],
    ['rename', 'Rename…'],
    ['copyLayer', 'Duplicate layer'],
    ['raise', 'Raise layer'],
    ['lower', 'Lower layer'],
    null,
    ['trash', 'Delete layer']
  ]
}
menus.File.push(['sync', 'Open Sync check'], ['window', 'Open Wind at the Window'])

let project = demo(),
  index = 1,
  frame = 1,
  saved = project,
  clipboard = null
let tool = 'brush',
  loop = true,
  playing = false,
  onion = false,
  onionPreview,
  guides = false
let guideOptions = getGuides()
guideOverlay($('guides'), guideOptions)
let plane = 'ink',
  pencilGrain,
  swatch = project.palette[0].id,
  selection = -1,
  oversize = false
let zoom = 1,
  dx = 0,
  dy = 0,
  gesture,
  saving,
  started,
  origin,
  ready = false
const undo = [],
  redo = []
const row = () => project.layers[index]
const state = () => ({ project, index, frame })
const dirty = () => saved !== project
const tracks = timeline({ select, seek, stop, commit, toast, camera: () => choose('camera') })
const sound = audioTrack({ commit, seek, stop, toast })
const rigs = rigPanel({
  state,
  commit,
  stop,
  toast,
  saveFile,
  loadImages,
  localPoint: e => penPoint(e),
  scenePoint: point,
  redraw: paintCanvas
})
const updateTiming = patch =>
  updatePose(timingPatch(poseAt(motionTarget(), frame), $('channel').value, patch))
const drawCurve = curveEditor($('curve'), curve => updateTiming({ curve, ease: 'curve' }))
const motionTarget = () => (tool === 'camera' ? project.camera : row())
const activeCel = () => drawing(row(), frame)
const selectedStroke = () => activeCel()?.strokes[selection]
const selectedSwatch = () => project.palette.find(c => c.id === swatch)
const finish = finishPanel({ state, commit, stop, toast, selected: () => selection, patchStroke })

function panel(id) {
  for (const b of all('#panels button')) {
    const show = b.dataset.panel === id
    b.classList.toggle('current', show)
    $(b.dataset.panel).hidden = !show
  }
  if (id === 'rigPanel') rigs.refresh()
}
for (const b of all('#panels button'))
  b.onclick = () => {
    stop()
    panel(b.dataset.panel)
    paintCanvas()
  }
for (const [value, text] of Object.entries(blends)) $('blend').add(new Option(text, value))

function effectUI() {
  const r = row()
  $('fxOpen').textContent = project.fxStacks?.find(s => s.id === r.fxStack)?.name || 'Effect groups…'
  $('fxOpen').disabled = r.locked
  $('lightOpen').disabled = r.locked
  $('lightOpen').classList.toggle('active', !!project.fxStacks?.find(s => s.id === r.fxStack)?.graph)
  $('mask').replaceChildren(new Option('None', ''))
  for (const item of project.layers) if (item !== r) $('mask').add(new Option(item.name, item.id))
  $('mask').value = r.mask || ''
  $('invert').checked = r.invert
  $('blend').value = r.blend
  $('depth').value = r.depth
  for (const id of ['mask', 'invert', 'blend', 'depth'])
    $(id).disabled = r.locked || (id === 'invert' && !r.mask)
}
for (const id of ['mask', 'invert', 'blend', 'depth'])
  $(id).onchange = e => {
    if (!editable(false)) return
    const v = e.target.value
    change(
      r => (r[id] = id === 'depth' ? clamp(+v, 0, 300) : id === 'invert' ? e.target.checked : v || null)
    )
  }
function updatePose(patch) {
  if (tool === 'camera') {
    const camera = { keys: { ...project.camera.keys } }
    keyPose(camera, frame, patch)
    commit({ ...project, camera })
  } else if (editable(false)) change(r => keyPose(r, frame, patch))
}
function toggleKey() {
  const target = motionTarget()
  if (!target.keys[frame]) return updatePose({})
  if (tool === 'camera') {
    const keys = { ...target.keys }
    delete keys[frame]
    commit({ ...project, camera: { keys } })
  } else if (editable(false)) change(r => delete r.keys[frame])
}

for (const el of all('[data-icon]')) {
  el.innerHTML = icon(el.dataset.icon, el.tagName === 'I' ? 16 : 18)
  if (el.title) el.setAttribute('aria-label', el.title)
}
for (const [key, [name, shortcut]] of Object.entries(tools)) {
  if (['brush', 'line', 'dropper'].includes(key)) $('toolbar').append(document.createElement('em'))
  const b = document.createElement('button')
  b.title = name + ' (' + shortcut + ')'
  b.setAttribute('aria-label', name)
  b.dataset.action = key
  b.innerHTML = icon(key, 21)
  $('toolbar').append(b)
}
function paletteUI() {
  $('swatches').replaceChildren()
  for (const item of project.palette) {
    const b = document.createElement('button')
    b.title = item.name + ' · ' + item.color
    b.dataset.swatch = item.id
    b.setAttribute('aria-label', 'Use ' + item.name)
    b.style.backgroundColor = item.color
    b.onclick = () => {
      swatch = item.id
      $('color').value = item.color
      updateBrush()
      if (tool === 'points' && selectedStroke()) patchStroke({ swatch, color: item.color })
    }
    $('swatches').append(b)
  }
  if (selectedSwatch()) $('color').value = selectedSwatch().color
  updateBrush()
}
async function editColor(create) {
  const item = create ? null : selectedSwatch()
  if (!item && project.palette.length >= 60) return toast('A palette holds up to 60 colors.')
  const result = await colorDialog(item, $('color').value)
  if (!result) return
  const value = { id: item?.id || uid(), ...result }
  swatch = value.id
  const palette = item
    ? project.palette.map(c => (c.id === swatch ? value : c))
    : [...project.palette, value]
  commit({ ...project, palette })
}
function choosePlane(next) {
  plane = next
  for (const b of all('[data-plane]')) b.classList.toggle('current', b.dataset.plane === next)
}
for (const b of all('[data-plane]'))
  b.onclick = () => {
    // Fence edits stay on the invisible construction plane when leaving it.
    if ((plane === 'boundary') !== (b.dataset.plane === 'boundary')) selection = -1
    choosePlane(b.dataset.plane)
    if (tool === 'points' && selectedStroke()) patchStroke({ plane })
    else paintCanvas()
  }
for (const [key, name, min, max] of [
  ['x', 'X (px)', -20000, 20000],
  ['y', 'Y (px)', -20000, 20000],
  ['angle', 'Rotation (°)', -3600, 3600],
  ['scale', 'Scale (%)', 1, 1000]
]) {
  const label = document.createElement('label')
  label.textContent = name
  const input = document.createElement('input')
  Object.assign(input, { type: 'number', id: key, min, max, step: 'any' })
  input.onchange = () => {
    if (input.value) updatePose({ [key]: clamp(+input.value, min, max) })
    else motionUI()
  }
  label.append(input)
  $('pose').append(label)
}

// History retains shared, immutable cels. A pen gesture or key drag is one undo.
function commit(p, i = index, f = frame) {
  undo.push(state())
  if (undo.length > 80) undo.shift()
  redo.length = 0
  restore({ project: p, index: i, frame: f })
}
function change(update) {
  commit(editRow(project, index, update))
}
function restore(s) {
  stop()
  if (s.index !== index || s.frame !== frame || s.project.layers[s.index]?.id !== row()?.id) selection = -1
  project = s.project
  index = s.index
  frame = Math.min(s.frame, project.length)
  refresh()
  scheduleDraft()
}
function history(from, to) {
  selection = -1
  if (!from.length) return
  to.push(state())
  restore(from.pop())
}
function scheduleDraft() {
  clearTimeout(saving)
  saving = setTimeout(async () => {
    try {
      await snapshot({
        id: sessionId,
        name: project.name,
        text: serialize(project),
        dirty: dirty(),
        index,
        frame
      })
    } catch (error) {
      toast('Recovery unavailable. Save a copy. ' + error.message)
    }
  }, 450)
}
function editable(requireVisible = true) {
  if (row().locked) {
    toast('Unlock this layer to edit it.')
    return false
  }
  if (requireVisible && (!row().visible || !groupOpacity(project, index, frame))) {
    toast('Show this layer to draw on it.')
    return false
  }
  return true
}
function select(i) {
  stop()
  if (tool === 'camera') choose('move')
  if (index !== i) {
    selection = -1
    index = i
    refresh()
  }
}
function seek(n) {
  const next = clamp(Math.round(n) || 1, 1, project.length)
  if (next !== frame) selection = -1
  frame = next
  if (!playing && (project.audio || project.audio2)) sound.scrub(frame)
  render()
}
function stop() {
  sound.stop()
  if (!playing) return
  playing = false
  document.querySelector('[data-action=play]').innerHTML = icon('play')
  render()
}
function tick(now) {
  if (!playing) return
  const { start, end, speed } = tracks.bounds()
  const elapsed = Math.max(
    0,
    Math.floor((sound.elapsed() ?? ((now - started) / 1000) * speed) * project.fps)
  )
  const n = origin + elapsed
  if (n > end && !loop) {
    seek(end)
    stop()
    return
  }
  const next = ((n - start) % (end - start + 1)) + start
  if (next !== frame) seek(next)
  animation = requestAnimationFrame(tick)
}
let animation
function play() {
  if (playing) return stop()
  cancelAnimationFrame(animation)
  playing = true
  document.querySelector('[data-action=play]').innerHTML = icon('pause')
  const { start, end, speed } = tracks.bounds()
  origin = frame >= end || frame < start ? start : frame
  sound.start({ origin, first: start, last: end, loop, speed })
  started = performance.now()
  seek(origin)
  animation = requestAnimationFrame(tick)
}

function view() {
  const w = project.width * zoom,
    h = project.height * zoom
  const maxX = Math.max(0, (w + viewport.clientWidth) / 2 - 50)
  const maxY = Math.max(0, (h + viewport.clientHeight) / 2 - 50)
  dx = clamp(dx, -maxX, maxX)
  dy = clamp(dy, -maxY, maxY)
  Object.assign($('paper').style, {
    width: w + 'px',
    height: h + 'px',
    left: (viewport.clientWidth - w) / 2 + dx + 'px',
    top: (viewport.clientHeight - h) / 2 + dy + 'px'
  })
  $('zoom').textContent = Math.round(zoom * 100) + '%'
  if (ready && tool === 'points') paintCanvas()
}
function fit() {
  zoom = Math.max(
    0.02,
    Math.min((viewport.clientWidth - 48) / project.width, (viewport.clientHeight - 42) / project.height)
  )
  dx = dy = 0
  view()
}
function magnify(factor, x = 0, y = 0) {
  const old = zoom
  zoom = clamp(zoom * factor, 0.02, 12)
  dx = x + ((dx - x) * zoom) / old
  dy = y + ((dy - y) * zoom) / old
  view()
}
new ResizeObserver(fit).observe(viewport)
viewport.onwheel = e => {
  e.preventDefault()
  const r = viewport.getBoundingClientRect()
  magnify(
    Math.exp(-clamp(e.deltaY, -150, 150) * 0.002),
    e.clientX - r.left - r.width / 2,
    e.clientY - r.top - r.height / 2
  )
}

function slider(input) {
  input.style.setProperty('--pos', (100 * (input.value - input.min)) / (input.max - input.min) + '%')
}
function updateBrush() {
  const color = $('color').value
  $('radiusOut').textContent = $('radius').value + ' px'
  $('alphaOut').textContent = $('alpha').value + '%'
  document.querySelector('#selectedColor span').textContent = color
  $('smoothOut').textContent = $('smooth').value + '%'
  $('toleranceOut').textContent = $('tolerance').value
  $('gapOut').textContent = +$('gap').value ? $('gap').value + ' px' : 'Off'
  all('#swatches button').forEach(b => b.classList.toggle('chosen', b.dataset.swatch === swatch))
  $('colorLabel').textContent = selectedSwatch() ? selectedSwatch().name + ' · shared' : 'Custom color'
  disable('palette', !selectedSwatch())
  all('input[type=range]').forEach(slider)
  const g = $('sample').getContext('2d')
  g.clearRect(0, 0, 250, 54)
  g.fillStyle = tool === 'eraser' ? '#9399a3' : '#f1f2f6'
  g.globalAlpha = $('alpha').value / 100
  g.beginPath()
  const width = clamp(Math.sqrt($('radius').value) * 3, 3, 26)
  g.moveTo(6, 35)
  g.bezierCurveTo(74, 25 - width, 101, 6 - width * 0.25, 159, 24 - width * 0.4)
  g.quadraticCurveTo(195, 34, 242, 17)
  g.bezierCurveTo(190, 40 + width * 0.5, 173, 33 + width * 0.5, 132, 23 + width * 0.7)
  g.quadraticCurveTo(92, 20 + width, 6, 35)
  g.fill()
}
function choose(key) {
  panel('inspector')
  if (tool !== key) selection = -1
  tool = key
  for (const k of [...Object.keys(tools), 'camera']) active(k, k === key)
  const motion = ['move', 'camera'].includes(key)
  $('drawingOptions').hidden = motion || key === 'hand'
  $('motion').hidden = !motion
  $('panOptions').hidden = key !== 'hand'
  $('pointTools').hidden = key !== 'points'
  $('sizeLine').hidden = key === 'fill'
  $('fillLine').hidden = key !== 'fill'
  $('sealLine').hidden = key !== 'fill'
  $('finishTools').hidden = key !== 'points'
  $('penSettings').hidden = !['brush', 'eraser'].includes(key)
  $('colors').hidden = key === 'eraser'
  $('brushName').firstElementChild.innerHTML = icon(key)
  $('brushName').querySelector('span').textContent = tools[key]?.[0] || 'Camera'
  $('sample').hidden = ['dropper', 'fill', 'points'].includes(key)
  viewport.style.cursor = motion
    ? 'move'
    : key === 'hand'
      ? 'grab'
      : key === 'points'
        ? 'default'
        : 'crosshair'
  $('cursor').hidden = true
  updateBrush()
  motionUI()
  if (ready) paintCanvas()
}
function motionUI() {
  const cam = tool === 'camera',
    target = motionTarget(),
    locked = !cam && row().locked
  const pose = gesture?.pose || poseAt(target, frame)
  for (const key of ['x', 'y', 'scale', 'angle', 'bend']) {
    if (document.activeElement !== $(key)) $(key).value = Math.round((pose[key] || 0) * 100) / 100
    $(key).disabled = locked
  }
  const channel = $('channel').value
  const timing = channel ? pose.channels?.[channel] : pose
  $('ease').querySelector('[value=shared]').hidden = !channel
  $('ease').value = timing?.ease ?? 'shared'
  $('ease').disabled = locked
  $('curve').hidden = timing?.ease !== 'curve'
  $('pathMode').hidden = cam || !$('showPath').checked
  $('trailRange').hidden = !$('showPath').checked
  if (!$('curve').hidden && !playing) drawCurve(timing.curve || defaultCurve)
  $('arcField').hidden = (pose.channels?.y ?? pose).ease === 'hold'
  $('motionTitle').textContent = cam ? 'Camera' : 'Transform'
  $('motionHint').textContent = cam
    ? 'Drag the scene to pan. Scale controls zoom. Use Layer FX to vary parallax.'
    : 'Drag to set position. Use Rig to place a pivot. A negative arc lifts the path.'
  const custom = Object.keys(pose.channels ?? {})
  if (custom.length) $('motionHint').textContent += ' Separate timing for ' + custom.join(', ') + '.'
  $('keyName').textContent = target.keys[frame] ? 'Remove key' : 'Add key'
  active('key', !!target.keys[frame])
  disable('key', locked)
}
function pointUI() {
  if (tool !== 'points') return
  finish.refresh()
  const s = selectedStroke()
  $('pointInfo').textContent = s
    ? s.tool + ' · ' + s.points.length + ' points'
    : 'Click a stroke, then drag its points.'
  disable('removeStroke', !s || row().locked)
}
function paintCanvas() {
  const camera = tool === 'camera'
  const edit = gesture?.edit
  paint(ctx, project, frame, {
    index,
    onion: (onion || !!onionPreview) && !playing,
    onionPreview,
    ink: gesture?.ink,
    boundaries: !playing && plane === 'boundary',
    edit,
    pose: camera ? null : gesture?.pose,
    camera: camera ? gesture?.pose : null
  })
  if (!playing && !$('rigPanel').hidden) rigs.draw(ctx, zoom)
  if (!playing && !$('inspector').hidden && (camera || tool === 'move') && $('showPath').checked)
    motionPath(
      ctx,
      project,
      index,
      frame,
      zoom,
      camera,
      $('pathSpace').value === 'screen',
      +$('trailRadius').value
    )
  if (tool === 'points' && !playing)
    strokeOverlay(
      ctx,
      displayMatrix(project, index, frame),
      edit?.strokes[selection] || selectedStroke(),
      zoom
    )
  pointUI()
}
function render() {
  paintCanvas()
  const value = Math.round(opacityAt(row(), frame))
  $('opacity').value = value
  $('opacityOut').textContent = value + '%'
  $('opacityKeys').disabled = row().locked
  $('opacityKeys').textContent = row().opacityKeys?.[frame] ? '◆' : '◇'
  $('opacityKeys').classList.toggle('keyed', !!row().opacityKeys)
  slider($('opacity'))
  $('frame').value = frame
  tracks.playhead(frame)
  sound.playhead(frame)
  motionUI()
  disable(
    'delete',
    tool === 'camera'
      ? !project.camera.keys[frame]
      : row().locked || (!row().cels[frame] && !selectedStroke())
  )
  if (!playing) {
    thumbs()
    if (!$('rigPanel').hidden) rigs.refresh()
  }
}
function thumbs() {
  all('.layer canvas').forEach((c, i) => {
    const cel = drawing(project.layers[i], frame)
    if (c.last === cel) return
    c.last = cel
    const g = c.getContext('2d')
    g.clearRect(0, 0, c.width, c.height)
    if (!cel) return
    g.drawImage(raster(cel, project, project.layers[i]), 0, 0, c.width, c.height)
  })
}
function layerList() {
  $('rows').replaceChildren()
  project.layers.forEach((r, i) => {
    const el = document.createElement('div')
    el.className = 'layer' + (i === index ? ' current' : '') + (r.visible ? '' : ' invisible')
    el.style.setProperty('--tint', r.color)
    el.innerHTML =
      '<canvas width="96" height="' +
      Math.round((96 * project.height) / project.width) +
      '"></canvas><span class="name"></span>'
    const name = document.createElement('span')
    name.textContent = r.name
    el.lastElementChild.append(name)
    const parent = project.layers.find(it => it.id === r.parent)
    if (r.isGroup || r.chain || parent || r.mask || r.blend !== 'source-over') {
      const sub = document.createElement('small')
      sub.textContent = [
        r.isGroup ? 'Group' : r.chain ? 'IK' : '',
        parent ? '↳ ' + parent.name : '',
        r.mask ? 'Masked' : '',
        r.blend !== 'source-over' ? blends[r.blend] : ''
      ]
        .filter(Boolean)
        .join(' · ')
      el.lastElementChild.append(sub)
    }
    el.lastElementChild.title = r.name
    el.onclick = () => select(i)
    el.ondblclick = () => action('rename')
    for (const [prop, label, glyph] of [
      ['visible', r.visible ? 'Hide' : 'Show', r.visible ? 'eye' : 'hidden'],
      ['locked', r.locked ? 'Unlock' : 'Lock', r.locked ? 'lock' : 'unlock']
    ]) {
      const b = document.createElement('button')
      b.innerHTML = icon(glyph, 16)
      b.title = label + ' ' + r.name
      b.setAttribute('aria-label', b.title)
      if (glyph === 'unlock') b.className = 'openLock'
      b.onclick = e => {
        e.stopPropagation()
        commit(editRow(project, i, d => (d[prop] = !d[prop])))
      }
      el.append(b)
    }
    $('rows').append(el)
  })
  $('rows').children[index].scrollIntoView({ block: 'nearest' })
}
function title() {
  $('title').textContent = project.name + (dirty() ? ' *' : '')
  document.title = $('title').textContent + ' — Celwick'
}
function refresh() {
  title()
  $('size').textContent = project.width + ' × ' + project.height
  $('count').textContent = project.layers.length
  $('frame').max = project.length
  $('length').textContent = '/ ' + project.length
  $('fps').textContent = project.fps + ' fps'
  $('opacity').disabled = row().locked
  disable('raise', !index)
  disable('lower', index === project.layers.length - 1)
  disable('trash', project.layers.length === 1 || row().locked)
  disable('undo', !undo.length)
  disable('redo', !redo.length)
  for (const name of ['key', 'blank', 'duplicate']) disable(name, row().locked)
  active('onion', onion)
  active('loop', loop)
  active('guides', guides)
  $('guides').hidden = !guides
  paletteUI()
  effectUI()
  layerList()
  tracks.rebuild(project, index, frame)
  sound.refresh(project, frame)
  render()
}

function point(e) {
  const rect = canvas.getBoundingClientRect()
  return [
    ((e.clientX - rect.left) * project.width) / rect.width,
    ((e.clientY - rect.top) * project.height) / rect.height
  ]
}
function penPoint(e) {
  const xy = transformPoint(inverse(displayMatrix(project, index, frame)), point(e))
  const p = e.pointerType === 'pen' ? pressure(e.pressure, +$('pressure').value) : 1
  return [...xy.map(n => Math.round(n * 10) / 10), Math.round(p * 100) / 100]
}
function cursor(e) {
  const show = tool === 'brush' || tool === 'eraser'
  const el = $('cursor')
  el.hidden = !show
  if (!show) return
  const r = viewport.getBoundingClientRect()
  const [a, b] = displayMatrix(project, index, frame)
  const size = clamp(Number($('radius').value) * zoom * Math.hypot(a, b), 2, 1000) + 'px'
  Object.assign(el.style, {
    left: e.clientX - r.left + 'px',
    top: e.clientY - r.top + 'px',
    width: size,
    height: size
  })
}
function patchStroke(patch) {
  if (!selectedStroke() || !editable(false)) return
  const cel = activeCel(),
    strokes = [...cel.strokes]
  if (patch === null) {
    strokes.splice(selection, 1)
    selection = -1
  } else {
    const next = { ...strokes[selection], ...patch }
    if (!next.swatch) delete next.swatch
    strokes[selection] = next
  }
  change(r => writeCel(r, frame, { ...cel, strokes }))
}
function pickStroke(e) {
  const local = penPoint(e)
  const [a, b] = displayMatrix(project, index, frame)
  const cel = activeCel()
  const candidates = (cel?.strokes || [])
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => (s.plane === 'boundary') === (plane === 'boundary'))
  const hit = hitTest(
    candidates.map(c => c.s),
    local,
    7 / (zoom * Math.hypot(a, b)),
    candidates.findIndex(c => c.i === selection)
  )
  if (hit) hit.stroke = candidates[hit.stroke].i
  selection = hit?.stroke ?? -1
  finish.point(hit?.point)
  if (!hit) {
    paintCanvas()
    return
  }
  const s = selectedStroke()
  swatch = s.swatch
  $('radius').value = s.size
  $('alpha').value = s.opacity
  $('color').value = selectedSwatch()?.color || s.color
  choosePlane(s.plane || 'ink')
  updateBrush()
  viewport.setPointerCapture(e.pointerId)
  gesture = { id: e.pointerId, hit, local }
  paintCanvas()
}
viewport.onpointerleave = () => ($('cursor').hidden = true)
viewport.onpointerdown = e => {
  if (!ready || gesture || e.button > 1) return
  stop()
  document.activeElement.blur()
  e.preventDefault()
  const [x, y] = point(e)
  const pan = e.button === 1 || tool === 'hand'
  if (!pan && e.target !== canvas) return
  if (!pan && tool === 'dropper') {
    const data = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data
    if (!data[3]) return toast('That pixel is transparent.')
    swatch = null
    $('color').value = '#' + [...data.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join('')
    choose('brush')
    return
  }
  if (!pan && tool !== 'camera' && !editable()) return
  if (!pan && plane === 'boundary' && tool === 'fill')
    return toast('Choose Paint before filling. Fence guides are invisible in exports.')
  if (!pan && tool === 'points') return pickStroke(e)
  viewport.setPointerCapture(e.pointerId)
  gesture = { id: e.pointerId, x, y }
  if (pan) Object.assign(gesture, { pan: true, dx, dy, left: e.clientX, top: e.clientY })
  else if (tool === 'move' || tool === 'camera') gesture.start = poseAt(motionTarget(), frame)
  else {
    gesture.ink = {
      tool,
      size: +$('radius').value,
      color: $('color').value,
      opacity: +$('alpha').value,
      points: [penPoint(e)],
      plane
    }
    if (selectedSwatch()) gesture.ink.swatch = swatch
    if (pencilGrain && ['brush', 'line'].includes(tool) && plane !== 'boundary')
      gesture.ink.grain = pencilGrain
    if (tool === 'fill') gesture.ink.tolerance = +$('tolerance').value
    if (tool === 'fill' && +$('gap').value) gesture.ink.gap = +$('gap').value
  }
  paintCanvas()
}
viewport.onpointermove = e => {
  cursor(e)
  if (!gesture || gesture.id !== e.pointerId) return
  if (gesture.pan) {
    dx = gesture.dx + e.clientX - gesture.left
    dy = gesture.dy + e.clientY - gesture.top
    view()
    return
  }
  if (gesture.hit) {
    const [x, y] = penPoint(e),
      [a, b] = gesture.local
    const cel = activeCel(),
      strokes = [...cel.strokes]
    strokes[selection] = moveStroke(selectedStroke(), gesture.hit.point, x - a, y - b)
    gesture.edit = { ...cel, strokes }
  } else if (gesture.start) {
    const [x, y] = point(e)
    const [u, v] = dragDelta(project, index, frame, [x - gesture.x, y - gesture.y], tool === 'camera')
    const s = gesture.start
    gesture.pose = { ...s, x: clamp(s.x + u, -20000, 20000), y: clamp(s.y + v, -20000, 20000) }
    motionUI()
  } else {
    const { points, tool: kind } = gesture.ink
    if (kind === 'fill') return
    if (kind === 'brush' || kind === 'eraser') {
      for (const item of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
        const pt = penPoint(item),
          last = points.at(-1)
        if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) >= 0.55) points.push(pt)
      }
    } else if (kind === 'line' && guides && guideOptions.perspective && guideOptions.snap && !e.shiftKey) {
      const end = alignLine([gesture.x, gesture.y], point(e), project, guideOptions)
      points[1] = [...transformPoint(inverse(displayMatrix(project, index, frame)), end), 1]
    } else points[1] = penPoint(e)
  }
  paintCanvas()
}
viewport.onpointerup = e => {
  if (gesture?.id !== e.pointerId) return
  const { ink, pose, edit } = gesture
  gesture = null
  if (ink) {
    if (ink.tool === 'brush' || ink.tool === 'eraser')
      ink.points = stabilize(ink.points, +$('smooth').value)
    change(r => addStroke(r, frame, ink))
  }
  if (edit) change(r => writeCel(r, frame, edit))
  if (pose) updatePose(pose)
}
viewport.onlostpointercapture = e => {
  if (gesture?.id === e.pointerId) {
    gesture = null
    render()
  }
}
$('opacityKeys').onclick = () => {
  stop()
  if (!row().locked) opacityDialog(row(), frame, project.length, change)
}
$('opacity').oninput = e => {
  slider(e.target)
  $('opacityOut').textContent = e.target.value + '%'
  paint(
    ctx,
    editRow(project, index, r => setOpacity(r, frame, +e.target.value)),
    frame,
    { index, onion }
  )
}
$('opacity').onchange = e => change(r => setOpacity(r, frame, +e.target.value))
$('ease').onchange = e => updateTiming({ ease: e.target.value })
$('channel').onchange = motionUI
$('showPath').onchange = () => {
  motionUI()
  paintCanvas()
}
$('pathSpace').onchange = paintCanvas
$('trailRadius').onchange = paintCanvas
document.querySelector('#timeBar [data-action=onion]').oncontextmenu = e => {
  e.preventDefault()
  action('onionOptions')
}
$('bend').onchange = e => updatePose({ bend: clamp(+e.target.value, -5000, 5000) })
$('frame').onchange = e => {
  stop()
  seek(+e.target.value)
  e.target.blur()
}
for (const id of ['radius', 'alpha', 'tolerance', 'smooth', 'gap']) $(id).oninput = updateBrush
$('color').oninput = () => {
  swatch = null
  updateBrush()
}
for (const id of ['color', 'radius', 'alpha'])
  $(id).onchange = () => {
    if (tool !== 'points' || !selectedStroke()) return
    patchStroke(
      id === 'color'
        ? { color: $('color').value, swatch: null }
        : id === 'radius'
          ? { size: +$('radius').value }
          : { opacity: +$('alpha').value }
    )
  }
$('density').oninput = e => slider(e.target)

let sessionId
function replaceScene(p, i = 0, f = 1, unsaved = false, previousId) {
  sessionId = previousId || uid()
  stop()
  undo.length = redo.length = 0
  clipboard = null
  project = p
  index = i
  frame = f
  tracks.reset()
  selection = -1
  choosePlane('ink')
  swatch = project.palette[0].id
  saved = unsaved ? null : p
  canvas.width = p.width
  canvas.height = p.height
  onion = false
  guides = false
  $('tracks').scrollLeft = 0
  choose('brush')
  fit()
  refresh()
}
async function open(text) {
  const p = parseProject(text)
  await loadImages(p)
  replaceScene(p)
  scheduleDraft()
}
async function save() {
  const p = project
  const text = serialize(p)
  parseProject(text)
  const file = { name: p.name + '.celwick', data: new TextEncoder().encode(text) }
  if (await saveFile(file)) {
    saved = p
    title()
    scheduleDraft()
    toast(window.celwick ? 'Project saved' : 'Project download started')
  }
}
function insert(r, arr = project.layers) {
  if (arr.length >= 48) return toast('This scene already has 48 layers.')
  const layers = [...arr]
  layers.splice(index, 0, r)
  const p = { ...project, layers }
  serialize(p)
  commit(p)
}
async function importLayer(file) {
  const r = layer(file.name.slice(0, 80), project.layers.length)
  const before = project
  r.cels = { [frame]: { ...blank(), ...(await importImage(file, project, oversize)) } }
  if (before !== project) throw Error('The scene changed. Import the image again.')
  await loadImages({ ...project, layers: [...project.layers, r] })
  if (before !== project) throw Error('The scene changed. Import the image again.')
  insert(r)
}
for (const id of ['openFile', 'openImage', 'openAudio', 'openOra']) {
  $(id).onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      if (id === 'openAudio') {
        const before = project
        const target = sound.importTarget()
        const audio = await importWav(file)
        if (before !== project) throw Error('The scene changed. Import the audio again.')
        const prior = project[target]
        if (prior)
          Object.assign(audio, {
            gain: prior.gain ?? 1,
            muted: prior.muted,
            markers: prior.markers,
            offset: prior.offset
          })
        const p = { ...project, [target]: audio }
        serialize(p)
        commit(p)
      } else if (id === 'openOra') {
        const original = project,
          at = index,
          n = frame
        const result = await importOra(file, project, index, frame, dirty())
        if (!result) return
        if (original !== project) throw Error('The shot changed. Import the artwork again.')
        if (result.fresh) {
          replaceScene(result.project, 0, 1, true)
          scheduleDraft()
        } else commit(result.project, at, n)
      } else if (id === 'openImage') await importLayer(file)
      else {
        if (file.size > projectLimit) throw Error('Choose a project up to 32 MiB.')
        await open(await file.text())
      }
    } catch (err) {
      toast(err.message)
    }
  }
}

async function action(key) {
  if (!ready || gesture || document.querySelector('dialog[open]')) return
  if (key === 'play') return play()
  stop()
  if (tools[key] || key === 'camera') return choose(key)
  const layers = [...project.layers]
  try {
    if (
      [
        'demo',
        'new',
        'recovery',
        'open',
        'expression',
        'cable',
        'firefly',
        'doubleStrap',
        'petal',
        'signal',
        'harbor',
        'ravine',
        'sync',
        'window'
      ].includes(key) &&
      dirty() &&
      !(await confirmChange(
        'Save a copy first if you want to keep these edits. Continue without saving?',
        'Continue'
      ))
    )
      return
    switch (key) {
      case 'new': {
        const p = await settings()
        if (p) {
          resetCache()
          replaceScene(p)
          scheduleDraft()
        }
        break
      }
      case 'firefly':
      case 'doubleStrap':
        resetCache()
        if (key === 'firefly') replaceScene(firefly(), 3)
        else replaceScene(doubleStrap(), 5)
        panel('rigPanel')
        paintCanvas()
        scheduleDraft()
        break
      case 'cable':
        resetCache()
        replaceScene(cableDemo(), 4)
        panel('rigPanel')
        paintCanvas()
        scheduleDraft()
        break
      case 'expression':
        resetCache()
        replaceScene(expressionDemo(), 1)
        panel('rigPanel')
        scheduleDraft()
        break
      case 'cards': {
        const { cardStudio } = await import('./card-studio.js')
        cardStudio(project, frame, (p, f) => commit(p, index, f))
        break
      }
      case 'signal':
      case 'harbor': {
        const p = key === 'signal' ? lanternDemo() : harborDemo()
        await loadImages(p)
        replaceScene(p)
        scheduleDraft()
        break
      }
      case 'petal':
        resetCache()
        replaceScene(petalDemo(), 0)
        panel('effects')
        scheduleDraft()
        break
      case 'ravine':
        resetCache()
        replaceScene(ravineDemo(), 1)
        scheduleDraft()
        break
      case 'sync':
        resetCache()
        replaceScene(syncDemo(), 1)
        scheduleDraft()
        break
      case 'window':
        resetCache()
        replaceScene(windowDemo(), 1)
        scheduleDraft()
        break
      case 'demo':
        resetCache()
        replaceScene(demo(), 1)
        scheduleDraft()
        break
      case 'open': {
        if (!window.celwick) {
          $('openFile').click()
          break
        }
        const file = await window.celwick.openProject()
        if (file) await open(file.text)
        break
      }
      case 'save':
        await save()
        break
      case 'export':
        await exportDialog(project, frame)
        break
      case 'groupFx':
        if (editable(false)) effectEditor(project, index, commit)
        break
      case 'light':
        if (editable(false)) editLight(project, index, frame, commit)
        break
      case 'sequence':
        await showBoard(
          project,
          (shot, n) => {
            replaceScene(shot, 0, n, true)
            scheduleDraft()
          },
          dirty()
        )
        break
      case 'image':
      case 'backdrop':
        oversize = key === 'backdrop'
        $('openImage').click()
        break
      case 'ora':
        $('openOra').click()
        break
      case 'audio':
        $('openAudio').click()
        break
      case 'palette':
      case 'newColor':
        await editColor(key === 'newColor')
        break
      case 'retakes':
        retakePanel(state(), tracks.range(), selection, commit, seek, saveFile)
        break
      case 'scans':
        scanPanel(state(), commit)
        break
      case 'inkSetup':
        inkPanel(state(), selection, pencilGrain, (next, grain, nextPlane) => {
          pencilGrain = grain
          if (nextPlane) {
            selection = -1
            choosePlane(nextPlane)
          }
          if (next !== project) commit(next)
          else paintCanvas()
          $('inkSetup').textContent = grain ? 'Ink and color · Textured' : 'Ink and color…'
        })
        break
      case 'removeStroke':
        patchStroke(null)
        break
      case 'customKeys':
        customKeys()
        break
      case 'recovery': {
        const record = await recovery()
        if (record) {
          const p = parseProject(record.text)
          await loadImages(p)
          replaceScene(
            p,
            clamp(record.index, 0, p.layers.length - 1),
            clamp(record.frame, 1, p.length),
            true
          )
          scheduleDraft()
        }
        break
      }
      case 'help':
        await shortcuts()
        break
      case 'settings': {
        const p = await settings(project)
        if (p) commit(p)
        break
      }
      case 'undo':
        history(undo, redo)
        break
      case 'redo':
        history(redo, undo)
        break
      case 'fit':
        fit()
        break
      case 'more':
        magnify(1.2)
        break
      case 'less':
        magnify(1 / 1.2)
        break
      case 'loop':
        loop = !loop
        active('loop', loop)
        break
      case 'onion':
        onion = !onion
        active('onion', onion)
        paintCanvas()
        break
      case 'onionOptions':
        onionPanel(
          row(),
          frame,
          project.length,
          options => {
            onionPreview = options ?? undefined
            paintCanvas()
          },
          options => {
            onionPreview = undefined
            onion = true
            change(r => (r.onion = options))
          }
        )
        break
      case 'guidePrefs':
        guideDialog(guideOptions, canvas, options => {
          guideOptions = options
          guideOverlay($('guides'), options)
          guides = true
          active('guides', true)
          $('guides').hidden = false
        })
        break
      case 'guides':
        guides = !guides
        active('guides', guides)
        $('guides').hidden = !guides
        break
      case 'first':
        seek(1)
        break
      case 'last':
        seek(project.length)
        break
      case 'prev':
        seek(frame - 1)
        break
      case 'next':
        seek(frame + 1)
        break
      case 'addLayer':
        insert(layer('Drawing ' + (layers.length + 1), layers.length))
        break
      case 'copyLayer':
        insert(copyLayer(row()))
        break
      case 'rename': {
        const name = await rename(row().name)
        if (name) change(r => (r.name = name))
        break
      }
      case 'raise':
      case 'lower': {
        const i = index + (key === 'raise' ? -1 : 1)
        if (layers[i]) {
          layers.splice(i, 0, ...layers.splice(index, 1))
          commit({ ...project, layers }, i)
        }
        break
      }
      case 'trash': {
        if (layers.length > 1 && editable(false)) {
          commit(removeLayer(project, index, frame), Math.min(index, layers.length - 2))
          toast('Layer deleted. Undo to restore it.')
        }
        break
      }
      case 'copy':
        clipboard = drawing(row(), frame) || blank()
        toast('Drawing copied')
        break
      case 'paste':
      case 'duplicate':
      case 'blank': {
        if (!editable(false)) break
        if (tracks.advance(key)) break
        if (key === 'paste' && !clipboard) return toast('Copy a drawing first.')
        const cel =
          key === 'blank' ? blank() : key === 'paste' ? clipboard : drawing(row(), frame) || blank()
        if (key === 'duplicate' && row().cels[frame]) {
          if (frame === project.length || row().cels[frame + 1])
            return toast('Choose a held frame to split the drawing.')
          seek(frame + 1)
        }
        selection = -1
        change(r => (r.cels[frame] = copyCel(cel)))
        break
      }
      case 'delete':
        if (tool === 'points' && selectedStroke()) patchStroke(null)
        else if (tool === 'camera') {
          if (project.camera.keys[frame]) toggleKey()
        } else if (row().cels[frame] && editable(false))
          change(r => {
            delete r.cels[frame]
            if (r.marks) {
              r.marks = { ...r.marks }
              delete r.marks[frame]
            }
          })
        break
      case 'key':
        toggleKey()
        break
      case 'resetTool':
        pencilGrain = undefined
        $('inkSetup').textContent = 'Ink and color…'
        if (tool === 'move' || tool === 'camera')
          updatePose({ x: 0, y: 0, angle: 0, scale: 100, ease: 'linear', bend: 0, channels: {} })
        else if (tool === 'hand') fit()
        else {
          swatch = project.palette[0].id
          $('color').value = project.palette[0].color
          $('radius').value = 8
          $('alpha').value = 100
          $('smooth').value = 25
          $('pressure').value = 1
          $('tolerance').value = 12
          $('gap').value = 0
          updateBrush()
        }
        break
    }
  } catch (e) {
    toast(e.message)
  }
}

function menu(b) {
  const m = $('menu')
  const name = b.dataset.menu
  const close = !m.hidden && m.dataset.name === name
  m.hidden = true
  if (close) return
  const rect = b.getBoundingClientRect()
  m.innerHTML = menus[name]
    .map(item =>
      item
        ? '<button data-action="' +
          item[0] +
          '">' +
          item[1] +
          '<kbd>' +
          (keyHint(item[0]) || item[2] || '').replace(
            'Ctrl',
            navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'
          ) +
          '</kbd></button>'
        : '<hr>'
    )
    .join('')
  m.dataset.name = name
  m.hidden = false
  m.style.left = Math.min(rect.left, innerWidth - m.offsetWidth - 8) + 'px'
  m.style.top = Math.min(rect.bottom + 5, innerHeight - m.offsetHeight - 8) + 'px'
}
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('[data-menu],#menu')) $('menu').hidden = true
})
document.addEventListener('click', e => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.menu) {
    stop()
    menu(b)
    if (e.detail === 0 && !$('menu').hidden) $('menu').querySelector('button')?.focus()
    return
  }
  $('menu').hidden = true
  if (b.dataset.action) {
    const key = b.dataset.action
    $('menu').replaceChildren()
    action(key)
  }
})
document.addEventListener('keydown', e => {
  if (!ready || document.querySelector('dialog[open]') || gesture) return
  if (e.key === 'Escape') {
    $('menu').hidden = true
    document.activeElement.blur()
    stop()
    selection = -1
    tracks.clear()
    paintCanvas()
    return
  }
  if (e.target.matches('button') && e.key === 'Enter') return
  if (e.target.closest('#menu') && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault()
    const items = [...all('#menu button')]
    items[(items.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length].focus()
    return
  }
  if (e.target.matches('input[type=range]') && e.key.startsWith('Arrow')) return
  if (e.target.matches('input:not([type=range]),select,textarea')) {
    if (e.key === 'Enter') e.target.blur()
    return
  }
  if (tracks.keydown(e)) return
  if (!e.altKey && !e.ctrlKey && !e.metaKey && !$('rigPanel').hidden && /^[1-9]$/.test(e.key)) {
    if (!e.repeat) $('rigThumbs').children[+e.key - 1]?.click()
    return
  }
  if (e.altKey) return
  const k = e.key.toLowerCase()
  let cmd
  if (e.metaKey || e.ctrlKey)
    cmd = {
      s: 'save',
      n: 'new',
      o: 'open',
      c: 'copy',
      v: 'paste',
      z: e.shiftKey ? 'redo' : 'undo',
      y: 'redo'
    }[k]
  else {
    cmd =
      binding(k) ||
      {
        ' ': 'play',
        '?': 'help',
        home: 'first',
        end: 'last',
        f7: 'blank',
        f6: 'duplicate',
        delete: 'delete',
        backspace: 'delete',
        0: 'fit',
        '+': 'more',
        '=': 'more',
        '-': 'less'
      }[k]
    if (['arrowleft', 'arrowright', ',', '.', '[', ']'].includes(k)) {
      e.preventDefault()
      stop()
      if (k.startsWith('arrow')) seek(frame + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 10 : 1))
      else if (k === ',') seek(frames(row().cels).findLast(n => n < frame) || 1)
      else if (k === '.') seek(frames(row().cels).find(n => n > frame) || project.length)
      else {
        $('radius').value = +$('radius').value + (k === ']' ? 1 : -1)
        updateBrush()
      }
    }
  }
  if (cmd) {
    e.preventDefault()
    $('menu').hidden = true
    if (!e.repeat || cmd === 'undo' || cmd === 'redo') action(cmd)
  }
})
window.onbeforeunload = e => {
  if (dirty()) {
    e.preventDefault()
    e.returnValue = false
    return false
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop()
})
async function init() {
  document.body.inert = true
  replaceScene(demo(), 1)
  try {
    const last = await draft()
    if (last) {
      const p = parseProject(last.text)
      await loadImages(p)
      replaceScene(
        p,
        clamp(last.index, 0, p.layers.length - 1),
        clamp(last.frame, 1, p.length),
        last.dirty,
        last.id
      )
      if (last.dirty) toast('Recovered your last local draft.')
    }
  } catch (err) {
    toast('Unable to restore draft. ' + err.message)
  }
  updateHints()
  ready = true
  document.body.inert = false
  document.body.dataset.ready = 'true'
}
init()
