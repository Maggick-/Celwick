import {
  lightingProject,
  lightPreset,
  loadLight,
  operation,
  operations,
  removeNode,
  saveLight
} from './light.js'
import { paint } from './render.js'
import { saveFile } from './storage.js'
import { serialize, parseProject } from './model.js'
const markup = `
<div class="heading"><h2>Lighting</h2><span id="lightScope"></span>
<div class="right"><button id="loadLight">Open preset…</button><button id="saveLight">Save preset…</button></div></div>
<div class="lightGrid">
 <div class="lightWork">
   <div class="lightViewport"><canvas id="lightPreview"></canvas><button id="lightCompare">Before</button></div>
   <div class="lightStrip"><strong>Connections</strong><span id="lightCount"></span>
   <div class="right"><select id="nodeType" aria-label="New node type"></select><button id="lightAdd" class="secondary">+ Node</button></div></div>
   <div id="lightDiagram"></div>
 </div>
 <div id="lightSettings">
  <label class="field">Starting look<select id="lightPreset"><option value="custom">Custom</option><option value="edge">Sunlit edge</option><option value="night">Moonlight</option><option value="glow">Lantern glow</option><option value="shadow">Falling shadow</option><option value="key">Matte light</option></select></label>
  <label class="field">Preset name<input id="lightName" type="text" maxlength="60"></label>
  <label class="field">Matte layer<select id="lightMatte"></select></label>
  <section id="lightNode"></section>
  <label class="field">Output<select id="lightOutput"></select></label>
  <p>Choose a node below the preview to edit its inputs. Layer FX filters run after lighting.</p>
 </div>
</div>
<div class="actions"><button id="lightOff">Remove lighting</button><span role="status" id="lightMessage"></span><div class="right"><button id="lightCancel">Cancel</button><button id="lightApply" class="primary">Apply</button></div></div>
<input type="file" hidden id="lightFile" accept=".json">`

