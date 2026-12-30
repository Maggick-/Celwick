import { baseEyeAt } from './cards.js'
import {
  aimAt,
  changeLens,
  cutTo,
  focusAt,
  lensAt,
  lensRanges,
  loadTake,
  removeLensKey,
  saveTake,
  takeAt
} from './camera20.js'

const html = `
<div class="c20Head"><b>Camera takes</b><span id="c20Live"></span></div>
<div id="c20Program" hidden>
  <p>You're watching a saved take. Return to the working camera to make changes.</p>
  <button class="secondary" id="c20Return">Cut to working here</button>
</div>
<div class="csRow"><input type="text" id="c20Name" maxlength="64" placeholder="Take name" aria-label="Take name">
<button class="secondary" id="c20Save">Save new</button></div>
<div id="c20Shelf" hidden>
<select id="c20Takes" aria-label="Saved camera"></select>
<div class="csRow"><button id="c20Cut" class="secondary">Cut here</button>
<button id="c20Load" title="Copy the selected camera and its lens into Working">Load copy</button>
<button id="c20RemoveCut">Uncut</button></div>
<details><summary>Manage takes</summary>
<p>Update uses the working camera and the take name above. All cuts to that take change together.</p>
<div class="csRow"><button id="c20Update">Update selected</button><button id="c20Delete">Delete</button></div>
</details>
</div>
<div class="c20Marks" id="c20Cuts"></div>
<fieldset id="c20Edit">
<hr>
<h3>Framing lock</h3>
<div class="c20Aim">
<div id="c20Grid" aria-label="Screen framing" role="group"></div>
<label>Height on card %
<input type="number" id="c20Lift" min="0" max="100" step="1" value="50"></label>
</div>
<div class="csRow"><button class="secondary" id="c20Lock">Track card</button>
<button id="c20Release">Release</button></div>
<p id="c20Target"></p>
<hr>
<h3>Focus pull</h3>
<div class="csPair"><label>Distance · m<input data-lens="focus" id="c20Focus"></label>
<label>Softness · px<input data-lens="blur" id="c20Blur"></label></div>
<div class="csRow"><button id="c20Pick" title="Use the selected card's distance at this frame">Focus card</button>
<button id="c20Actor">Focus cels</button></div>
<div class="csRow"><button class="secondary" id="c20Key">+ Lens key</button><select id="c20Ease" aria-label="Lens interpolation">
<option value="ease">Ease</option><option value="linear">Linear</option><option value="hold">Hold</option></select></div>
<div class="c20Marks" id="c20Keys"></div>
<p>Lens keys animate focus, atmosphere and shutter together. Place the first key before changing frames.</p>
<hr>
<h3>Atmosphere</h3>
<div class="csPair">
<label>Haze starts · m<input data-lens="near" id="c20Near"></label>
<label>At full haze · m<input data-lens="far" id="c20Far"></label>
<label>Haze %<input data-lens="haze" id="c20Haze"></label>
<label>Mist<input type="color" data-lens="mist" id="c20Mist"></label>
<label>Grade %<input data-lens="grade" id="c20Grade"></label>
<label>Tint<input type="color" data-lens="tint" id="c20Tint"></label>
</div>
<div class="csRow"><button id="c20Sun">Last light</button><button id="c20Moon">Blue hour</button><button id="c20Clear">Clear air</button></div>
<hr>
<h3>Impact shake</h3>
<div class="csPair">
<label>Frames<input type="number" min="1" max="240" value="6" id="c20Duration"></label>
<label>Travel · px<input type="number" min="0" max="80" value="12" id="c20Strength"></label>
<label>Seed<input type="number" min="0" max="999999" value="42" id="c20Seed"></label>
<button class="secondary" id="c20Shake">Add hit</button>
</div>
<div class="c20Marks" id="c20Shakes"></div>
<button id="c20RemoveShake">Remove hit</button>
<hr>
<h3>Motion blur</h3>
<div class="csPair"><label>Shutter °<input data-lens="shutter" id="c20Shutter"></label>
<button id="c20Half">180°</button></div>
</fieldset>
<label class="inline"><input type="checkbox" id="c20Motion">Blur selected card</label>
<p id="c20MotionHelp"></p>`

