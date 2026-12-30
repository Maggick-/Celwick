import { drawing, editRow, parseProject, serialize } from './model.js'
import { writeCel } from './rig.js'
import { paint } from './render.js'
import { boundaries, grainTile, override, texturedStroke } from './ink.js'

export function inkPanel({ project: p, index, frame }, selected, grain, apply) {
  const row = p.layers[index],
    cel = drawing(row, frame),
    stroke = cel?.strokes[selected]
  const d = document.createElement('dialog')
  d.id = 'inkPanel'
  d.innerHTML = `<div class="heading"><h2>Ink and color</h2><span></span></div>
 <div class="rtTabs"><button data-tab="boundaries">Paint boundaries</button><button data-tab="pencil">Pencil texture</button><button data-tab="overrides">Local palette</button></div>
 <div class="rtColumns"><section><div class="rtPreview"><canvas></canvas></div>
 <canvas id="inkExample" width="840" height="126"></canvas><p id="inkExplanation"></p></section>
 <section>
 <div data-mode="boundaries">
 <label>Paint fence<select id="inkFence"><option value="keep">Keep current</option><option value="derive">Replace with ink centerlines</option><option value="clear">Clear and follow ink</option></select></label>
 <label class="rtCheck"><input id="inkHide" type="checkbox">Hide ink on this layer</label>
 <label class="rtCheck"><input id="inkShow" checked type="checkbox">Edit boundaries after applying</label>
 <p>Draw boundaries with Brush or Line. Use A to adjust points. A cyan line closes a gap even when the ink is hidden. Choose Paint to fill. Cyan guides stay out of exports.</p>
 </div>
 <div data-mode="pencil">
 <label>Pencil texture<select id="inkGrain"><option value="solid">Solid</option><option value="graphite">Graphite</option><option value="bristle">Bristle</option><option value="file">Local image</option></select></label>
 <input id="inkFile" type="file" accept="image/png,image/jpeg,image/webp" hidden>
 <button id="inkLoad" class="secondary">Choose image…</button>
 <div class="rtPair"><label>Strength %<input id="inkMix" type="number" min="1" max="100"></label><label>Scale %<input id="inkScale" type="number" min="10" max="500"></label></div>
 <label class="rtCheck"><input id="inkApplyStroke" type="checkbox">Apply to selected stroke</label>
 <p>Brush and Line repeat the grain along the stroke. Image samples use dark marks on pale paper. Transparent pixels leave holes.</p>
 </div>
 <div data-mode="overrides">
 <label>Project swatch<select id="inkSwatch"></select></label>
 <label>Override<input type="color" id="inkColor"></label>
 <label class="rtCheck"><input type="checkbox" id="inkReset">Use project color again</label>
 <label class="rtCheck"><input type="checkbox" id="inkBranch">Include child layers</label>
 <p>Only strokes linked to the chosen swatch change. Apply one color at a time. A duplicated layer keeps its own overrides.</p>
 </div></section></div>
 <div class="actions"><span id="inkStatus" role="status"></span><button id="inkCancel">Cancel</button><button class="primary" id="inkApply">Apply</button></div>`
  const $ = id => d.querySelector('#ink' + id)
  d.querySelector('.heading span').textContent = row.name + ' · ' + frame
  const c = d.querySelector('canvas')
  c.width = p.width
  c.height = p.height
  const ctx = c.getContext('2d')
  let mode, next, texture, custom
  const canApply = stroke && ['brush', 'line'].includes(stroke.tool)
  const current = canApply ? stroke.grain : grain
  $('ApplyStroke').disabled = !canApply
  $('ApplyStroke').checked = !!canApply
  $('Grain').value = current?.tile?.length === 512 ? 'file' : current?.tile || 'solid'
  if (current?.tile?.length === 512) custom = current.tile
  $('Mix').value = current?.mix ?? 90
  $('Scale').value = current?.scale ?? 100
  $('Hide').checked = !!row.hideInk
  const used = new Set(cel?.strokes.map(s => s.swatch))
  for (const s of p.palette) $('Swatch').add(new Option((used.has(s.id) ? '• ' : '') + s.name, s.id))
  const first = p.palette.find(s => used.has(s.id))
  if (first) $('Swatch').value = first.id
  function choose() {
    const id = $('Swatch').value
    $('Color').value =
      row.overrides?.find(c => c.id === id)?.color || p.palette.find(c => c.id === id).color
  }
  choose()
  function preview() {
    $('Apply').disabled = true
    next = p
    texture = grain
    $('Status').textContent = ''
    try {
      if (mode === 'boundaries') {
        if (row.locked) throw Error('Unlock this layer first.')
        if ($('Fence').value !== 'keep') next = boundaries(p, index, frame, $('Fence').value)
        if ($('Hide').checked !== !!row.hideInk)
          next = editRow(next, index, r => (r.hideInk = $('Hide').checked))
        const count =
          drawing(next.layers[index], frame)?.strokes.filter(s => s.plane === 'boundary').length || 0
        $('Explanation').textContent = count
          ? count + ' independent boundaries. These replace the normal ink fence for this drawing.'
          : 'Paint currently uses the ink plane. Derive centerlines before adding gap closures.'
      } else if (mode === 'overrides') {
        next = override(
          p,
          index,
          $('Swatch').value,
          $('Reset').checked ? null : $('Color').value,
          $('Branch').checked
        )
        $('Explanation').textContent =
          '• Marks a swatch used on the current drawing. The shared palette stays unchanged.'
      } else {
        const kind = $('Grain').value,
          tile = kind === 'file' ? custom : kind
        if (!tile) throw Error('Choose a local texture image.')
        const mix = +$('Mix').value,
          scale = +$('Scale').value
        if (!$('Mix').checkValidity() || !$('Scale').checkValidity() || !scale || !mix)
          throw Error('Use 1–100% strength and 10–500% scale.')
        texture = kind === 'solid' ? undefined : { tile, mix, scale }
        if ($('ApplyStroke').checked) {
          if (row.locked) throw Error('Unlock the drawing first.')
          next = editRow(p, index, r => {
            const strokes = cel.strokes.slice()
            strokes[selected] = { ...stroke, grain: texture }
            writeCel(r, frame, { ...cel, strokes })
          })
        }
        const g = $('Example').getContext('2d')
        g.fillStyle = '#e9e4d5'
        g.fillRect(0, 0, 840, 126)
        if (texture) {
          const points = Array.from({ length: 48 }, (_, j) => [
            34 + 16 * j,
            64 - 23 * Math.sin(j / 7),
            0.2 + 0.8 * Math.sin((j * Math.PI) / 47)
          ])
          texturedStroke(g, { points, size: 65, grain: texture }, '#151e30')
        } else {
          g.fillStyle = '#151e30'
          g.fillRect(36, 46, 768, 34)
        }
        $('Explanation').textContent =
          'The next brush and straight lines will use these settings. The tile is stored inside each textured stroke.'
      }
      paint(ctx, next, frame, { index, boundaries: mode === 'boundaries' && $('Show').checked })
      $('Apply').disabled = false
    } catch (e) {
      $('Status').textContent = e.message
    }
  }
  function show(tab) {
    mode = tab
    for (const el of d.querySelectorAll('[data-mode]')) el.hidden = el.dataset.mode !== mode
    for (const el of d.querySelectorAll('[data-tab]'))
      el.classList.toggle('active', el.dataset.tab === mode)
    $('Example').hidden = tab !== 'pencil'
    preview()
  }
  d.oninput = e => {
    if (e.target === $('Swatch')) choose()
    preview()
  }
  $('Load').onclick = () => $('File').click()
  $('File').onchange = async e => {
    const file = e.target.files[0]
    if (!file) return
    try {
      if (file.size > 8 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
        throw Error('Use a PNG, JPEG or WebP under 8 MiB.')
      const bmp = await createImageBitmap(file, { resizeWidth: 32, resizeHeight: 16 })
      const image = Object.assign(document.createElement('canvas'), { width: 32, height: 16 }).getContext(
        '2d'
      )
      image.drawImage(bmp, 0, 0, 32, 16)
      bmp.close()
      custom = grainTile(image.getImageData(0, 0, 32, 16).data)
      $('Grain').value = 'file'
      preview()
    } catch (e) {
      $('Status').textContent = e.message
    }
  }
  $('Cancel').onclick = () => d.close()
  $('Apply').onclick = () => {
    try {
      parseProject(serialize(next))
      apply(next, texture, mode === 'boundaries' ? ($('Show').checked ? 'boundary' : 'paint') : null)
      d.close()
    } catch (e) {
      $('Status').textContent = e.message
    }
  }
  for (const b of d.querySelectorAll('[data-tab]')) b.onclick = () => show(b.dataset.tab)
  d.onclose = () => {
    c.width = 0
    d.remove()
  }
  document.body.append(d)
  show(canApply ? 'pencil' : 'boundaries')
  d.showModal()
}
