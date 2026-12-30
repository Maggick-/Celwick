import { frames, heldAt } from './model.js'
import { roles } from './retakes.js'

export const defaultOnion = {
  mode: 'drawing',
  before: 1,
  after: 1,
  opacity: 30,
  tags: [],
  shift: [0, 0, 0, 0]
}

export function onionSamples(row, frame, length, settings = row.onion ?? defaultOnion) {
  const { before, after, mode, opacity, tags, shift = [0, 0, 0, 0] } = settings
  // A drawing hold has one exposure start. Skip that start when searching
  // backwards in drawing mode, but sample exact time in frame and tag modes.
  const marked = Object.hasOwn(roles, mode)
  const track = marked
    ? frames(row.marks || {}).filter(n => row.marks[n].role === mode)
    : mode === 'drawing'
      ? frames(row.cels)
      : mode === 'tag'
        ? tags
        : null
  const current = mode === 'drawing' || marked ? (heldAt(row.cels, frame) ?? frame) : frame
  const samples = []
  for (const side of [-1, 1]) {
    const limit = side < 0 ? before : after
    const candidates = track
      ? side < 0
        ? track.filter(n => n < current).reverse()
        : track.filter(n => n > frame)
      : Array.from({ length: limit }, (_, i) => frame + side * (i + 1)).filter(n => n >= 1 && n <= length)
    candidates.slice(0, limit).forEach((f, i) => {
      samples.push({
        frame: f,
        tint: side < 0 ? '#ff4956' : '#27daff',
        opacity: opacity / (100 * (i + 1)),
        x: shift[side < 0 ? 0 : 2],
        y: shift[side < 0 ? 1 : 3]
      })
    })
  }
  return samples.reverse()
}

export function tagList(value, length) {
  const tags = value.trim()
    ? value
        .trim()
        .split(/[\s,]+/)
        .map(Number)
    : []
  if (tags.some(n => !Number.isInteger(n) || n < 1 || n > length))
    throw Error('Use frame numbers from 1 through ' + length + '.')
  return [...new Set(tags)].sort((a, b) => a - b)
}

export function onionPanel(row, frame, length, preview, save) {
  const start = row.onion ?? defaultOnion
  const d = document.createElement('dialog')
  d.id = 'onionEditor'
  d.setAttribute('aria-label', 'Onion skin settings')
  d.innerHTML = `<form><div class="heading"><h2>Onion skins</h2><button type="button" id="oCancel">Cancel</button></div>
    <p id="oLayer"></p>
    <label class="field">Compare by<select name="mode"><option value="drawing">Drawing starts</option><option value="frame">Every frame</option><option value="tag">Tagged frames</option></select></label>
    <div class="pair"><label class="field">Earlier<input type="number" required name="before" min="0" max="6"></label><label class="field">Later<input type="number" required name="after" min="0" max="6"></label></div>
    <label class="field">Opacity (%)<input type="number" name="opacity" min="1" max="100" required></label>
    <label class="field">Tags · frame numbers<input name="tags" type="text" maxlength="2300" placeholder="11, 23, 35"></label>
    <button class="secondary" type="button" id="oTag"></button>
    <details><summary>Shift and trace</summary>
    <p>Offset only the reference images. Enter pixel distances in the camera view.</p>
    <div class="pair"><label class="field">Earlier X<input type="number" name="x1" min="-5000" max="5000" required></label><label class="field">Earlier Y<input type="number" name="y1" min="-5000" max="5000" required></label><label class="field">Later X<input type="number" name="x2" min="-5000" max="5000" required></label><label class="field">Later Y<input type="number" name="y2" min="-5000" max="5000" required></label></div>
    <button id="oAlign" type="button">Reset offsets</button></details>
    <p id="oSummary" role="status"></p>
    <div class="actions"><button class="primary">Apply and show</button></div>
    </form>`
  document.body.append(d)
  const get = id => d.querySelector('#' + id)
  const form = d.querySelector('form')
  const fields = form.elements
  for (const [role, label] of Object.entries(roles)) fields.mode.add(new Option(label + ' poses', role))
  get('oLayer').textContent = row.name + ' · Frame ' + frame
  const axes = ['x1', 'y1', 'x2', 'y2']
  for (const key of ['mode', 'before', 'after', 'opacity']) fields[key].value = start[key]
  axes.forEach((name, i) => (fields[name].value = start.shift?.[i] ?? 0))
  fields.tags.value = start.tags.join(', ')
  let result
  function update() {
    try {
      result = null
      const tags = tagList(fields.tags.value, length)
      get('oTag').textContent = (tags.includes(frame) ? 'Untag' : 'Tag') + ' frame ' + frame
      if (!form.checkValidity())
        throw Error('Choose 0–6 neighbors on each side, 1–100% opacity, and offsets within ±5000 px.')
      result = {
        tags,
        mode: fields.mode.value,
        before: +fields.before.value,
        after: +fields.after.value,
        opacity: +fields.opacity.value,
        shift: axes.map(name => +fields[name].value)
      }
      const samples = onionSamples(row, frame, length, result)
        .map(s => s.frame)
        .sort((a, b) => a - b)
      get('oSummary').textContent = samples.length
        ? 'References · ' + samples.join(', ')
        : 'No matching frames. Tag another pose or change the comparison.'
      preview(result)
    } catch (err) {
      get('oSummary').textContent = err.message
    }
  }
  get('oTag').onclick = () => {
    if (!result) return
    const tags = result.tags
    fields.tags.value = (
      tags.includes(frame) ? tags.filter(n => n !== frame) : [...tags, frame].sort((a, b) => a - b)
    ).join(', ')
    fields.mode.value = 'tag'
    update()
  }
  get('oAlign').onclick = () => {
    for (const name of axes) fields[name].value = 0
    update()
  }
  get('oCancel').onclick = () => d.close()
  form.oninput = update
  form.onsubmit = e => {
    e.preventDefault()
    update()
    if (result) {
      d.onclose = () => d.remove()
      d.close()
      save(result)
    }
  }
  d.onclose = () => {
    d.remove()
    preview(null)
  }
  d.showModal()
  update()
}
