import { drawing, editRow, projectLimit } from './model.js'
import { raster } from './render.js'
import { characterPanel } from './character-ui.js'
import {
  canParent,
  pivotOf,
  movePivot,
  reparent,
  nameDrawing,
  expose,
  detach,
  forget,
  linkCount,
  exportRig,
  importRig
} from './rig.js'

// A rig lives on ordinary layers. This panel shares the editor's selection,
// undo stack, file transport and image cache.
export function rigPanel({
  state,
  commit,
  stop,
  toast,
  saveFile,
  loadImages,
  localPoint,
  scenePoint,
  redraw
}) {
  const get = id => document.getElementById(id)
  const panel = get('rigPanel'),
    input = get('openRig'),
    canvas = get('canvas')
  panel.innerHTML = `
    <section>
      <div class="rigTitle"><strong id="rigName"></strong><small id="rigStatus"></small></div>
      <label>Parent layer<select id="rigParent"></select></label>
      <div class="rigPair">
        <label>Pivot X (px)<input id="rigX" type="number" min="-20000" max="20000" step="any"></label>
        <label>Pivot Y (px)<input id="rigY" type="number" min="-20000" max="20000" step="any"></label>
      </div>
      <div class="rigPair">
        <button class="secondary" id="rigPick" title="Pick a pivot point on the canvas">Pick pivot</button>
        <button id="rigCenter" title="Use the center of the scene">Center</button>
      </div>
    </section>
    <section>
      <div class="rigTitle"><strong>Drawing library</strong><small id="rigCount"></small></div>
      <div id="rigThumbs" hidden></div>
      <div class="rigPair rigWide">
        <input aria-label="Drawing name" id="rigLabel" type="text" placeholder="Name this drawing" maxlength="80">
        <button class="secondary" id="rigStore">Save</button>
      </div>
      <label>Swap at frame <span id="rigFrame"></span><select id="rigList"></select></label>
      <div class="rigPair">
        <button class="primary" id="rigLink" title="Insert the selected drawing. Edits apply to every linked use.">Link</button>
        <button class="secondary" id="rigCopy" title="Insert a separate copy at this frame">Copy</button>
      </div>
      <div class="rigPair">
        <button id="rigDetach" title="Split off an independent copy of the current drawing">Detach</button>
        <button id="rigForget" title="Remove the saved drawing from the library and keep existing exposures">Remove</button>
      </div>
      <p id="rigHint"></p>
    </section>
    <section>
      <div class="rigTitle"><strong>Rig templates</strong></div>
      <div class="rigPair">
        <button id="rigExport" class="secondary" title="Save this layer and all its descendants as JSON">Save rig…</button>
        <button id="rigImport" class="secondary" title="Add layers from a Celwick rig template">Add rig…</button>
      </div>
        <label class="check"><input type="checkbox" id="rigKeepPalette">Keep swatch links</label>
        <p>Includes this layer and its children. Variants and local overrides always keep their swatches.</p>
    </section>`
  const character = characterPanel({ state, commit, stop, toast, scenePoint, redraw })
  const parent = get('rigParent'),
    label = get('rigLabel'),
    list = get('rigList'),
    pick = get('rigPick')
  const x = get('rigX'),
    y = get('rigY')
  let picking = false,
    previousLayer,
    previousLayers,
    previousCel
  function mode(on) {
    picking = on
    pick.classList.toggle('active', on)
    pick.textContent = on ? 'Cancel' : 'Pick pivot'
    pick.setAttribute('aria-pressed', String(on))
    canvas.classList.toggle('pickPivot', on)
  }
  let thumbnailSet, thumbnailPalette, thumbnailOverrides, thumbnailHidden
  function thumbnailStrip(row, p, cel) {
    const strip = get('rigThumbs')
    strip.hidden = !row.library.length
    const items = row.library.slice(0, 9)
    const rebuild =
      thumbnailPalette !== p.palette ||
      thumbnailOverrides !== row.overrides ||
      thumbnailHidden !== row.hideInk ||
      items.length !== thumbnailSet?.length ||
      items.some((item, i) => thumbnailSet[i] !== item)
    if (rebuild) {
      thumbnailPalette = p.palette
      thumbnailOverrides = row.overrides
      thumbnailHidden = row.hideInk
      thumbnailSet = items
      strip.replaceChildren()
      items.forEach((item, i) => {
        const b = document.createElement('button')
        b.title = 'Link ' + item.name + ' (' + (i + 1) + ')'
        b.setAttribute('aria-label', b.title)
        const preview = document.createElement('canvas')
        preview.width = 160
        preview.height = 80
        const g = preview.getContext('2d')
        const source = raster(item, p, row)
        // Find occupied pixels in a small proxy to make a mouth or hand legible.
        g.drawImage(source, 0, 0, 160, 80)
        const alpha = g.getImageData(0, 0, 160, 80).data
        let left = 160,
          right = 0,
          top = 80,
          bottom = 0
        for (let j = 3; j < alpha.length; j += 4) {
          if (!alpha[j]) continue
          const col = (j >> 2) % 160,
            r = Math.floor(j / 640)
          left = Math.min(left, col)
          right = Math.max(right, col + 1)
          top = Math.min(top, r)
          bottom = Math.max(bottom, r + 1)
        }
        if (left < right) {
          const w = ((right - left + 2) * source.width) / 160,
            h = ((bottom - top + 2) * source.height) / 80
          const k = Math.min(150 / w, 72 / h)
          g.clearRect(0, 0, 160, 80)
          g.drawImage(
            source,
            ((left - 1) * source.width) / 160,
            ((top - 1) * source.height) / 80,
            w,
            h,
            (160 - w * k) / 2,
            (80 - h * k) / 2,
            w * k,
            h * k
          )
        }
        const caption = document.createElement('span')
        caption.textContent = i + 1 + ' · ' + item.name
        b.append(preview, caption)
        b.onclick = () => change((r, f) => expose(r, f, item.id))
        strip.append(b)
      })
    }
    Array.from(strip.children).forEach((b, i) => {
      b.disabled = row.locked
      b.classList.toggle('current', items[i].id === cel?.id)
    })
  }
  function refresh() {
    const { project: p, index, frame } = state(),
      row = p.layers[index]
    if (!row) {
      mode(false)
      return
    }
    character.refresh(p, index, frame)
    const cel = drawing(row, frame)
    if (!panel.hidden) thumbnailStrip(row, p, cel)
    if (row !== previousLayer || panel.hidden) mode(false)
    const n = cel ? linkCount(row, cel) : 0
    const shared = n > 1 || !!cel?.name
    get('rigName').textContent = row.name
    const children = p.layers.filter(r => r.parent === row.id).length
    get('rigStatus').textContent = row.locked
      ? 'Locked'
      : children + (children === 1 ? ' child' : ' children')
    if (previousLayer !== row || previousCel !== cel || previousLayers !== p.layers) {
      parent.replaceChildren(new Option('None', ''))
      p.layers.forEach((layer, i) => {
        if (canParent(p, index, i)) parent.add(new Option(i + 1 + ' · ' + layer.name, layer.id))
      })
      parent.value = row.parent || ''
      const pivot = pivotOf(p, row)
      x.value = Math.round(pivot.x * 100) / 100
      y.value = Math.round(pivot.y * 100) / 100
      label.value = cel?.name || ''
      const last = list.value
      list.replaceChildren()
      for (const item of row.library) {
        const count = linkCount(row, item)
        list.add(new Option(item.name + ' · ' + count + (count === 1 ? ' use' : ' uses'), item.id))
      }
      if (!list.length) list.add(new Option('No saved drawings', ''))
      if (cel?.name) list.value = cel.id
      else if (row.library.some(c => c.id === last)) list.value = last
      previousLayer = row
      previousLayers = p.layers
      previousCel = cel
    }
    get('rigStore').textContent = cel?.name ? 'Rename' : 'Save'
    get('rigCount').textContent = row.library.length + ' saved'
    get('rigFrame').textContent = frame
    get('rigHint').textContent = shared
      ? 'Edits affect ' + n + ' linked exposure' + (n === 1 ? '' : 's') + '. Detach to vary this pose.'
      : cel
        ? 'Save a drawing to reuse it on this layer.'
        : 'Select a drawing or create a cel.'
    for (const el of [x, y, parent, pick]) el.disabled = row.locked
    get('rigCenter').disabled = row.locked || !row.pivot
    label.disabled = get('rigStore').disabled = row.locked || !cel
    list.disabled = !row.library.length
    for (const id of ['rigLink', 'rigCopy', 'rigForget'])
      get(id).disabled = row.locked || !row.library.length
    get('rigDetach').disabled = row.locked || !shared
  }
  function edit(apply) {
    stop()
    const { project: p, index, frame } = state()
    try {
      const next = apply(p, index, frame)
      if (next !== p) commit(next)
    } catch (error) {
      previousLayer = null
      refresh()
      toast(error.message)
    }
  }
  const change = fn => edit((p, i, f) => editRow(p, i, row => fn(row, f)))
  parent.onchange = () => edit((p, i, f) => reparent(p, i, parent.value || null, f))
  for (const [input, key] of [
    [x, 'x'],
    [y, 'y']
  ]) {
    input.onchange = () =>
      edit((p, i, f) => {
        if (!input.value) throw Error('Enter a pivot coordinate.')
        return movePivot(p, i, { ...pivotOf(p, p.layers[i]), [key]: +input.value }, f)
      })
  }
  get('rigCenter').onclick = () => edit((p, i, f) => movePivot(p, i, null, f))
  pick.onclick = () => {
    stop()
    mode(!picking)
    if (picking) toast('Click a pivot on the canvas. Escape cancels.')
  }
  document.addEventListener('keydown', e => {
    if (picking && e.key === 'Escape') mode(false)
  })
  document.addEventListener(
    'pointerdown',
    e => {
      if (!picking || pick.contains(e.target)) return
      mode(false)
      if (e.target !== canvas || e.button !== 0 || !panel.getClientRects().length) return
      e.preventDefault()
      e.stopPropagation()
      edit((p, i, f) => {
        const [x, y] = localPoint(e)
        return movePivot(p, i, { x, y }, f)
      })
    },
    true
  )
  get('rigStore').onclick = () => change((row, f) => nameDrawing(row, f, label.value))
  label.onkeydown = e => {
    if (e.key === 'Enter') {
      e.stopPropagation()
      get('rigStore').click()
      label.blur()
    }
  }
  get('rigLink').onclick = () => change((row, f) => expose(row, f, list.value))
  get('rigCopy').onclick = () => change((row, f) => expose(row, f, list.value, false))
  get('rigDetach').onclick = () => change(detach)
  get('rigForget').onclick = () => change(row => forget(row, list.value))
  get('rigExport').onclick = async () => {
    stop()
    const { project: p, index, frame } = state()
    try {
      const data = new TextEncoder().encode(exportRig(p, index, frame, get('rigKeepPalette').checked))
      const name = (p.layers[index].name.replace(/[^a-z0-9 _-]/gi, '_').trim() || 'Layer') + '.rig.json'
      if (await saveFile({ name, data })) toast('Rig template saved.')
    } catch (error) {
      toast(error.message)
    }
  }
  get('rigImport').onclick = () => {
    stop()
    input.click()
  }
  input.onchange = async () => {
    const file = input.files[0]
    input.value = ''
    if (!file) return
    const { project: p, index } = state()
    try {
      if (file.size > projectLimit) throw Error('Choose a rig up to 32 MiB.')
      const result = importRig(p, await file.text(), index)
      await loadImages(result.project)
      if (state().project !== p) throw Error('The scene changed. Add the template again.')
      commit(result.project, result.index)
      toast(
        result.project.length > p.length
          ? 'Rig added. Scene extended to ' + result.project.length + ' frames.'
          : 'Rig added.'
      )
    } catch (error) {
      toast(error.message)
    }
  }
  return { refresh, draw: character.draw }
}
