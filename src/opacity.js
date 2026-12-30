const methods = { linear: t => t, smooth: t => t * t * (3 - 2 * t), hold: () => 0 }
export function validateOpacity(row, length) {
  const keys = row.opacityKeys
  if (keys === undefined) return
  if (
    !keys ||
    Array.isArray(keys) ||
    typeof keys !== 'object' ||
    !Object.entries(keys).every(
      ([k, o]) =>
        String(+k) === k &&
        Number.isInteger(+k) &&
        +k >= 1 &&
        +k <= length &&
        Number.isFinite(o?.value) &&
        o.value >= 0 &&
        o.value <= 100 &&
        typeof o.ease === 'string' &&
        Object.hasOwn(methods, o.ease)
    )
  )
    throw Error('Invalid opacity animation.')
}
export function opacityAt(row, frame) {
  const keys = row.opacityKeys
  if (!keys) return row.opacity
  if (keys[frame]) return keys[frame].value
  let last
  for (const at in keys) {
    if (+at > frame) {
      if (!last) return keys[at].value
      const a = keys[last],
        b = keys[at]
      return a.value + methods[a.ease]((frame - last) / (at - last)) * (b.value - a.value)
    }
    last = +at
  }
  return last ? keys[last].value : row.opacity
}
export function setOpacity(row, frame, value, ease) {
  if (row.locked) return
  if (!ease && !row.opacityKeys) {
    row.opacity = value
    return
  }
  const track = { ...row.opacityKeys }
  if (!Object.keys(track).length && frame > 1) track[1] = { value: row.opacity, ease: 'linear' }
  track[frame] = { value, ease: ease || track[frame]?.ease || 'linear' }
  row.opacityKeys = track
}
export function opacityDialog(row, frame, length, change) {
  const d = document.createElement('dialog')
  d.id = 'opacityPanel'
  d.innerHTML = `<form>
 <div class="heading"><h2>Opacity animation</h2><button type="button" id="opacityClose">Close</button></div>
 <strong></strong><canvas width="740" height="170"></canvas><div id="opacityList"></div>
 <div class="pair">
 <label class="field">Frame<input type="number" id="opacityFrame" required min="1"></label>
 <label class="field">Opacity %<input type="number" id="opacityValue" required min="0" max="100" step="0.1"></label>
 </div><label class="field">To next key<select id="opacityEase"><option value="linear">Linear</option><option value="smooth">Ease in and out</option><option value="hold">Hold</option></select></label>
 <p>Click the graph to choose a frame and value. Once keyed, the Layers slider writes a key at the playhead.</p>
 <div class="actions"><button type="button" id="opacityReset">Clear animation</button><button type="button" id="opacityRemove">Remove key</button><button class="primary">Set key</button></div></form>`
  const $ = id => d.querySelector('#' + id)
  const at = $('opacityFrame'),
    val = $('opacityValue'),
    ease = $('opacityEase'),
    remove = $('opacityRemove')
  const plot = d.querySelector('canvas')
  const g = plot.getContext('2d')
  const keys = row.opacityKeys || {}
  d.querySelector('strong').textContent = row.name + ' · ' + length + ' frames'
  at.max = length
  const x = n => 12 + ((n - 1) / Math.max(1, length - 1)) * 716
  const y = v => 155 - v * 1.4
  function choose(n) {
    at.value = n
    val.value = +opacityAt(row, n).toFixed(1)
    ease.value = keys[n]?.ease || 'linear'
    remove.disabled = !keys[n]
    g.clearRect(0, 0, 740, 170)
    g.lineWidth = 2
    for (const v of [0, 50, 100]) {
      g.fillStyle = '#393e49'
      g.fillRect(12, y(v), 716, 2)
    }
    g.fillStyle = '#d5c18d'
    g.fillRect(x(n) - 1, 0, 2, 170)
    g.strokeStyle = '#8ce1cd'
    g.beginPath()
    for (let f = 1; f <= length; f++) g.lineTo(x(f), y(opacityAt(row, f)))
    g.stroke()
    for (const [f, k] of Object.entries(keys)) {
      g.fillStyle = +f === n ? '#ffc15e' : '#fff'
      g.fillRect(x(f) - 5, y(k.value) - 5, 10, 10)
    }
  }
  plot.onclick = e => {
    const rect = plot.getBoundingClientRect()
    choose(
      Math.max(
        1,
        Math.min(
          length,
          1 + Math.round(((((e.clientX - rect.left) * 740) / rect.width - 12) * (length - 1)) / 716)
        )
      )
    )
    val.value = Math.max(
      0,
      Math.min(100, Math.round((155 - ((e.clientY - rect.top) * 170) / rect.height) / 1.4))
    )
  }
  for (const [f, k] of Object.entries(keys)) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = f + ' · ' + +k.value.toFixed(1) + '%'
    b.onclick = () => choose(+f)
    $('opacityList').append(b)
  }
  const reset = $('opacityReset')
  reset.disabled = !row.opacityKeys
  reset.onclick = () => {
    d.close()
    change(r => {
      r.opacity = opacityAt(row, frame)
      delete r.opacityKeys
    })
  }
  remove.onclick = () => {
    d.close()
    change(r => {
      const rest = { ...keys }
      delete rest[+at.value]
      if (Object.keys(rest).length) r.opacityKeys = rest
      else {
        delete r.opacityKeys
        r.opacity = opacityAt(row, frame)
      }
    })
  }
  at.oninput = () => {
    if (at.validity.valid) choose(+at.value)
    else remove.disabled = true
  }
  $('opacityClose').onclick = () => d.close()
  d.querySelector('form').onsubmit = e => {
    e.preventDefault()
    d.close()
    change(r => setOpacity(r, +at.value, +val.value, ease.value))
  }
  choose(frame)
  d.onclose = () => d.remove()
  document.body.append(d)
  d.showModal()
}
