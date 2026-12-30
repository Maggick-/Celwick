import { clamp, drawing, frames, heldAt, parseProject, serialize } from './model.js'
import { celBounds } from './drawing.js'
import { raster } from './render.js'
import { icon } from './icons.js'
import { particleDialog } from './particle-ui.js'
import {
  pathTool,
  cleanStroke,
  compatible,
  suggestReverse,
  paintWeight,
  breakdown,
  saveVariant,
  applyVariant,
  defaultStrip,
  stripSpace,
  bendCel,
  reviseStrip,
  bakeStrip
} from './finish.js'

const $ = id => document.getElementById(id)
const num = (id, label, v, min, max) =>
  `<label class="field">${label}<input type="number" id="${id}" value="${v}" min="${min}" max="${max}" step="1" required></label>`
const secondary = (id, text) => `<button class="secondary" type="button" id="${id}">${text}</button>`
function modal(name, body, buttons, wide = true) {
  const el = $('dialog')
  el.classList.add('finishDialog')
  if (wide) el.classList.add('finishWide')
  el.innerHTML = `<div class="heading"><h2>${name}</h2><button id="finishDismiss" aria-label="Close">${icon('close')}</button></div>
    ${wide ? '<div class="finishGrid"><canvas id="finishPreview" width="860" height="660" aria-label="Drawing preview"></canvas><div>' : ''}
    ${body}
    ${wide ? '</div></div>' : ''}
    <p role="alert" id="finishError" hidden></p><div class="actions"><button id="finishCancel">Cancel</button>${buttons}</div>`
  const close = () => el.close()
  el.onclose = () => {
    el.onclose = null
    el.classList.remove('finishDialog', 'finishWide')
    el.replaceChildren()
  }
  $('finishCancel').onclick = $('finishDismiss').onclick = close
  el.showModal()
  return close
}
function attempt(fn) {
  try {
    const error = $('finishError')
    if (error) error.hidden = true
    fn()
  } catch (e) {
    $('finishError').textContent = e.message
    $('finishError').hidden = false
  }
}
function requiredNumber(id) {
  const input = $(id)
  if (!input.checkValidity()) throw Error('Enter a value from ' + input.min + ' to ' + input.max + '.')
  return Number(input.value)
}
// Fit a local cel or part of it in the inspector. No camera, parent or blend
// operations belong to the deformation map. Rendering reuses the cel raster.
function preview(cel, p, focus, space = 0.84) {
  const canvas = $('finishPreview'),
    g = canvas.getContext('2d'),
    bounds = celBounds(cel, p)
  g.resetTransform()
  g.clearRect(0, 0, canvas.width, canvas.height)
  let x = p.width / 2,
    y = p.height / 2,
    w = p.width,
    h = p.height
  if (focus?.length) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    for (const [u, v] of focus) {
      minX = Math.min(minX, u)
      minY = Math.min(minY, v)
      maxX = Math.max(maxX, u)
      maxY = Math.max(maxY, v)
    }
    x = (minX + maxX) / 2
    y = (minY + maxY) / 2
    w = Math.max(100, maxX - minX)
    h = Math.max(100, maxY - minY)
  }
  const scale = space * Math.min(canvas.width / w, canvas.height / h)
  const dx = canvas.width / 2 - x * scale,
    dy = canvas.height / 2 - y * scale
  g.setTransform(scale, 0, 0, scale, dx, dy)
  if (p.background) {
    g.fillStyle = p.background
    g.fillRect(0, 0, p.width, p.height)
  }
  g.drawImage(raster(cel, p), bounds.left, bounds.top)
  g.lineWidth = 3 / scale
  function point(e) {
    const r = canvas.getBoundingClientRect()
    return [
      (((e.clientX - r.left) * canvas.width) / r.width - dx) / scale,
      (((e.clientY - r.top) * canvas.height) / r.height - dy) / scale
    ]
  }
  function dot([a, b], color, radius = 11) {
    g.fillStyle = color
    g.strokeStyle = '#202532'
    g.beginPath()
    g.arc(a, b, radius / scale, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  }
  return { point, dot, scale, g }
}
function palettes(p, commit) {
  const items = p.variants || []
  const close = modal(
    'Palette variants',
    `
    <label class="field">Saved palettes<select id="variantList"></select></label>
    <div id="variantChips"></div>
    <div class="finishTools">${secondary('useVariant', 'Apply')}${secondary('updateVariant', 'Update')}${secondary('deleteVariant', 'Remove')}</div>
    <p>Updates use the current swatch colors. Custom inks keep their colors.</p>
    <label class="field">Save current palette as<input id="variantName" type="text" maxlength="80" placeholder="Moonlight"></label>`,
    '<button class="primary" id="saveVariant">Save palette</button>',
    false
  )
  const list = $('variantList')
  for (const item of items) list.add(new Option(item.name, item.name))
  if (!items.length) list.add(new Option('No saved palettes', ''))
  for (const id of ['variantList', 'useVariant', 'updateVariant', 'deleteVariant'])
    $(id).disabled = !items.length
  list.onchange = () => {
    const current = items.find(item => item.name === list.value)
    $('variantChips').replaceChildren(
      ...(current?.colors || p.palette).map(c => {
        const chip = document.createElement('span')
        chip.style.backgroundColor = c.color
        chip.title = c.color
        return chip
      })
    )
  }
  list.onchange()
  const done = q => {
    commit(q)
    close()
  }
  $('saveVariant').onclick = () => attempt(() => done(saveVariant(p, $('variantName').value)))
  $('useVariant').onclick = () => attempt(() => done(applyVariant(p, list.value)))
  $('updateVariant').onclick = () => attempt(() => done(saveVariant(p, list.value, true)))
  $('deleteVariant').onclick = () => done({ ...p, variants: items.filter(v => v.name !== list.value) })
  $('variantName').onkeydown = e => {
    if (e.key === 'Enter') $('saveVariant').click()
  }
  if (!items.length) $('variantName').focus()
}
function cleanup(p, cel, index, firstPoint, apply) {
  const initial = cel.strokes[index]
  let current = initial,
    sample = clamp(firstPoint, 0, current.points.length - 1),
    draw
  const close = modal(
    'Clean up stroke',
    `
    <p id="sampleCount"></p>
    <div id="widthBox">
      <div class="pair">${num('widthPoint', 'Point', sample + 1, 1, current.points.length)}${num('widthPct', 'Width (%)', 100, 0, 100)}</div>
      <div class="pair">${num('widthSpread', 'Feather', 0, 0, 500)}
        <label class="field">Measure<select id="widthUnit"><option value="pixels">Pixels</option><option value="samples">Points</option></select></label>
      </div>
      <div class="finishTools">${secondary('widthApply', 'Set width')}${secondary('widthTaper', 'Taper')}${secondary('widthFlat', 'Even')}</div>
    </div>
    ${num('cleanTolerance', 'Simplify tolerance (px)', 1, 0, 30)}
    <div class="finishTools">${secondary('cleanReduce', 'Simplify')}${secondary('cleanSmooth', 'Smooth')}${secondary('cleanFlip', 'Reverse')}</div>
    <p>Click a sample in the preview. Width uses a percentage of the brush size. Apply commits all edits together.</p>`,
    secondary('cleanReset', 'Reset') + '<button id="cleanApply" class="primary">Apply edits</button>'
  )
  $('widthBox').hidden = initial.tool === 'polygon'
  $('widthUnit').onchange = () => {
    $('widthSpread').max = $('widthUnit').value === 'pixels' ? 10000 : 500
  }
  $('widthUnit').onchange()
  function refresh() {
    sample = clamp(sample, 0, current.points.length - 1)
    $('sampleCount').textContent =
      current.points.length + ' points · ' + Math.round(current.size * 10) / 10 + ' px'
    $('widthPoint').max = current.points.length
    $('widthPoint').value = sample + 1
    $('widthPct').value = Math.round(current.points[sample][2] * 100)
    draw = preview(
      { ...cel, strokes: cel.strokes.map((s, i) => (index === i ? current : s)) },
      p,
      initial.points,
      0.7
    )
    let last
    for (const pt of current.points) {
      if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) * draw.scale < 17) continue
      draw.dot(pt, '#f8f7f2', 5)
      last = pt
    }
    draw.dot(current.points[sample], '#ffc061')
  }
  $('finishPreview').onpointerdown = e => {
    const [x, y] = draw.point(e)
    let d = Infinity
    current.points.forEach(([a, b], i) => {
      const dist = (a - x) ** 2 + (b - y) ** 2
      if (dist < d) {
        d = dist
        sample = i
      }
    })
    refresh()
  }
  $('widthPoint').onchange = () =>
    attempt(() => {
      sample = requiredNumber('widthPoint') - 1
      refresh()
    })
  $('widthApply').onclick = () =>
    attempt(() => {
      sample = requiredNumber('widthPoint') - 1
      const pivot = current.points[sample]
      current = cleanStroke(current, 'width', {
        index: sample,
        width: requiredNumber('widthPct') / 100,
        [$('widthUnit').value === 'pixels' ? 'radius' : 'spread']: requiredNumber('widthSpread')
      })
      // Feather boundaries may have added a point before the selected one.
      if (!current.points[sample].slice(0, 2).every((v, i) => v === pivot[i]))
        sample = current.points.findIndex(([x, y]) => x === pivot[0] && y === pivot[1])
      refresh()
    })
  for (const [id, op] of [
    ['widthTaper', 'taper'],
    ['widthFlat', 'even'],
    ['cleanReduce', 'simplify'],
    ['cleanSmooth', 'smooth'],
    ['cleanFlip', 'reverse']
  ]) {
    $(id).onclick = () =>
      attempt(() => {
        current = cleanStroke(current, op, { tolerance: requiredNumber('cleanTolerance') })
        if (op === 'reverse') sample = current.points.length - 1 - sample
        refresh()
      })
  }
  $('cleanReset').onclick = () => {
    current = initial
    refresh()
  }
  $('cleanApply').onclick = () => {
    if (current !== initial) apply(current)
    close()
  }
  refresh()
}
function inbetween(p, index, frame, source, commit, toast) {
  const row = p.layers[index],
    start = heldAt(row.cels, frame)
  const end = frames(row.cels).find(f => f > start)
  if (!end || end - start < 2) return toast('Leave a held frame before the next drawing on this layer.')
  const a = row.cels[start].strokes[source],
    dest = row.cels[end].strokes
  const choices = dest.map((s, i) => (compatible(a, s) ? i : -1)).filter(i => i !== -1)
  if (!choices.length) return toast('Draw a corresponding stroke on the same plane of the next cel.')
  const at = frame > start ? frame : Math.floor((start + end) / 2)
  const close = modal(
    'Draw an in-between',
    `
    <p>Frame ${start} · stroke ${source + 1} → frame ${end}</p>
    <label class="field">Match to<select id="matchStroke"></select></label>
    <div class="finishTools"><label class="inline"><input id="matchReverse" type="checkbox">Reverse target points</label>${secondary('matchAuto', 'Auto')}</div>
    <div class="pair">${num('matchFrame', 'Place at', at, start + 1, end - 1)}${num('matchPct', 'Toward target (%)', Math.round((100 * (at - start)) / (end - start)), 0, 100)}</div>
    <label class="inline"><input id="showMatch" type="checkbox" checked>Show both paths</label>
    <p id="matchHint">Click a red vertex then a blue vertex, or enter point numbers. Open endpoints already match.</p>
    <div class="pair">${num('sourceMark', 'Red point', 1, 1, a.points.length)}${num('targetMark', 'Blue point', 1, 1, 1)}</div>
    <div class="finishTools">${secondary('pairAdd', 'Pair points')}${secondary('pairUndo', 'Undo pair')}${secondary('pairClear', 'Clear')}</div>
    <div id="pairList"></div>
    <p>Only the paired stroke moves. The other marks come from the first drawing.</p>`,
    '<button class="primary" id="matchApply">Insert drawing</button>'
  )
  const list = $('matchStroke')
  choices.forEach(i =>
    list.add(
      new Option('Stroke ' + (i + 1) + ' · ' + dest[i].tool + ' · ' + dest[i].points.length + ' pts', i)
    )
  )
  list.value = choices.includes(source) ? source : choices[0]
  let draw,
    pairs = [],
    picking = 'source'
  const setDefaults = () => {
    const b = dest[+list.value]
    $('targetMark').max = b.points.length
    $('sourceMark').value = a.points.length > 2 ? 2 : 1
    $('targetMark').value = b.points.length > 2 ? 2 : 1
    $('matchAuto').disabled = a.tool === 'polygon'
    pairs = []
    picking = 'source'
  }
  setDefaults()
  const create = () =>
    breakdown(
      p,
      index,
      frame,
      source,
      Number(list.value),
      requiredNumber('matchFrame'),
      requiredNumber('matchPct') / 100,
      $('matchReverse').checked,
      pairs
    )
  function refresh() {
    attempt(() => {
      const next = create()
      const target = dest[+list.value]
      draw = preview(
        next.layers[index].cels[+$('matchFrame').value],
        p,
        [...a.points, ...target.points],
        0.8
      )
      $('pairList').textContent =
        pairs.map(([s, d]) => s + 1 + ' ↔ ' + (d + 1)).join('   ·   ') || 'No landmarks'
      $('pairUndo').disabled = $('pairClear').disabled = !pairs.length
      $('matchHint').textContent =
        'Click a ' +
        (picking === 'source' ? 'red' : 'blue') +
        ' vertex or enter point numbers, then pair. ' +
        (a.tool === 'polygon' ? 'The first pair starts the loop.' : 'Open endpoints already match.')
      if (!$('showMatch').checked) return
      for (const [stroke, color] of [
        [a, '#f55862'],
        [target, '#229cde']
      ]) {
        const points =
          stroke === target && $('matchReverse').checked ? [...stroke.points].reverse() : stroke.points
        const g = draw.g
        g.strokeStyle = color
        g.beginPath()
        for (const [x, y] of points) g.lineTo(x, y)
        if (stroke.tool === 'polygon') g.closePath()
        g.stroke()
        let last
        for (const pt of points) {
          if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) * draw.scale < 11) continue
          draw.dot(pt, color, 5)
          last = pt
        }
        draw.dot(points[0], color)
        const selected = stroke.points[+$(stroke === a ? 'sourceMark' : 'targetMark').value - 1]
        if (selected) draw.dot(selected, '#fffdd4', 9)
      }
      const g = draw.g
      g.setLineDash([6 / draw.scale, 5 / draw.scale])
      for (const [i, j] of pairs) {
        const x = a.points[i],
          y = target.points[j]
        g.beginPath()
        g.moveTo(...x)
        g.lineTo(...y)
        g.strokeStyle = '#ffc061'
        g.stroke()
        draw.dot(x, '#ffc061', 11)
        draw.dot(y, '#ffc061', 11)
      }
      g.setLineDash([])
    })
  }
  for (const id of ['matchReverse', 'matchFrame', 'matchPct', 'showMatch', 'sourceMark', 'targetMark'])
    $(id).oninput = refresh
  list.onchange = () => {
    setDefaults()
    refresh()
  }
  $('matchAuto').onclick = () => {
    $('matchReverse').checked = suggestReverse(a, dest[+list.value])
    refresh()
  }
  $('finishPreview').onpointerdown = e => {
    if (!draw || !$('showMatch').checked) return
    const pt = draw.point(e)
    const stroke = picking === 'source' ? a : dest[+list.value]
    let min = Infinity
    stroke.points.forEach(([x, y], i) => {
      const d = (x - pt[0]) ** 2 + (y - pt[1]) ** 2
      if (d < min) {
        min = d
        $(picking + 'Mark').value = i + 1
      }
    })
    picking = picking === 'source' ? 'target' : 'source'
    refresh()
  }
  $('pairAdd').onclick = () =>
    attempt(() => {
      pairs.push([requiredNumber('sourceMark') - 1, requiredNumber('targetMark') - 1])
      try {
        create()
      } catch (err) {
        pairs.pop()
        throw err
      }
      picking = 'source'
      refresh()
    })
  $('pairUndo').onclick = () => {
    pairs.pop()
    refresh()
  }
  $('pairClear').onclick = () => {
    pairs = []
    refresh()
  }
  $('matchApply').onclick = () =>
    attempt(() => {
      const next = create()
      parseProject(serialize(next))
      commit(next, index, +$('matchFrame').value)
      close()
    })
  refresh()
}
function bend(p, index, frame, commit) {
  const cel = drawing(p.layers[index], frame)
  const initial = cel.strip || defaultStrip()
  if (!cel.strip) {
    try {
      const { left, top, right, bottom } = stripSpace(cel, initial)
      if (bottom - top > right - left) initial.axis = 'down'
    } catch {
      initial.axis = 'down'
    }
  }
  const close = modal(
    'Bend strip',
    `
    <div class="pair"><label class="field">Direction<select id="bendAxis"><option value="right">Right</option><option value="left">Left</option><option value="down">Down</option><option value="up">Up</option></select></label>${num('bendRoot', 'Pinned (%)', initial.root, 0, 95)}</div>
    <div class="finishTools">${secondary('bendHandles', 'Handles')}${secondary('bendPaint', 'Paint weights')}</div>
    <div id="handleFields">
    ${['middle', 'curl', 'tip'].map(k => '<div class="pair">' + ['X', 'Y'].map(a => num(k + a, k[0].toUpperCase() + k.slice(1) + ' ' + a + ' (px)', Math.round(initial[k + a] || 0), -100000, 100000)).join('') + '</div>').join('')}
    </div>
    <div id="weightFields" hidden>
      <div class="pair">${num('paintRadius', 'Radius (px)', Math.max(10, Math.round(p.width / 16)), 1, 5000)}${num('paintValue', 'Influence (%)', 0, 0, 100)}</div>
      <div class="finishTools">${secondary('paintUndo', 'Undo paint')}${secondary('paintClear', 'Full influence')}</div>
      <p>Paint on the resting drawing. Blue stays still and gold follows the strip. The root stays pinned even at full influence.</p>
    </div>
    <div class="pair">${num('bendCount', 'New drawings', Math.max(1, Math.min(6, Math.floor((p.length - frame) / 2))), 1, 48)}
    <label class="field">Frame step<select id="bendStep"><option>1</option><option selected>2</option><option>4</option></select></label></div>
    <label class="inline"><input id="bendLoop" type="checkbox">Return to rest</label>
    <label class="inline"><input id="bendCopy" type="checkbox">Revise on copy, hide original</label>
    <label class="inline"><input id="bendWeights" type="checkbox" checked>Show weights</label>
    <p>Drag the gold controls. The coral handle curls the outer half. Bake adds drawings after frame ${frame}.</p>`,
    secondary('bendReset', 'Rest') +
      secondary('bendSave', 'Save settings') +
      '<button id="bendApply" class="primary">Bake motion</button>'
  )
  $('bendAxis').value = initial.axis
  if (initial.timing) {
    $('bendCount').value = initial.timing.count
    $('bendStep').value = initial.timing.step
    $('bendLoop').checked = initial.timing.loop
  }
  let painting = false,
    weights = initial.weights,
    brushPoint
  const weightHistory = []
  const keys = ['middleX', 'middleY', 'curlX', 'curlY', 'tipX', 'tipY']
  const controls = () => ({
    axis: $('bendAxis').value,
    root: requiredNumber('bendRoot'),
    ...(weights && { weights }),
    ...Object.fromEntries(keys.map(k => [k, requiredNumber(k)]))
  })
  let view, space, drag
  function refresh() {
    attempt(() => {
      const strip = controls()
      $('paintUndo').disabled = !weightHistory.length
      $('paintClear').disabled = !weights
      $('handleFields').hidden = painting
      $('weightFields').hidden = !painting
      $('bendPaint').classList.toggle('active', painting)
      $('bendHandles').classList.toggle('active', !painting)
      $('bendWeights').disabled = painting
      space = stripSpace(cel, strip)
      const { left, top, right, bottom, rest, delta } = space
      const bent = painting ? cel : bendCel(cel, strip)
      view = preview(
        bent,
        p,
        [
          [left, top],
          [right, bottom]
        ],
        0.58
      )
      const { g } = view
      if (painting) {
        // Use the same rest-space samples as the deformation. Include long
        // segments so artists can paint a small part of a two-point line.
        for (const s of cel.strokes)
          if (pathTool(s)) {
            let last
            for (let i = 0; i < s.points.length; i++) {
              const a = s.points[i],
                b = s.points[(i + 1) % s.points.length]
              const n =
                i + 1 < s.points.length || s.tool === 'polygon'
                  ? clamp(Math.ceil((Math.hypot(a[0] - b[0], a[1] - b[1]) * view.scale) / 10), 1, 128)
                  : 1
              for (let j = 0; j < n; j++) {
                const x = a[0] + ((b[0] - a[0]) * j) / n,
                  y = a[1] + ((b[1] - a[1]) * j) / n
                if (last && Math.hypot(x - last[0], y - last[1]) * view.scale < 6) continue
                const t = space.parameter([x, y]) === 0 ? 0 : space.weight([x, y])
                view.dot([x, y], `hsl(${200 - 160 * t} 90% 64%)`, 7)
                last = [x, y]
              }
            }
          }
        if (brushPoint) {
          g.beginPath()
          g.arc(...brushPoint, Math.max(1, +$('paintRadius').value), 0, Math.PI * 2)
          g.strokeStyle = '#fff'
          g.stroke()
        }
        return
      }
      if ($('bendWeights').checked) {
        g.strokeStyle = '#76d3e9'
        g.setLineDash([8 / view.scale, 8 / view.scale])
        g.beginPath()
        g.moveTo(...rest(0))
        g.lineTo(...rest(1))
        g.stroke()
        g.setLineDash([])
        for (const s of cel.strokes)
          if (pathTool(s)) {
            let last
            for (const pt of s.points) {
              if (last && Math.hypot(last[0] - pt[0], last[1] - pt[1]) * view.scale < 12) continue
              const t = space.parameter(pt)
              const [x, y] = delta(t)
              const weight = space.weight(pt)
              view.dot(
                [pt[0] + x * weight, pt[1] + y * weight],
                `hsl(${195 - t * weight * 155} 90% 64%)`,
                6
              )
              last = pt
            }
          }
      }
      const handle = t => rest(t).map((n, i) => n + delta(t)[i])
      g.beginPath()
      g.strokeStyle = '#ffc061'
      for (let i = 0; i <= 60; i++) g.lineTo(...handle(i / 60))
      g.stroke()
      view.dot(handle(0), '#6ccafa', 14)
      view.dot(handle(0.5), '#ffc061', 16)
      view.dot(handle(0.75), '#ff9275', 14)
      view.dot(handle(1), '#ffc061', 16)
    })
  }
  const canvas = $('finishPreview')
  function pushWeights() {
    weightHistory.push(weights)
    if (weightHistory.length > 32) weightHistory.shift()
  }
  const applyBrush = (point, prev = point) => {
    const radius = requiredNumber('paintRadius'),
      value = requiredNumber('paintValue')
    const n = clamp(Math.ceil((Math.hypot(point[0] - prev[0], point[1] - prev[1]) / radius) * 2), 1, 24)
    for (let i = 1; i <= n; i++) {
      const p = point.map((v, k) => prev[k] + ((v - prev[k]) * i) / n)
      weights = paintWeight(space, weights, p, radius, value)
    }
    brushPoint = point
    refresh()
  }
  $('bendPaint').onclick = () => {
    painting = true
    refresh()
  }
  $('bendHandles').onclick = () => {
    painting = false
    brushPoint = undefined
    refresh()
  }
  $('paintUndo').onclick = () => {
    weights = weightHistory.pop()
    refresh()
  }
  $('paintClear').onclick = () => {
    pushWeights()
    weights = undefined
    refresh()
  }
  canvas.onpointerdown = e => {
    if (!view || !space) return
    const [x, y] = view.point(e)
    if (painting)
      return attempt(() => {
        requiredNumber('paintRadius')
        requiredNumber('paintValue')
        pushWeights()
        canvas.setPointerCapture(e.pointerId)
        drag = { id: e.pointerId }
        applyBrush([x, y])
      })
    for (const [k, t] of [
      ['tip', 1],
      ['curl', 0.75],
      ['middle', 0.5]
    ]) {
      const [u, v] = space.rest(t),
        [dx, dy] = space.delta(t)
      if (Math.hypot(u + dx - x, v + dy - y) * view.scale <= 36) {
        canvas.setPointerCapture(e.pointerId)
        drag = { k, u: x - Number($(k + 'X').value), v: y - Number($(k + 'Y').value), id: e.pointerId }
        break
      }
    }
  }
  canvas.onpointermove = e => {
    if (painting && view) {
      if (drag?.id === e.pointerId) attempt(() => applyBrush(view.point(e), brushPoint))
      else {
        brushPoint = view.point(e)
        refresh()
      }
      return
    }
    if (drag?.id !== e.pointerId) return
    const [x, y] = view.point(e)
    $(drag.k + 'X').value = clamp(Math.round(x - drag.u), -100000, 100000)
    $(drag.k + 'Y').value = clamp(Math.round(y - drag.v), -100000, 100000)
    refresh()
  }
  canvas.onlostpointercapture = () => (drag = null)
  canvas.onpointerleave = () => {
    if (painting && !drag) {
      brushPoint = undefined
      refresh()
    }
  }
  for (const id of ['bendAxis', 'bendRoot', 'bendWeights', ...keys]) $(id).oninput = refresh
  $('bendReset').onclick = () => {
    for (const k of keys) $(k).value = 0
    refresh()
  }
  const save = bake =>
    attempt(() => {
      const step = +$('bendStep').value
      const count = requiredNumber('bendCount')
      const loop = $('bendLoop').checked
      const write = bake && $('bendCopy').checked ? reviseStrip : bakeStrip
      const next = write(
        p,
        index,
        frame,
        { ...controls(), timing: { count, step, loop } },
        bake ? count : 0,
        step,
        loop
      )
      commit(next, index, bake ? frame + step : frame)
      close()
    })
  $('bendSave').onclick = () => save(false)
  $('bendApply').onclick = () => save(true)
  refresh()
}

