// Editor-only guides in camera space. No guide is drawn to the project canvas.
export const defaults = {
  thirds: true,
  safe: true,
  action: 5,
  title: 10,
  perspective: false,
  left: 10,
  right: 90,
  horizon: 45,
  snap: true,
  opacity: 70
}
const limits = {
  left: [-200, 49],
  right: [51, 300],
  horizon: [0, 100],
  action: [0, 24],
  title: [0, 30],
  opacity: [10, 100]
}
const key = 'celwick.guides'
function normalize(data) {
  const out = { ...defaults }
  for (const k of Object.keys(defaults)) {
    if (limits[k]) {
      const [min, max] = limits[k]
      if (Number.isFinite(data?.[k])) out[k] = Math.max(min, Math.min(max, data[k]))
    } else if (typeof data?.[k] === 'boolean') out[k] = data[k]
  }
  out.title = Math.max(out.title, out.action)
  return out
}
export function getGuides() {
  try {
    return normalize(JSON.parse(localStorage.getItem(key)))
  } catch {
    return { ...defaults }
  }
}
// Project the cursor onto the nearer line through the starting point and
// one of the two vanishing points, or the vertical through the starting point.
export function alignLine(from, to, { width: w, height: h }, options) {
  const [x, y] = from,
    dx = to[0] - x,
    dy = to[1] - y
  let best = [x, to[1]],
    error = dx * dx
  for (const v of [options.left, options.right]) {
    const a = (v * w) / 100 - x,
      b = (options.horizon * h) / 100 - y
    const norm = a * a + b * b
    if (norm < 1e-8) continue
    const t = (a * dx + b * dy) / norm
    const residual = (dx - t * a) ** 2 + (dy - t * b) ** 2
    if (residual < error) {
      error = residual
      best = [x + t * a, y + t * b]
    }
  }
  return best
}
export function guideOverlay(el, options) {
  const opt = normalize(options)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 100 100')
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.style.cssText = 'width:100%;height:100%;display:block;overflow:hidden;opacity:' + opt.opacity / 100
  function path(d, color = '#fff', dash = '') {
    const p = document.createElementNS(svg.namespaceURI, 'path')
    for (const [attr, value] of Object.entries({
      d,
      stroke: color,
      fill: 'none',
      'stroke-width': 1,
      'stroke-dasharray': dash,
      'vector-effect': 'non-scaling-stroke'
    }))
      p.setAttribute(attr, value)
    svg.append(p)
  }
  if (opt.thirds) for (const pos of [100 / 3, 200 / 3]) path('M0 ' + pos + ' H100 M' + pos + ' 0 V100')
  if (opt.safe)
    for (const [margin, dash] of [
      [opt.action, '6 4'],
      [opt.title, '2 4']
    ]) {
      path(
        'M' + margin + ' ' + margin + ' H' + (100 - margin) + ' V' + (100 - margin) + ' H' + margin + ' Z',
        '#fff',
        dash
      )
    }
  if (opt.perspective) {
    const y = opt.horizon
    path('M0 ' + y + ' H100', '#fff7ba')
    for (const [pos, color, dir] of [
      [opt.left, '#60efff', 1],
      [opt.right, '#ffb465', -1]
    ]) {
      const x = dir === 1 ? 100 : 0
      for (let i = -6; i <= 6; i++)
        if (i !== 0) path('M' + pos + ' ' + y + ' L' + x + ' ' + (y + i * 18), color)
      path('M' + (pos - 1) + ' ' + y + ' h2 M' + pos + ' ' + (y - 2) + ' v4', color)
    }
  }
  el.replaceChildren(svg)
}
export function guideDialog(options, canvas, apply) {
  const d = document.createElement('dialog')
  d.id = 'guidePrefs'
  d.innerHTML = `<form><div class="heading"><h2>Drawing guides</h2><button type="button">Reset</button></div>
 <div id="guideExample"><canvas></canvas><div></div></div><div class="pair">
 <section><label class="inline"><input type="checkbox" name="thirds">Rule of thirds</label>
 <label class="inline"><input type="checkbox" name="safe">Safe areas</label>
 <div class="pair"><label class="field">Action %<input required name="action" type="number"></label><label class="field">Title %<input required name="title" type="number"></label></div>
 <label class="field">Guide opacity %<input required type="number" name="opacity"></label></section>
 <section><label class="inline"><input type="checkbox" name="perspective">Two-point perspective</label>
 <label class="inline"><input type="checkbox" name="snap">Snap lines</label>
 <div class="pair"><label class="field">Left X %<input required name="left" type="number"></label><label class="field">Right X %<input required name="right" type="number"></label></div>
 <label class="field">Horizon Y %<input required name="horizon" type="number"></label></section>
 </div><p>Vanishing points can sit outside the frame. Draw with Line to follow a guide or a vertical. Hold Shift to draw freely. Guides stay out of exports.</p>
 <div class="actions"><button type="button">Cancel</button><button class="primary">Show guides</button></div></form>`
  const c = d.querySelector('canvas')
  c.width = canvas.width
  c.height = canvas.height
  c.getContext('2d').drawImage(canvas, 0, 0)
  const form = d.querySelector('form')
  const fields = Array.from(form.querySelectorAll('input'))
  const value = () =>
    normalize(Object.fromEntries(fields.map(i => [i.name, i.type === 'checkbox' ? i.checked : +i.value])))
  const update = () => guideOverlay(d.querySelector('#guideExample div'), value())
  const init = state => {
    for (const field of fields) {
      if (field.type === 'checkbox') field.checked = state[field.name]
      else {
        const [min, max] = limits[field.name]
        Object.assign(field, { min, max, value: state[field.name] })
      }
    }
    update()
  }
  form.oninput = update
  const [reset, cancel] = form.querySelectorAll('button[type=button]')
  reset.onclick = () => init(defaults)
  cancel.onclick = () => d.close()
  form.onsubmit = e => {
    e.preventDefault()
    const next = value()
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {}
    apply(next)
    d.close()
  }
  d.onclose = () => {
    c.width = 0
    d.remove()
  }
  document.body.append(d)
  init(options)
  d.showModal()
}
