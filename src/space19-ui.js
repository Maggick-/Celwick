import { branchAt, GRID, scalarAt, uncovered } from './space19.js'
import { eyeAt, projectPoint, surfaces, worldCard } from './cards.js'
import { readPlate } from './card-import.js'
import { cameraMatrix } from './drawing.js'

const html = `
<h3>Character planes</h3>
<label>Layer or rig root<select id="spLayer"></select></label>
<div class="csPair">
<label>Depth · m<input type="number" id="spZ" min="0.1" max="200" step="0.05"></label>
<button id="spZKey" class="secondary">+ Depth key</button>
</div>
<label>Hold behind<select id="spMask"></select></label>
<div class="csRow"><button id="spClear">Inherit from parent</button></div>
<p id="spDesc"></p>
<hr>
<div id="spCard">
<h3 id="spName"></h3>
<label class="inline"><input id="spMatte" type="checkbox">Holdout only · hide artwork</label>
<details open><summary>Painted relief</summary>
<div class="csRow"><button id="spMap" class="secondary">Depth map…</button><button id="spFlatten">Remove</button></div>
<input type="file" id="spFile" hidden accept=".png,.jpg,.jpeg,.webp">
<label>White displacement · m<input type="number" id="spDepth" min="-2" max="2" step="0.01"></label>
<p>Black stays in place. White moves toward the face normal. Negative values carve inward.</p>
</details>
<details open><summary>Camera projection</summary>
<div class="csRow"><button id="spProject" class="secondary">Pin view</button><button id="spFree">Unpin</button></div>
<label class="inline"><input id="spWarn" type="checkbox">Show unpainted areas</label>
<p>Pin a full-frame painting to this surface from the current stage camera. Repeat on adjoining walls.</p>
</details>
<details open><summary>Hinged box lid</summary>
<div class="csRow"><button class="secondary" id="spHinge">Fit lid</button><button id="spKey">+ Lid key</button></div>
<div class="csPair">
<label>Open °<input type="number" id="spAngle" min="0" max="160" step="1"></label>
<label>Overhang · m<input type="number" id="spLip" min="0" max="2" step="0.01"></label>
</div></details>
<details open><summary>Light spill</summary>
<div class="csRow"><button id="spGlow" class="secondary">Add light pool</button></div>
<div class="csPair" id="spLight">
<label>Tint<input type="color" id="spTint"></label>
<label>Radius · m<input type="number" id="spRadius" min="0.01" max="50" step="0.05"></label>
<label>Power %<input type="number" id="spPower" min="0" max="300"></label>
<label>Floor Y · m<input type="number" id="spFloor" min="-250" max="250" step="0.01"></label>
</div>
<p>Position follows the card. Key Glow in Edit to animate the light.</p>
</details></div>`

async function depthMap(file) {
  const { data } = await readPlate(file)
  const img = new Image()
  img.src = data
  await img.decode()
  const edge = GRID + 1
  const g = Object.assign(document.createElement('canvas'), { width: edge, height: edge }).getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, edge, edge)
  const pix = g.getImageData(0, 0, edge, edge).data
  return Array.from({ length: edge * edge }, (_, n) => {
    const i = n * 4
    return Math.round(((0.2126 * pix[i] + 0.7152 * pix[i + 1] + 0.0722 * pix[i + 2]) * pix[i + 3]) / 255)
  })
}

function markGaps(shot, p, c, f) {
  const eye = eyeAt(p.stage, f),
    surface = surfaces(c, eye, f).find(a => a.mode === 'main')
  if (!surface) return
  const g = shot.getContext('2d')
  g.save()
  g.transform(...cameraMatrix({ ...p, stage: null }, f))
  g.fillStyle = '#ff377d99'
  g.beginPath()
  for (const polygon of uncovered(surface)) {
    const pts = polygon.map(pt => projectPoint(pt, eye, p.width, p.height))
    if (pts.some(pt => !pt)) continue
    g.moveTo(...pts[0].slice(0, 2))
    for (const pt of pts.slice(1)) g.lineTo(pt[0], pt[1])
    g.closePath()
  }
  g.fill()
  g.restore()
}

function scalarUpdate(obj, key, f, value, toggle = false) {
  const keys = { ...obj?.keys }
  if (toggle && f in keys) delete keys[f]
  else if (toggle || Object.keys(keys).length) keys[f] = value
  return { ...obj, [key]: value, keys }
}

