import { cleanStage, newCard } from './cards.js'
import { worldCard, groupAt, snapCard, regroup, numbered, alphaReport, sequencePicture } from './sets18.js'
import { anchorProblems } from './card-track.js'
import { cardPass } from './render.js'
import { readPlate } from './card-import.js'

const html = `
<div id="s18Current">
 <h3 id="s18Name"></h3>
 <p id="s18Location"></p>
 <p id="s18Alerts" role="status"></p>
 <label>Group<select id="s18Group"></select></label>
 <div class="csRow"><button id="s18NewGroup" class="secondary">+ Group at card</button><button id="s18Break">Dissolve</button></div>
 <div id="s18GroupPanel">
   <label>Group name<input id="s18GroupName" maxlength="80"></label>
   <details><summary id="s18Count">Members</summary><div id="s18Members"></div></details>
   <div class="csPair">
    <label>Pivot X<input type="number" step=".01" id="s18PivotX"></label><label>Pivot Z<input type="number" step=".01" id="s18PivotZ"></label>
    <label>Move X<input type="number" step=".01" id="s18x"></label><label>Move Z<input type="number" step=".01" id="s18z"></label>
    <label>Lift Y<input type="number" step=".01" id="s18y"></label><label>Turn °<input type="number" step="1" id="s18yaw"></label>
   </div>
   <div class="csPair"><button id="s18Key" class="secondary">+ Key</button>
   <select aria-label="Group interpolation" id="s18Ease"><option value="ease">Ease</option><option value="linear">Linear</option><option value="hold">Hold</option></select></div>
 </div>
 <hr>
 <h3>Floor and shelf contact</h3>
 <label>Snap bottom edge to<select id="s18Contact"></select></label>
 <div class="csRow"><button id="s18NewLine" class="secondary">+ Mark height</button><button id="s18DeleteLine">Remove</button></div>
 <div id="s18ContactPanel">
   <label>Surface name<input id="s18LineName" maxlength="80"></label>
   <div class="csPair">
    <label>Height · m<input id="s18Height" type="number" step=".01"></label>
    <label>Slope · %<input id="s18Slope" type="number" step="1"></label>
    <label>Along<select id="s18Axis"><option value="x">X · across</option><option value="z">Z · away</option></select></label>
    <label>Origin · m<input id="s18Origin" type="number" step=".01"></label>
   </div>
   <div class="csRow"><button id="s18DropGroup">Snap whole group</button></div>
 </div>
 <hr>
 <h3>Shared set</h3>
 <input id="s18Title" aria-label="Shared set name" placeholder="Location name…" maxlength="80">
 <div class="csRow"><button id="s18Share" class="secondary">Create link</button><button id="s18Detach">Detach</button></div>
 <div id="s18Shared">
   <label class="inline"><input id="s18Local" type="checkbox">Keep this card local</label>
   <p>Save this set, open it in other shots, then choose Sets in Sequence to preview a revision.</p>
 </div>
 <hr>
</div>
<h3>Numbered pictures</h3>
<div class="csPair">
 <label>Hold · frames<input id="s18Step" type="number" min="1" max="48" step="1" value="2"></label>
 <label>Gaps<select id="s18Gap"><option value="hold">Hold</option><option value="blank">Blank</option></select></label>
</div>
<label class="inline"><input type="checkbox" id="s18Loop" checked>Loop after last picture</label>
<input id="s18Files" type="file" accept=".png,.jpg,.jpeg,.webp" multiple hidden>
<div class="csRow"><button class="secondary" id="s18Add">+ Sequence…</button><button id="s18Swap">On card…</button></div>
<div id="s18Sequence"><p id="s18Timing"></p><div class="csRow"><button id="s18Retime">Retime</button><button id="s18Still">Use still</button></div></div>
<div id="s18AuditPanel">
 <hr>
 <h3>Coverage and seams</h3>
 <label>Alpha pass<select id="s18Pass"><option value="back">Behind cels</option><option value="front">In front of cels</option></select></label>
 <div class="csRow"><button class="secondary" id="s18Check">This frame</button><button class="secondary" id="s18Scan">Scan move</button></div>
 <p id="s18Report" role="status"></p>
 <div class="csRow"><button id="s18Go" hidden>First gap</button></div>
</div>`

