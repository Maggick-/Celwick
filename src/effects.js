import { validateLight, runLight } from './light.js'
// Effects operate on an isolated, flattened group at the front member's depth.
const kinds = {
  brightness: ['Brightness', 0, 250, 120, '%'],
  contrast: ['Contrast', 0, 250, 120, '%'],
  saturate: ['Saturation', 0, 300, 50, '%'],
  'hue-rotate': ['Hue', -180, 180, 35, 'deg'],
  blur: ['Soft focus', 0, 40, 4, 'px'],
  shadow: ['Cast shadow', 0, 80, 12, 'px'],
  opacity: ['Opacity', 0, 100, 75, '%']
}
export function validateEffects(p) {
  const stacks = p.fxStacks ?? []
  const check = ok => {
    if (!ok) throw Error('Invalid effect group.')
  }
  check(Array.isArray(stacks) && stacks.length <= 48)
  const ids = new Set()
  for (const s of stacks) {
    check(typeof s?.id === 'string' && s.id.length > 0 && s.id.length <= 80 && !ids.has(s.id))
    ids.add(s.id)
    if (s.graph !== undefined) validateLight(s.graph)
    if (s.matte !== undefined) check(s.graph && p.layers.some(r => r.id === s.matte))
    check(
      typeof s.name === 'string' &&
        s.name.trim() &&
        s.name.length <= 60 &&
        Array.isArray(s.filters) &&
        s.filters.length <= 8
    )
    for (const f of s.filters) {
      check(typeof f?.type === 'string' && Object.hasOwn(kinds, f.type))
      const [, min, max] = kinds[f.type]
      check(Number.isInteger(f.value) && f.value >= min && f.value <= max)
    }
  }
  for (const row of p.layers) check(row.fxStack === undefined || ids.has(row.fxStack))
}

export function renderGroups(g, p, draw, buffer, raw, include) {
  const levels = new Map()
  for (let i = 0; i < p.layers.length; i++) {
    const row = p.layers[i]
    if (row.fxStack && !levels.has(row.fxStack)) levels.set(row.fxStack, i)
  }
  for (let i = p.layers.length - 1; i >= 0; i--) {
    const id = p.layers[i].fxStack
    if (!id) {
      draw(g, i)
      continue
    }
    if (levels.get(id) !== i) continue
    if (!p.layers.some((row, k) => row.fxStack === id && row.visible && (!include || include(row, k))))
      continue
    const group = p.fxStacks.find(s => s.id === id)
    const target = buffer('group', p.width, p.height)
    for (let j = p.layers.length - 1; j >= i; j--) if (p.layers[j].fxStack === id) draw(target, j)
    g.save()
    g.filter =
      group.filters
        .map(({ type, value }) =>
          type === 'shadow'
            ? 'drop-shadow(0 ' + value + 'px ' + Math.ceil(value / 2) + 'px #12182f99)'
            : type + '(' + value + kinds[type][4] + ')'
        )
        .join(' ') || 'none'
    let image = target.canvas
    if (group.graph) {
      let matte = null
      if (group.matte) {
        const tmp = buffer('lightMatte', p.width, p.height)
        raw(
          tmp,
          p.layers.findIndex(r => r.id === group.matte)
        )
        matte = tmp.canvas
      }
      image = runLight(group.graph, image, matte, buffer)
    }
    g.drawImage(image, 0, 0)
    g.restore()
  }
}
export function effectEditor(project, index, commit) {
  const dlg = document.createElement('dialog')
  dlg.id = 'groupFx'
  document.body.append(dlg)
  const row = project.layers[index]
  const stacks = structuredClone(project.fxStacks || [])
  let current = stacks.find(s => s.id === row.fxStack)
  dlg.innerHTML =
    '<div class="heading"><h2>Effect groups</h2><button id="fxClose">Close</button></div><div class="fxLine"><select aria-label="Effect group"></select><button id="fxAdd" class="secondary">New group</button></div><p id="fxInfo"></p><section><label class="field">Group name<input type="text" maxlength="60"></label><div id="fxList"></div><div class="fxLine"><select aria-label="Effect type"></select><button id="addFilter" class="secondary">Add effect</button></div><p>Layers in this group are flattened at the front member’s position. Effects run from top to bottom.</p></section><div class="actions"><button id="fxDrop">Delete group</button><button id="fxApply" class="primary">Apply</button></div>'
  const get = s => dlg.querySelector(s)
  const [select, types] = dlg.querySelectorAll('select')
  for (const [k, [n]] of Object.entries(kinds)) types.add(new Option(n, k))
  const name = get('input')
  function update() {
    select.replaceChildren(new Option('No group', ''))
    for (const s of stacks) select.add(new Option(s.name, s.id))
    select.value = current?.id || ''
    get('section').hidden = get('#fxDrop').hidden = !current
    get('#fxAdd').disabled = stacks.length >= 48
    const others = project.layers.filter(l => current && l.fxStack === current.id && l !== row)
    get('#fxInfo').textContent =
      'Layer · ' +
      row.name +
      (others.length ? '   /   Shared with ' + others.map(l => l.name).join(', ') : '')
    if (!current) return
    name.value = current.name
    get('#addFilter').disabled = current.filters.length >= 8
    const list = get('#fxList')
    list.replaceChildren()
    current.filters.forEach((f, i) => {
      const [title, min, max, , unit] = kinds[f.type]
      const div = document.createElement('div')
      div.className = 'fxLine'
      div.innerHTML =
        '<span></span><input type="number"><small></small><button aria-label="Move effect up">↑</button><button aria-label="Remove effect">×</button>'
      div.firstChild.textContent = title
      div.querySelector('small').textContent = unit
      const input = div.querySelector('input')
      Object.assign(input, { min, max, value: f.value })
      input.setAttribute('aria-label', title)
      input.onchange = () =>
        (input.value = f.value = Math.round(Math.min(max, Math.max(min, +input.value))))
      const [up, remove] = div.querySelectorAll('button')
      up.disabled = !i
      up.onclick = () => {
        current.filters.splice(i - 1, 0, ...current.filters.splice(i, 1))
        update()
      }
      remove.onclick = () => {
        current.filters.splice(i, 1)
        update()
      }
      list.append(div)
    })
  }
  name.onchange = () => {
    name.value = current.name = name.value.trim() || current.name
    select.selectedOptions[0].textContent = current.name
  }
  select.onchange = () => {
    current = stacks.find(s => s.id === select.value)
    update()
  }
  get('#fxAdd').onclick = () => {
    current = { id: crypto.randomUUID(), name: 'Effect group ' + (stacks.length + 1), filters: [] }
    stacks.push(current)
    update()
    name.select()
  }
  get('#addFilter').onclick = () => {
    current.filters.push({ type: types.value, value: kinds[types.value][3] })
    update()
  }
  get('#fxDrop').onclick = () => {
    stacks.splice(stacks.indexOf(current), 1)
    current = null
    update()
  }
  get('#fxClose').onclick = () => dlg.close()
  get('#fxApply').onclick = () => {
    const layers = project.layers.map(l => {
      const fxStack = l === row ? current?.id : l.fxStack
      if (fxStack && stacks.some(s => s.id === fxStack)) return { ...l, fxStack }
      const next = { ...l }
      delete next.fxStack
      return next
    })
    dlg.close()
    commit({ ...project, layers, fxStacks: stacks })
  }
  dlg.onclose = () => dlg.remove()
  update()
  dlg.showModal()
}