function diagram(el, graph, index, select) {
  const positions = []
  const count = graph.nodes.length + 2
  const rows = Math.ceil(count / 5)
  const W = 710,
    H = rows * 76 + 24
  const container = document.createElement('div')
  container.style.cssText = 'height:' + H + 'px;position:relative;min-width:560px'
  el.replaceChildren(container)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H)
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.setAttribute('aria-hidden', 'true')
  container.append(svg)
  const colors = ['#83c7cf', '#c4a3e6']
  const labels = ['Artwork', 'Matte', ...graph.nodes.map(n => operations[n.type][0])]
  for (let i = 0; i < count; i++) {
    const col = Math.floor(i / 5) % 2 ? 4 - (i % 5) : i % 5
    positions.push([col * 142 + 71, Math.floor(i / 5) * 76 + 46])
  }
  for (const [i, node] of graph.nodes.entries()) {
    const [x, y] = positions[i + 2]
    for (const [k, ref] of (operations[node.type][5] ? [node.a, node.b] : [node.a]).entries()) {
      const [a, b] = positions[ref]
      const path = document.createElementNS(svg.namespaceURI, 'path')
      const lift = Math.min(b, y) - 29 - (i % 3) * 6
      const target = x - 12 + 24 * k
      path.setAttribute('d', 'M ' + a + ' ' + (b - 17) + ' V ' + lift + ' H ' + target + ' V ' + (y - 16))
      path.setAttribute('fill', 'none')
      path.setAttribute('stroke', colors[k])
      path.setAttribute('opacity', i === index ? '1' : '0.44')
      path.setAttribute('stroke-width', i === index ? '2.4' : '1.35')
      svg.append(path)
    }
  }
  for (const [id, name] of labels.entries()) {
    const b = document.createElement('button')
    const [x, y] = positions[id]
    b.style.left = (x / W) * 100 + '%'
    b.style.top = y + 'px'
    b.textContent = id < 2 ? name : id - 1 + ' · ' + name
    b.classList.toggle('lightActive', index >= 0 && id === index + 2)
    b.classList.toggle('lightResult', id === graph.output)
    b.disabled = id < 2
    if (id >= 2) {
      b.dataset.node = id - 2
      const op = graph.nodes[id - 2]
      b.title = name + ' ← ' + labels[op.a] + (operations[op.type][5] ? ' + ' + labels[op.b] : '')
      b.onclick = () => select(id - 2)
    }
    container.append(b)
  }
}
export function editLight(p, index, frame, commit) {
  const row = p.layers[index]
  const original = p.fxStacks?.find(s => s.id === row.fxStack)
  const d = document.createElement('dialog')
  d.id = 'lightEditor'
  d.innerHTML = markup
  document.body.append(d)
  const get = id => d.querySelector('#' + id)
  const matte = get('lightMatte'),
    out = get('lightOutput'),
    name = get('lightName'),
    preset = get('lightPreset')
  const canvas = get('lightPreview'),
    ctx = canvas.getContext('2d')
  canvas.width = p.width
  canvas.height = p.height
  const message = text => (get('lightMessage').textContent = text)
  const fail = error => message(error.message)
  const members = original ? p.layers.filter(l => l.fxStack === original.id).length : 1
  get('lightScope').textContent =
    (members > 1 ? original.name + ' · ' + members + ' layers' : row.name) + ' · Frame ' + frame
  matte.add(new Option('Artwork alpha', ''))
  for (const l of p.layers) matte.add(new Option(l.name, l.id))
  matte.value = original?.matte || ''
  for (const [kind, [label]] of Object.entries(operations)) get('nodeType').add(new Option(label, kind))
  let graph = structuredClone(original?.graph || lightPreset()),
    selected = graph.nodes.length - 1,
    compare = false
  preset.value = original?.graph ? 'custom' : 'edge'
  const project = () => lightingProject(p, index, graph, matte.value)
  function preview() {
    try {
      const q = project()
      paint(ctx, compare ? lightingProject(p, index, null) : q, frame)
      message(compare ? 'Lighting bypassed' : '')
    } catch (e) {
      fail(e)
    }
  }
  function dirty() {
    preset.value = 'custom'
    preview()
  }
  function options(select, value, end) {
    select.replaceChildren(new Option('Artwork', '0'), new Option('Matte', '1'))
    for (let n = 0; n < end; n++)
      select.add(new Option(n + 1 + ' · ' + operations[graph.nodes[n].type][0], n + 2))
    select.value = value
  }
  function update() {
    const node = graph.nodes[selected]
    name.value = graph.name
    get('lightCount').textContent = graph.nodes.length + ' / 8'
    get('lightAdd').disabled = graph.nodes.length >= 8
    get('lightOff').disabled = !original?.graph
    options(out, graph.output, graph.nodes.length)
    diagram(get('lightDiagram'), graph, selected, i => {
      selected = i
      update()
    })
    const settings = get('lightNode')
    settings.hidden = !node
    settings.replaceChildren()
    if (node) {
      const [title, prop, min, max, , pair] = operations[node.type]
      settings.innerHTML =
        '<div class="heading"><strong></strong><button id="lightRemove">Remove</button></div>'
      settings.querySelector('strong').textContent = selected + 1 + ' · ' + title
      for (const key of pair ? ['a', 'b'] : ['a']) {
        const label = document.createElement('label')
        label.className = 'field'
        label.textContent = pair ? (key === 'a' ? 'A · Base' : 'B · Input') : 'Input'
        const input = document.createElement('select')
        input.id = 'lightInput' + key
        options(input, node[key], selected)
        input.onchange = () => {
          node[key] = +input.value
          preset.value = 'custom'
          update()
        }
        label.append(input)
        settings.append(label)
      }
      const control = (title, key, min, max) => {
        const label = document.createElement('label')
        label.className = 'lightValue'
        label.textContent = title
        const input = document.createElement('input')
        input.type = key === 'color' ? 'color' : 'number'
        if (key !== 'color') {
          input.min = min
          input.max = max
        }
        input.id = 'light-' + key
        input.value = node[key]
        input.oninput = () => {
          if (input.value && input.validity.valid) {
            node[key] = key === 'color' ? input.value : Math.round(+input.value)
            dirty()
          }
        }
        input.onchange = () => (input.value = node[key])
        label.append(input)
        settings.append(label)
      }
      if (node.type === 'color') control('Color', 'color')
      control(prop, 'value', min, max)
      if (node.type === 'move') control('Vertical', 'dy', -300, 300)
      get('lightRemove').onclick = () => {
        graph = removeNode(graph, selected)
        selected = Math.min(selected, graph.nodes.length - 1)
        preset.value = 'custom'
        update()
      }
    }
    preview()
  }
  name.onchange = () => {
    name.value = graph.name = name.value.trim() || graph.name
  }
  out.onchange = () => {
    graph.output = +out.value
    preset.value = 'custom'
    update()
  }
  matte.onchange = preview
  preset.onchange = () => {
    if (preset.value === 'custom') return
    graph = lightPreset(preset.value)
    selected = graph.nodes.length - 1
    update()
  }
  get('lightCompare').onclick = e => {
    compare = !compare
    e.target.textContent = compare ? 'After' : 'Before'
    preview()
  }
  get('lightAdd').onclick = () => {
    graph.nodes.push(operation(get('nodeType').value, graph.output))
    graph.output = graph.nodes.length + 1
    selected = graph.nodes.length - 1
    preset.value = 'custom'
    update()
  }
  get('loadLight').onclick = () => get('lightFile').click()
  get('lightFile').onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      if (file.size > 16384) throw Error('Choose a preset up to 16 KiB.')
      graph = loadLight(await file.text())
      selected = graph.nodes.length - 1
      preset.value = 'custom'
      update()
    } catch (err) {
      fail(err)
    }
  }
  get('saveLight').onclick = async () => {
    try {
      if (
        await saveFile({
          name: graph.name + '.light.json',
          data: new TextEncoder().encode(saveLight(graph))
        })
      )
        message('Lighting preset saved.')
    } catch (err) {
      fail(err)
    }
  }
  function apply(remove = false) {
    try {
      const next = remove ? lightingProject(p, index, null) : project()
      parseProject(serialize(next))
      d.close()
      commit(next)
    } catch (e) {
      fail(e)
    }
  }
  get('lightOff').onclick = () => apply(true)
  get('lightApply').onclick = () => apply()
  get('lightCancel').onclick = () => d.close()
  d.onclose = () => {
    canvas.width = 0
    d.remove()
  }
  d.showModal()
  update()
}