async function scan(ctx, all, front) {
  // Ignore cels and their branch masks so foreground and background stay
  // independent, including when the current scene uses per-actor depth.
  const p = { ...ctx.p, layers: [], stage: { ...ctx.stage(), enabled: true } }
  const { width, height } = p
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const g = canvas.getContext('2d', { willReadFrequently: true })
  let first,
    affected = 0,
    margin = 0,
    holes = 0,
    largest = 0
  const start = all ? 1 : ctx.frame(),
    end = all ? p.length : start
  const progress = document.createElement('dialog')
  progress.innerHTML =
    '<h2>Checking card coverage</h2><p></p><progress></progress><div class="actions"><button>Stop scan</button></div>'
  document.body.append(progress)
  let cancelled = false
  progress.querySelector('button').onclick = () => {
    cancelled = true
  }
  progress.oncancel = e => {
    e.preventDefault()
    cancelled = true
  }
  if (all) progress.showModal()
  try {
    for (let f = start; f <= end; f++) {
      if (cancelled) throw Error('Coverage scan stopped.')
      g.clearRect(0, 0, width, height)
      cardPass(g, p, f, front)
      const result = alphaReport(g.getImageData(0, 0, width, height).data, width, height)
      if (result.first) {
        first ??= { frame: f, point: result.first }
        margin = Math.max(margin, result.margin)
        holes = Math.max(holes, result.holes)
        largest = Math.max(largest, result.edge + result.holes)
        affected++
      }
      if (all) {
        progress.querySelector('p').textContent = 'Frame ' + f + ' of ' + end
        progress.querySelector('progress').value = f / end
        await new Promise(done => requestAnimationFrame(done))
      }
    }
  } finally {
    canvas.width = 0
    progress.close()
    progress.remove()
  }
  const pass = front ? 'Foreground' : 'Background'
  if (!first)
    return {
      text: pass + ' fully covered at α ≥ 254 on ' + (all ? end + ' frames' : 'frame ' + start) + '.'
    }
  const crop =
    2 * margin >= Math.min(width, height) ? 'No safe crop.' : 'Edge crop ' + margin + ' px on all sides.'
  return {
    frame: first.frame,
    text:
      pass +
      ' · ' +
      affected +
      ' / ' +
      (end - start + 1) +
      ' frames below α 254. First on ' +
      first.frame +
      ' at (' +
      first.point.join(', ') +
      '). Up to ' +
      largest +
      ' transparent pixels, including up to ' +
      holes +
      ' interior pixels. ' +
      crop +
      (front ? ' Foreground gaps may be intentional.' : '')
  }
}