export function finishPanel({ state, commit, stop, toast, selected, patchStroke }) {
  $('pointTools').insertAdjacentHTML(
    'afterend',
    `<div class="finishTools" id="finishTools" hidden>${secondary('cleanStroke', 'Clean up')}${secondary('breakdown', 'In-between')}${secondary('bendStrip', 'Bend strip')}</div>`
  )
  $('fillLine').insertAdjacentHTML(
    'afterend',
    '<label class="slider" id="sealLine" hidden>Seal gaps<input id="gap" type="range" min="0" max="20" value="0"><output id="gapOut">Off</output></label>'
  )
  $('colorLabel').insertAdjacentHTML('afterend', secondary('palettes', 'Palette variants…'))
  $('effects')
    .querySelector('.heading')
    .insertAdjacentHTML('afterend', secondary('emitParticles', 'Particles…'))
  $('finishTools').insertAdjacentHTML('beforeend', secondary('pointParticles', 'Particles…'))
  $('emitParticles').onclick = $('pointParticles').onclick = () => {
    stop()
    particleDialog(state(), commit, { modal, num, secondary, requiredNumber, attempt })
  }
  $('palettes').onclick = () => {
    stop()
    palettes(state().project, commit)
  }
  let point = 0
  function open(action) {
    stop()
    const { project: p, index, frame } = state()
    const row = p.layers[index],
      cel = drawing(row, frame),
      i = selected()
    if (row.locked || !cel) return toast('Select an unlocked drawing first.')
    if (action === 'bend') return bend(p, index, frame, commit)
    if (!pathTool(cel.strokes[i])) return toast('Select a brush stroke, line, eraser trace or filled path.')
    if (action === 'clean') cleanup(p, cel, i, point, patchStroke)
    else inbetween(p, index, frame, i, commit, toast)
  }
  $('cleanStroke').onclick = () => open('clean')
  $('breakdown').onclick = () => open('pair')
  $('bendStrip').onclick = () => open('bend')
  return {
    point: i => (point = Math.max(i ?? 0, 0)),
    refresh() {
      const { project: p, index, frame } = state()
      const row = p.layers[index],
        cel = drawing(row, frame)
      $('cleanStroke').disabled = $('breakdown').disabled =
        row.locked || !pathTool(cel?.strokes[selected()])
      $('bendStrip').disabled = row.locked || !cel?.strokes.some(pathTool)
    }
  }
}