export function setupSpace({
  root,
  p,
  stage,
  active,
  set,
  patch,
  frame,
  handle,
  run,
  draw,
  msg,
  preview,
  dlg
}) {
  root.innerHTML = html
  const el = name => root.querySelector('#sp' + name)
  const on = (name, fn) => (el(name).onclick = handle(fn))
  const change = (name, fn) => (el(name).onchange = handle(() => fn(el(name).value)))
  function field(name, fn) {
    change(name, v => {
      const a = el(name)
      if (!v || +v < +a.min || +v > +a.max)
        throw Error('Enter a value from ' + a.min + ' to ' + a.max + '.')
      return fn(+v)
    })
  }
  const selector = el('Layer')
  for (const row of p.layers) selector.add(new Option(row.name, row.id))
  const rule = () => stage().branches?.find(b => b.layer === selector.value)
  function replace(value) {
    const branches = (stage().branches || []).filter(
      b => b.layer !== selector.value && p.layers.some(r => r.id === b.layer)
    )
    if (value && (value.z !== undefined || value.holdout !== undefined))
      branches.push({ ...value, layer: selector.value })
    set({ ...stage(), branches })
  }
  change('Layer', draw)
  change('Mask', uid => replace({ ...rule(), holdout: uid === '@clear' ? false : uid || undefined }))
  on('Clear', () => replace())
  field('Z', z => replace(scalarUpdate(rule(), 'z', frame(), z)))
  on('ZKey', () => replace(scalarUpdate(rule(), 'z', frame(), +el('Z').value, true)))
  change('Matte', () => patch({ matteOnly: el('Matte').checked }))
  on('Map', () => el('File').click())
  el('File').onchange = handle(async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    await run(async () => {
      const values = await depthMap(file)
      patch({ relief: { values, amount: active().relief?.amount ?? 0.12 } })
      msg('Depth map sampled on a 17 × 17 grid. Use a side move to inspect the edges.')
    })
  })
  field('Depth', amount => patch({ relief: { ...active().relief, amount } }))
  on('Flatten', () => patch({ relief: undefined }))
  on('Project', () => {
    const { x, y, z, yaw, pitch, fov } = eyeAt(stage(), frame())
    patch({ projector: { aspect: p.width / p.height, eye: { x, y, z, yaw, pitch, fov } } })
    msg('Painting pinned from frame ' + frame() + '. Scrub with Show unpainted areas to check coverage.')
  })
  on('Free', () => patch({ projector: undefined }))
  change('Warn', draw)
  on('Hinge', () =>
    patch(
      active().hinge && active().kind === 'box'
        ? { hinge: undefined }
        : { kind: 'box', hinge: active().hinge ?? { angle: 0, lip: 0.02 } }
    )
  )
  field('Angle', v => patch({ hinge: scalarUpdate(active().hinge, 'angle', frame(), v) }))
  field('Lip', lip => patch({ hinge: { ...active().hinge, lip } }))
  on('Key', () =>
    patch({ hinge: scalarUpdate(active().hinge, 'angle', frame(), +el('Angle').value, true) })
  )
  on('Glow', () =>
    patch({ spill: active().spill ? undefined : { color: '#ffb466', radius: 1.5, power: 60, floor: 0 } })
  )
  const spill = values => patch({ spill: { ...active().spill, ...values } })
  change('Tint', color => spill({ color }))
  field('Radius', radius => spill({ radius }))
  field('Power', power => spill({ power }))
  field('Floor', floor => spill({ floor }))
  let prior
  function show(name, value) {
    const control = el(name)
    if (document.activeElement !== control)
      control.value = typeof value === 'number' ? +value.toFixed(4) : value
  }
  return () => {
    const s = stage(),
      f = frame(),
      c = active(),
      b = rule(),
      mask = el('Mask')
    if (s.cards !== prior || mask.dataset.layer !== selector.value) {
      mask.replaceChildren(new Option('Inherit holdout', ''))
      for (const card of s.cards) mask.add(new Option(card.name, card.uid))
      mask.add(new Option('Ignore parent holdout', '@clear'))
      if (b?.holdout && !s.cards.some(v => v.uid === b.holdout))
        mask.add(new Option('Missing card', b.holdout))
      mask.dataset.layer = selector.value
      prior = s.cards
    }
    const depth = branchAt({ ...p, stage: { ...s, enabled: true } }, selector.selectedIndex, f)?.z
    mask.value = b?.holdout === false ? '@clear' : b?.holdout || ''
    show('Z', depth ?? s.actorZ)
    el('Clear').disabled = !b
    el('ZKey').textContent = (b?.keys?.[f] ? '−' : '+') + ' Key ' + f
    el('Desc').textContent =
      b?.holdout && !s.cards.some(v => v.uid === b.holdout)
        ? 'Missing holdout. Select another card or clear it.'
        : depth !== undefined
          ? 'Nearer cards cover this branch. Children inherit the plane.'
          : 'Set a depth to pass behind nearer cards. A holdout always covers this branch.'
    el('Card').hidden = !c
    if (!c) return
    el('Name').textContent = c.name
    el('Matte').checked = !!c.matteOnly
    el('Depth').disabled = el('Flatten').disabled = !c.relief
    show('Depth', c.relief?.amount ?? 0)
    el('Free').disabled = el('Warn').disabled = !c.projector
    el('Project').textContent = c.projector ? 'Repin view' : 'Pin view'
    if (c.projector && el('Warn').checked)
      markGaps(dlg.querySelector('#csShot'), preview(), worldCard(s, c, f), f)
    const hinge = c.kind === 'box' && c.hinge
    el('Key').disabled = el('Lip').disabled = el('Angle').disabled = !hinge
    el('Hinge').textContent = hinge ? 'Remove lid' : 'Fit lid'
    el('Key').textContent = (hinge?.keys?.[f] ? '−' : '+') + ' Lid key ' + f
    show('Angle', hinge ? scalarAt(hinge.angle, hinge.keys, f) : 0)
    show('Lip', hinge?.lip ?? 0)
    el('Glow').textContent = c.spill ? 'Remove light pool' : 'Add light pool'
    el('Light').hidden = !c.spill
    if (c.spill) {
      show('Tint', c.spill.color)
      show('Radius', c.spill.radius)
      show('Power', c.spill.power)
      show('Floor', c.spill.floor)
    }
  }
}