export function setupSets(ctx) {
  const { root, p, stage, frame, active, index, set, patch, install, msg, handle, run, seek } = ctx
  root.innerHTML = html
  const el = name => root.querySelector('#s18' + name)
  const on = (name, fn) => {
    el(name).onclick = handle(fn)
  }
  const change = (name, fn) => {
    el(name).onchange = handle(e => fn(e.target.value))
  }
  const show = (name, bool) => {
    el(name).hidden = !bool
  }
  const fill = (name, value) => {
    if (document.activeElement !== el(name))
      el(name).value = typeof value === 'number' ? +value.toFixed(5) : value
  }
  const numeric = (name, fn) =>
    change(name, value => {
      if (!value.trim()) throw Error('Enter a value.')
      fn(Number(value))
    })
  const group = () => stage().groups?.find(g => g.id === active()?.group)
  const surface = () => stage().contacts?.find(g => g.id === active()?.snap)
  function applyCard(fn) {
    const s = stage()
    set({ ...s, cards: s.cards.map((c, i) => (i === index() ? fn(c) : c)) })
  }
  function editGroup(changes) {
    const s = stage(),
      g = group()
    set({ ...s, groups: s.groups.map(row => (row.id === g.id ? { ...row, ...changes } : row)) })
  }
  function editLine(changes) {
    const s = stage(),
      line = surface()
    set({ ...s, contacts: s.contacts.map(row => (row.id === line.id ? { ...row, ...changes } : row)) })
  }
  on('NewGroup', () => {
    const s = stage(),
      c = worldCard(s, active(), frame())
    const row = {
      id: crypto.randomUUID(),
      name: (c.name + ' group').slice(0, 80),
      pivot: { x: c.x, z: c.z },
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      keys: {}
    }
    const next = { ...s, groups: [...(s.groups || []), row] }
    set({
      ...next,
      cards: next.cards.map((c, i) => (i === index() ? regroup(next, c, frame(), row.id) : c))
    })
    msg('Choose members below or assign the group from each card. Add a group key before animating.')
  })
  on('Break', () => {
    const s = stage(),
      g = group()
    set({
      ...s,
      groups: s.groups.filter(r => r.id !== g.id),
      cards: s.cards.map(c => (c.group === g.id ? regroup(s, c, frame()) : c))
    })
    msg('Group dissolved at the current pose. Member keys remain editable.')
  })
  change('Group', id => applyCard(c => regroup(stage(), c, frame(), id || undefined)))
  change('GroupName', v => editGroup({ name: v.trim() }))
  for (const axis of ['x', 'z'])
    numeric('Pivot' + axis.toUpperCase(), v => editGroup({ pivot: { ...group().pivot, [axis]: v } }))
  function keyGroup(patch, toggle = false) {
    const g = group(),
      f = frame(),
      keys = { ...g.keys }
    const { x, y, z, yaw } = groupAt(g, f)
    if (toggle && keys[f]) delete keys[f]
    else keys[f] = { x, y, z, yaw, ease: el('Ease').value, ...patch }
    editGroup(Object.keys(keys).length ? { keys } : { x, y, z, yaw, keys })
  }
  for (const k of ['x', 'y', 'z', 'yaw'])
    numeric(k, value => {
      if (Object.keys(group().keys).length) keyGroup({ [k]: value })
      else editGroup({ [k]: value })
    })
  change('Ease', ease => keyGroup({ ease }))
  on('Key', () => keyGroup({}, true))
  on('NewLine', () => {
    const s = stage(),
      c = worldCard(s, active(), frame()),
      lines = s.contacts || []
    const line = {
      id: crypto.randomUUID(),
      name: 'Shelf ' + (lines.length + 1),
      y: c.y,
      axis: 'x',
      origin: c.x,
      slope: 0
    }
    set({
      ...s,
      contacts: [...lines, line],
      cards: s.cards.map((c, i) => (i === index() ? { ...c, snap: line.id } : c))
    })
    msg(
      'This bottom edge is anchored. Assign the same surface to other cards. Release a snap to edit height independently.'
    )
  })
  on('DeleteLine', () => {
    const s = stage(),
      id = surface().id
    set({
      ...s,
      contacts: s.contacts.filter(row => row.id !== id),
      cards: s.cards.map(c => (c.snap === id ? snapCard(s, c, frame()) : c))
    })
  })
  change('Contact', id => applyCard(c => snapCard(stage(), c, frame(), id || undefined)))
  change('LineName', v => editLine({ name: v.trim() }))
  numeric('Height', y => editLine({ y }))
  numeric('Slope', v => editLine({ slope: v / 100 }))
  numeric('Origin', origin => editLine({ origin }))
  change('Axis', axis => editLine({ axis }))
  on('DropGroup', () => {
    const s = stage(),
      id = group().id,
      snap = surface().id
    set({ ...s, cards: s.cards.map(c => (c.group === id ? { ...c, snap } : c)) })
  })
  on('Share', () => {
    const s = stage()
    const name = el('Title').value.trim()
    if (!name) throw Error('Give the shared set a location name.')
    set({ ...s, shared: { id: s.shared?.id ?? crypto.randomUUID(), name } })
    msg('Set linked. Save it and open the saved copy in your other scenes.')
  })
  on('Detach', () => {
    const { shared, ...s } = stage()
    set({ ...s, cards: s.cards.map(({ local, ...c }) => c) })
  })
  change('Local', () => patch({ local: el('Local').checked }))

  const timing = () => {
    const step = el('Step').valueAsNumber
    if (!Number.isInteger(step) || step < 1 || step > 48) throw Error('Hold a picture for 1–48 frames.')
    return { step, sequenceOnce: !el('Loop').checked }
  }
  on('Retime', () => patch(timing()))
  on('Still', () => {
    const s = stage(),
      img = sequencePicture(active(), frame())
    if (img === null) throw Error('This exposure is blank. Scrub to a picture before making a still.')
    const cards = s.cards.map((card, i) => {
      if (i !== index()) return card
      const { sequence, sequenceOnce, ...base } = card
      return { ...base, img, frames: 1 }
    })
    set(cleanStage({ ...s, cards }))
  })
  let replace = false
  on('Add', () => {
    replace = false
    el('Files').click()
  })
  on('Swap', () => {
    replace = true
    el('Files').click()
  })
  el('Files').onchange = handle(async e => {
    const files = [...e.target.files]
    e.target.value = ''
    if (!files.length) return
    const gap = el('Gap').value
    const plan = numbered(files, gap)
    const settings = timing()
    await run(async () => {
      const s = stage(),
        images = [...s.images],
        loaded = new Map()
      let width,
        height,
        pixels = 0,
        bytes = 0
      for (const file of files) {
        const plate = await readPlate(file)
        width ??= plate.width
        height ??= plate.height
        if (width !== plate.width || height !== plate.height)
          throw Error('All sequence frames must have the same dimensions.')
        pixels += width * height
        bytes += plate.data.length
        if (pixels > 48e6 || bytes > 32 * 1024 * 1024)
          throw Error('Reduce the sequence below 48 megapixels and 32 MiB embedded.')
        const existing = images.indexOf(plate.data)
        loaded.set(file, existing === -1 ? images.push(plate.data) - 1 : existing)
      }
      const sequence = plan.order.map(file => (file === null ? null : loaded.get(file)))
      const cards = [...s.cards],
        i = replace ? index() : cards.length
      const source = replace
        ? active()
        : newCard(plan.base, sequence[0], { uid: crypto.randomUUID(), h: 1.4, w: (1.4 * width) / height })
      cards[i] = { ...source, ...settings, sequence, frames: 1, img: sequence[0] }
      await install(cleanStage({ ...s, cards, images }), i)
      const gaps = plan.missing.length
        ? ' · Missing ' +
          plan.missing.slice(0, 8).join(', ') +
          (plan.missing.length > 8 ? '…' : '') +
          ' → ' +
          gap
        : ' · No gaps'
      msg('Sequence ' + plan.start + '–' + plan.end + gaps + '.')
    })
  })
  function clearReport() {
    el('Report').textContent = ''
    show('Go', false)
  }
  change('Pass', clearReport)
  for (const key of ['Check', 'Scan'])
    on(key, () =>
      run(async () => {
        clearReport()
        const result = await scan(ctx, key === 'Scan', el('Pass').value === 'front')
        el('Report').textContent = result.text
        show('Go', !!result.frame)
        if (result.frame) on('Go', () => seek(result.frame))
      })
    )

  const options = (name, items, id, empty) => {
    const menu = el(name)
    menu.replaceChildren(new Option(empty, ''), ...(items || []).map(row => new Option(row.name, row.id)))
    menu.value = id || ''
  }
  let priorStage, priorCard
  return () => {
    const s = stage(),
      c = active(),
      f = frame(),
      g = group(),
      line = surface()
    if (s !== priorStage || c !== priorCard) {
      if (s !== priorStage) clearReport()
      show('Current', !!c)
      show('AuditPanel', !!c)
      show('Swap', !!c)
      show('Sequence', !!c?.sequence)
      if (c?.sequence) {
        fill('Step', c.step)
        el('Loop').checked = !c.sequenceOnce
        el('Timing').textContent =
          c.sequence.length +
          ' pictures · ' +
          ((c.sequence.length * c.step) / p.fps).toFixed(2) +
          ' s at ' +
          p.fps +
          ' fps'
      }
      if (c) {
        el('Name').textContent = c.name
        options('Group', s.groups, c.group, 'Independent')
        show('Break', !!g)
        show('GroupPanel', !!g)
        if (g) {
          fill('GroupName', g.name)
          for (const k of ['x', 'z']) fill('Pivot' + k.toUpperCase(), g.pivot[k])
          el('Count').textContent = 'Members · ' + s.cards.filter(c => c.group === g.id).length
          const names = s.cards.map((item, i) => {
            const label = document.createElement('label'),
              check = document.createElement('input')
            check.type = 'checkbox'
            check.checked = item.group === g.id
            check.disabled = item === c
            check.onchange = handle(() => {
              const next = s.cards.map((card, j) =>
                j === i ? regroup(s, card, frame(), check.checked ? g.id : undefined) : card
              )
              set({ ...s, cards: next })
            })
            label.className = 'inline'
            label.append(check, item.name)
            return label
          })
          const list = el('Members'),
            offset = list.scrollTop
          list.replaceChildren(...names)
          list.scrollTop = offset
        }
        options('Contact', s.contacts, c.snap, 'Free height')
        show('DeleteLine', !!line)
        show('ContactPanel', !!line)
        show('DropGroup', !!g)
        if (line) {
          fill('LineName', line.name)
          fill('Height', line.y)
          fill('Slope', line.slope * 100)
          fill('Origin', line.origin)
          fill('Axis', line.axis)
        }
        show('Detach', !!s.shared)
        show('Shared', !!s.shared)
        el('Share').textContent = s.shared ? 'Rename' : 'Create link'
        fill('Title', s.shared?.name ?? '')
        el('Local').checked = !!c.local
      }
      priorStage = s
      priorCard = c
    }
    if (!c) return
    el('Alerts').textContent = anchorProblems({ ...p, stage: s }, f).join(' ')
    const point = worldCard(s, c, f)
    el('Location').textContent =
      ['x', 'y', 'z'].map(k => k.toUpperCase() + ' ' + point[k].toFixed(2)).join('  ·  ') + ' m'
    if (g) {
      const sample = groupAt(g, f)
      for (const k of ['x', 'y', 'z', 'yaw']) fill(k, sample[k])
      fill('Ease', sample.ease || 'ease')
      el('Key').textContent = (g.keys[f] ? '− Key ' : '+ Key ') + f
    }
  }
}
