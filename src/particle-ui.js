import { clamp, layer } from './model.js'
import { limits, particlePreset, particleSource, particleDrawing, bakeParticles } from './particles.js'
import { paint } from './render.js'
import { cameraMatrix } from './drawing.js'
import { branchProject, copyPlane } from './space19.js'
import { inverse, transformPoint } from './rig.js'
const $ = id => document.getElementById(id)

export function particleDialog(
  { project: p, index, frame },
  commit,
  { modal, num, secondary, requiredNumber, attempt }
) {
  const origin = p.layers[index],
    source = particleSource(p, index, frame)
  const initial = { ...particlePreset(p, frame), ...origin.particles }
  initial.start = Math.min(p.length, initial.start)
  initial.duration = Math.min(initial.duration, p.length - initial.start + 1)
  const field = (key, name) => num('emit' + key, name, initial[key], ...limits[key])
  const hasRecipe = !!origin.particles
  const close = modal(
    'Particle drawings',
    `
  <label class="field">Stamp<select id="emitKind"><option value="dust">Dust burst</option><option value="petal">Falling petals</option><option value="snow">Snow</option><option value="art">${initial.kind === 'art' ? 'Saved drawing' : 'This drawing'} · ${source.length} strokes</option></select></label>
  <div class="pair">${field('seed', 'Seed')}<label class="field">Color<input type="color" id="emitColor" value="${initial.color}"></label></div>
  <div class="pair">${field('start', 'Start frame')}${field('duration', 'Length (frames)')}</div>
  <div class="pair">${field('count', 'Particles')}<label class="field">Frame step<select id="emitStep"><option>1</option><option>2</option><option>4</option></select></label></div>
  <div class="pair">${field('x', 'Origin X')}${field('y', 'Origin Y')}</div>
  <div class="pair">${field('size', 'Size (px)')}${field('spread', 'Spread (px)')}</div>
  <details id="emitPhysics"><summary>Motion</summary>
    <div class="pair">${field('wind', 'Drift X (px)')}${field('lift', 'Lift (px)')}</div>
    <div class="pair">${field('gravity', 'Gravity (px)')}${field('spin', 'Spin (°)')}</div>
  </details>
  <label class="inline"><input type="checkbox" id="emitHide" ${origin.locked ? 'disabled' : hasRecipe ? 'checked' : ''}>Hide source layer</label>
  <p>Click the picture to place the emitter. Baking adds editable drawings on a new layer.</p>`,
    secondary('emitReset', 'Reset') + '<button class="primary" id="emitApply">Bake pass</button>'
  )
  const canvas = $('finishPreview')
  canvas.insertAdjacentHTML('beforebegin', '<div id="emitScreen"></div>')
  const viewer = $('emitScreen')
  viewer.append(canvas)
  viewer.insertAdjacentHTML(
    'beforeend',
    '<div class="finishTools"><button id="emitPlay" class="secondary">Play</button><input id="emitClock" type="range" min="0" aria-label="Preview time"><span id="emitCounter"></span></div><p id="emitNote"></p>'
  )
  const aspect = p.width / p.height
  canvas.width = Math.max(1, Math.round(Math.min(1280, aspect * 960)))
  canvas.height = Math.max(1, Math.round(canvas.width / aspect))
  canvas.style.aspectRatio = String(aspect)
  const final = document.createElement('canvas')
  final.width = p.width
  final.height = p.height
  const g = canvas.getContext('2d'),
    target = final.getContext('2d')
  const layerDraft = layer('Preview'),
    clock = $('emitClock'),
    kind = $('emitKind')
  layerDraft.depth = origin.depth
  kind.value = initial.kind
  $('emitStep').value = initial.step
  $('emitstart').max = p.length
  let playback = null,
    recipe,
    time
  function pause() {
    if (playback !== null) cancelAnimationFrame(playback)
    playback = null
    if ($('emitPlay')) $('emitPlay').textContent = 'Play'
  }
  $('dialog').addEventListener(
    'close',
    () => {
      pause()
      final.width = 0
    },
    { once: true }
  )
  function options() {
    const value = Object.fromEntries(Object.keys(limits).map(key => [key, requiredNumber('emit' + key)]))
    value.kind = kind.value
    value.step = +$('emitStep').value
    value.color = $('emitColor').value
    if (value.start + value.duration > p.length + 1)
      throw Error('The pass ends after this shot. Shorten the duration.')
    return value
  }
  function draw() {
    const offset = +clock.value
    const frameNumber = recipe.start + offset
    $('emitCounter').textContent = 'Frame ' + frameNumber
    clock.style.setProperty('--pos', (100 * offset) / Math.max(1, +clock.max) + '%')
    layerDraft.cels = { [frameNumber]: particleDrawing(recipe, source, offset) }
    const layers = [...p.layers]
    if ($('emitHide').checked) layers[index] = { ...origin, visible: false }
    layers.splice(index, 0, layerDraft)
    paint(target, { ...copyPlane(p, index, layerDraft.id), layers }, frameNumber)
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.drawImage(final, 0, 0, canvas.width, canvas.height)
    if (playback === null) {
      const [x, y] = transformPoint(
        cameraMatrix(branchProject(p, index, frameNumber), frameNumber, origin.depth),
        [recipe.x, recipe.y]
      )
      g.save()
      g.translate((x * canvas.width) / p.width, (y * canvas.height) / p.height)
      g.beginPath()
      g.arc(0, 0, 18, 0, 2 * Math.PI)
      g.moveTo(0, -28)
      g.lineTo(0, 28)
      g.moveTo(-28, 0)
      g.lineTo(28, 0)
      g.lineWidth = 7
      g.strokeStyle = '#17273e'
      g.stroke()
      g.lineWidth = 3
      g.strokeStyle = '#ffcd65'
      g.stroke()
      g.restore()
    }
  }
  function refresh(reset = false) {
    pause()
    $('emitApply').disabled = $('emitPlay').disabled = clock.disabled = true
    $('emitColor').disabled = kind.value === 'art'
    $('emitNote').textContent =
      kind.value === 'art'
        ? 'Brush, line and polygon stamps keep their original color.'
        : 'The seed keeps every particle repeatable. Motion values describe travel over the whole pass.'
    recipe = undefined
    attempt(() => {
      recipe = options()
      clock.max = recipe.duration - 1
      if (reset)
        clock.value =
          frame >= recipe.start && frame < recipe.start + recipe.duration && hasRecipe
            ? frame - recipe.start
            : Math.round(+clock.max * 0.52)
      draw()
      $('emitApply').disabled = false
      $('emitPlay').disabled = clock.disabled = recipe.duration === 1
    })
  }
  function load(value) {
    for (const key of Object.keys(limits)) $('emit' + key).value = value[key]
    $('emitColor').value = value.color
    $('emitStep').value = value.step
    kind.value = value.kind
    refresh(true)
  }
  for (const key of Object.keys(limits)) $('emit' + key).onchange = () => refresh()
  for (const id of ['emitStep', 'emitColor', 'emitHide']) $(id).onchange = () => refresh()
  kind.onchange = () => load({ ...particlePreset(p, frame, kind.value), seed: +$('emitseed').value || 0 })
  clock.oninput = () => {
    pause()
    if (recipe) draw()
  }
  $('emitPlay').onclick = () => {
    if (!recipe) return
    if (playback !== null) {
      pause()
      draw()
      return
    }
    const first = +clock.value
    time = performance.now()
    $('emitPlay').textContent = 'Pause'
    function tick(now) {
      const t = (first + Math.floor(((now - time) * p.fps) / 1000)) % recipe.duration
      if (t !== +clock.value) {
        clock.value = t
        draw()
      }
      playback = requestAnimationFrame(tick)
    }
    playback = requestAnimationFrame(tick)
  }
  canvas.onpointerdown = e => {
    const r = canvas.getBoundingClientRect()
    const n = recipe ? recipe.start + +clock.value : frame
    const [x, y] = transformPoint(inverse(cameraMatrix(branchProject(p, index, n), n, origin.depth)), [
      ((e.clientX - r.x) * p.width) / r.width,
      ((e.clientY - r.y) * p.height) / r.height
    ])
    $('emitx').value = clamp(Math.round(x), ...limits.x)
    $('emity').value = clamp(Math.round(y), ...limits.y)
    refresh()
  }
  $('emitReset').onclick = () => {
    $('emitHide').checked = !origin.locked && hasRecipe
    load(initial)
  }
  $('emitApply').onclick = () => {
    pause()
    attempt(() => {
      const recipe = options()
      const next = bakeParticles(p, index, recipe, source, $('emitHide').checked)
      commit(next, index, recipe.start + +clock.value)
      close()
    })
  }
  refresh(true)
}