export function setupCamera({ root, p, active, stage, frame, set, patch, handle, msg, seek }) {
  root.innerHTML = html
  const el = id => root.querySelector('#c20' + id)
  const click = (id, fn) => {
    el(id).onclick = handle(fn)
  }
  const number = id => {
    const input = el(id)
    if (!input.value.trim() || !input.checkValidity()) throw Error('Check the camera value and its range.')
    return input.valueAsNumber
  }
  const optics = data => set({ ...stage(), optics: { ...stage().optics, ...data } })
  const lens = (data, key) => set(changeLens(stage(), frame(), data, key))
  const working = () => takeAt(stage(), frame()) === stage()
  const selected = () => el('Takes').value
  const named = () => stage().takes?.find(t => t.id === selected())
  const nameChanged = () => {
    el('Name').value = named()?.name || ''
  }
  el('Takes').onchange = nameChanged
  function save(update) {
    const name = el('Name').value.trim()
    const id = update ? selected() : crypto.randomUUID()
    set(saveTake(stage(), name, id))
    el('Takes').value = id
    msg((update ? 'Updated ' : 'Saved ') + name + '. Cut here to use this camera.')
  }
  click('Save', () => save(false))
  click('Update', () => save(true))
  click('Load', () => {
    let s = loadTake(stage(), selected())
    if (!working()) s = cutTo(s, frame(), '')
    set(s)
    nameChanged()
    msg('Working camera replaced with a copy. Undo restores the previous move.')
  })
  click('Delete', () => {
    const s = stage(),
      id = selected()
    if (Object.values(s.cuts || {}).includes(id))
      throw Error('Remove cuts to this take before deleting it.')
    const takes = s.takes.filter(t => t.id !== id)
    set({ ...s, takes, ...(!takes.length && { cuts: undefined }) })
    nameChanged()
  })
  click('Cut', () => set(cutTo(stage(), frame(), selected())))
  click('Return', () => set(cutTo(stage(), frame(), '')))
  click('RemoveCut', () => {
    const cuts = { ...stage().cuts }
    delete cuts[frame()]
    set({ ...stage(), cuts })
  })

  // Each position is one of the four thirds intersections, a midpoint
  // between them, or dead centre. The stored anchor follows the card UID.
  let target = { x: 0.5, y: 0.5 }
  const positions = []
  const guide = el('Grid')
  function highlight() {
    for (const { node, x, y } of positions)
      node.setAttribute('aria-pressed', target.x === x && target.y === y)
  }
  for (const row of [2, 3, 4])
    for (const col of [2, 3, 4]) {
      const node = document.createElement('button'),
        x = col / 6,
        y = row / 6
      const label = ['Upper', 'Middle', 'Lower'][row - 2] + ' ' + ['left', 'centre', 'right'][col - 2]
      node.title = label
      node.setAttribute('aria-label', label)
      node.onclick = handle(() => {
        target = { x, y }
        const lock = stage().optics?.aim
        if (lock) optics({ aim: { ...lock, ...target, aspect: p.width / p.height } })
        highlight()
      })
      positions.push({ node, x, y })
      guide.append(node)
    }
  el('Lift').onchange = handle(() => {
    const lock = stage().optics?.aim
    if (lock) optics({ aim: { ...lock, lift: number('Lift') / 100 } })
  })
  click('Lock', () => {
    optics({
      aim: { uid: active().uid, ...target, lift: number('Lift') / 100, aspect: p.width / p.height }
    })
    msg('Framing follows ' + active().name + '. Edit its height or choose another framing point.')
  })
  click('Release', () => optics({ aim: undefined }))

  const fields = [...root.querySelectorAll('[data-lens]')]
  for (const input of fields) {
    const k = input.dataset.lens
    if (lensRanges[k]) {
      const [min, max] = lensRanges[k]
      Object.assign(input, { type: 'number', min, max, step: 'any' })
    }
    input.onchange = handle(() =>
      lens({ [k]: input.type === 'color' ? input.value : number(input.id.slice(3)) })
    )
  }
  click('Key', () => {
    if (stage().optics?.keys?.[frame()]) set(removeLensKey(stage(), frame()))
    else lens({}, true)
  })
  el('Ease').onchange = handle(() => lens({ ease: el('Ease').value }, true))
  function pick(c) {
    const focus = focusAt(stage(), frame(), c)
    if (focus < 0.03) throw Error('Choose a focus target in front of the lens.')
    lens({ focus, blur: lensAt(stage().optics, frame()).blur || 5 })
    const hint = stage().optics.keys?.[frame()]
      ? ' Lens key saved.'
      : ' Add a lens key here to start a pull.'
    msg('Focus set to ' + focus.toFixed(2) + ' m.' + hint)
  }
  click('Pick', () => pick(active()))
  click('Actor', () => pick({ x: 0, y: 1.5, h: 0, z: stage().actorZ }))
  click('Sun', () => lens({ haze: 38, mist: '#f8bf94', tint: '#ffad66', grade: 11 }))
  click('Moon', () => lens({ haze: 46, mist: '#7394c9', tint: '#273d80', grade: 23 }))
  click('Clear', () => lens({ haze: 0, grade: 0 }))
  click('Shake', () => {
    const v = { frames: number('Duration'), pixels: number('Strength'), seed: number('Seed') }
    optics({ shakes: { ...stage().optics?.shakes, [frame()]: v } })
    msg('Shake begins here and fades across ' + v.frames + ' frames. Check backdrop edges.')
  })
  click('RemoveShake', () => {
    const shakes = { ...stage().optics.shakes }
    delete shakes[frame()]
    optics({ shakes })
  })
  click('Half', () => lens({ shutter: 180 }))
  el('Motion').onchange = handle(() => {
    patch({ motionBlur: el('Motion').checked })
    if (el('Motion').checked) msg('Choose a shutter above zero on any take that needs a streak.')
  })

  function marks(id, track, label) {
    const row = el(id)
    if (row.track !== track || row.takes !== stage().takes) {
      row.track = track
      row.takes = stage().takes
      row.replaceChildren()
      for (const [n, v] of Object.entries(track || {})) {
        const item = document.createElement('button')
        item.textContent = n + ' · ' + label(v)
        item.title = 'Jump to frame ' + n
        item.dataset.frame = n
        item.onclick = handle(() => seek(+n))
        row.append(item)
      }
    }
    for (const item of row.children) item.classList.toggle('active', +item.dataset.frame === frame())
  }
  function setValue(id, v) {
    if (document.activeElement !== el(id)) el(id).value = v
  }
  return () => {
    const s = stage(),
      f = frame(),
      live = takeAt(s, f),
      editable = live === s
    const o = live.optics,
      values = lensAt(o, f)
    el('Live').textContent = editable ? 'Working' : live.name
    el('Program').hidden = editable
    el('Edit').disabled = el('Save').disabled = el('Update').disabled = !editable
    el('RemoveCut').disabled = !Object.hasOwn(s.cuts || {}, f)
    el('Cut').textContent = 'Cut at ' + f
    el('Shelf').hidden = !s.takes?.length
    const list = el('Takes')
    if (list.source !== s.takes) {
      const id = list.value
      list.source = s.takes
      list.replaceChildren(...(s.takes || []).map(t => new Option(t.name, t.id)))
      if (s.takes?.some(t => t.id === id)) list.value = id
      if (!el('Name').value || (id && id !== list.value)) nameChanged()
    }
    marks('Cuts', s.cuts, id => s.takes?.find(t => t.id === id)?.name || 'Working')
    el('Lock').disabled = el('Motion').disabled = el('Pick').disabled = !active()
    el('Release').disabled = !o?.aim
    if (o?.aim) {
      target = { x: o.aim.x, y: o.aim.y }
      setValue('Lift', +(100 * o.aim.lift).toFixed(2))
      const res = aimAt(s, f, baseEyeAt(live, f), o.aim)
      el('Target').textContent = res.warning || 'Following ' + s.cards.find(c => c.uid === o.aim.uid).name
    } else el('Target').textContent = 'Choose a card and a framing point to follow.'
    highlight()
    for (const input of fields) {
      const v = values[input.dataset.lens]
      if (document.activeElement !== input) input.value = typeof v === 'string' ? v : +v.toFixed(3)
    }
    el('Key').textContent = (o?.keys?.[f] ? '−' : '+') + ' Lens key ' + f
    el('Ease').value = values.ease || 'ease'
    marks('Keys', o?.keys, v => +v.focus.toFixed(2) + ' m')
    const hit = o?.shakes?.[f]
    if (hit) {
      setValue('Duration', hit.frames)
      setValue('Strength', hit.pixels)
      setValue('Seed', hit.seed)
    }
    el('Shake').textContent = hit ? 'Update' : 'Add hit'
    el('RemoveShake').hidden = !hit
    marks('Shakes', o?.shakes, v => v.frames + 'f')
    el('Motion').checked = !!active()?.motionBlur
    const n = s.cards.filter(c => c.motionBlur).length
    el('MotionHelp').textContent =
      n +
      ' marked · ' +
      values.shutter.toFixed(0) +
      '° shutter. Only marked cards blur. Drawings stay held.'
  }
}
