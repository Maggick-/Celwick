// Reference 0 is the flattened artwork. Reference 1 is a raw layer alpha
// input, falling back to the artwork. Numbered operations may only connect
// to earlier outputs. This order is also the evaluation and storage order.
export const operations = {
  color: ['Solid color', 'Opacity', 0, 100, 85],
  gain: ['Exposure', 'Brightness', 0, 300, 130],
  blur: ['Blur', 'Radius', 0, 60, 8],
  move: ['Displace', 'Horizontal', -300, 300, 12],
  mask: ['Inside matte', 'Strength', 0, 100, 100, true],
  cut: ['Outside matte', 'Strength', 0, 100, 100, true],
  over: ['Over', 'Mix', 0, 100, 100, true],
  screen: ['Screen', 'Mix', 0, 100, 70, true],
  multiply: ['Multiply', 'Mix', 0, 100, 70, true],
  add: ['Add', 'Mix', 0, 100, 50, true]
}
export function operation(type, a = 0, b = 1) {
  const spec = operations[type]
  return {
    type,
    a,
    value: spec[4],
    ...(spec[5] && { b }),
    ...(type === 'move' && { dy: 6 }),
    ...(type === 'color' && { color: '#ffca72' })
  }
}
export function lightPreset(key = 'edge') {
  const color = (a, color, value = 100) => ({ type: 'color', a, color, value })
  const move = (a, value, dy) => ({ type: 'move', a, value, dy })
  const mix = (type, a, b, value = 100) => ({ type, a, b, value })
  const blur = (a, value) => ({ type: 'blur', a, value })
  const recipes = {
    edge: [
      'Sunlit edge',
      [move(1, 13, 10), mix('cut', 0, 2), color(3, '#ffc34f'), mix('screen', 0, 4, 95)]
    ],
    glow: [
      'Lantern glow',
      [
        color(1, '#ff8b44', 90),
        blur(2, 24),
        mix('screen', 0, 3, 80),
        color(1, '#fff0ae'),
        mix('add', 4, 5, 25)
      ]
    ],
    shadow: ['Falling shadow', [color(1, '#182242', 88), move(2, 16, 24), blur(3, 14), mix('over', 4, 0)]],
    night: [
      'Moonlight',
      [
        color(0, '#4866c5'),
        mix('multiply', 0, 2, 74),
        move(1, -15, 10),
        mix('cut', 0, 4),
        color(5, '#98f3ff'),
        mix('screen', 3, 6, 93)
      ]
    ],
    key: ['Matte light', [color(0, '#ffda81'), mix('mask', 2, 1), mix('screen', 0, 3, 80)]]
  }
  const [name, nodes] = recipes[key]
  return { name, nodes, output: nodes.length + 1 }
}
export function validateLight(graph) {
  const check = ok => {
    if (!ok) throw Error('Invalid lighting graph. Connect each input to an earlier node.')
  }
  const integer = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi
  check(typeof graph?.name === 'string' && graph.name.trim() && graph.name.length <= 60)
  check(
    Array.isArray(graph.nodes) &&
      graph.nodes.length <= 8 &&
      integer(graph.output, 0, graph.nodes.length + 1)
  )
  for (const [i, n] of graph.nodes.entries()) {
    check(typeof n?.type === 'string' && Object.hasOwn(operations, n.type))
    const spec = operations[n.type]
    check(integer(n.value, spec[2], spec[3]) && integer(n.a, 0, i + 1))
    if (spec[5]) check(integer(n.b, 0, i + 1))
    if (!spec[5]) check(n.b === undefined)
    if (n.type === 'move') check(integer(n.dy, -300, 300))
    if (n.type === 'color') check(typeof n.color === 'string' && /^#[0-9a-f]{6}$/i.test(n.color))
  }
  return graph
}
export function removeNode(graph, index) {
  const id = index + 2
  const fallback = graph.nodes[index].a
  const change = ref => (ref === id ? fallback : ref > id ? ref - 1 : ref)
  return {
    ...graph,
    output: change(graph.output),
    nodes: graph.nodes
      .filter((_, n) => n !== index)
      .map(n => ({
        ...n,
        a: change(n.a),
        ...(operations[n.type][5] && { b: change(n.b) })
      }))
  }
}
export function loadLight(text) {
  if (typeof text !== 'string' || text.length > 16384) throw Error('Choose a lighting preset up to 16 KiB.')
  const preset = JSON.parse(text)
  if (preset.format !== 'Celwick light 1') throw Error('Choose a Celwick lighting preset.')
  return validateLight(preset.graph)
}
export function saveLight(graph) {
  const data = JSON.stringify({ format: 'Celwick light 1', graph: validateLight(graph) })
  loadLight(data)
  return data
}
export function lightingProject(project, index, graph, matte) {
  const row = project.layers[index]
  if (row.locked) throw Error('Unlock the selected layer first.')
  let id = row.fxStack
  const old = project.fxStacks || []
  const layers = [...project.layers]
  const fxStacks = [...old]
  if (!id) {
    if (!graph) return project
    if (old.length >= 48) throw Error('This shot already contains 48 effect groups.')
    id = crypto.randomUUID()
    layers[index] = { ...row, fxStack: id }
    fxStacks.push({ id, name: graph.name, filters: [] })
  }
  const i = fxStacks.findIndex(s => s.id === id)
  const group = { ...fxStacks[i] }
  delete group.graph
  delete group.matte
  if (graph) {
    group.graph = validateLight(graph)
    if (matte) {
      if (!layers.some(l => l.id === matte)) throw Error('Choose an existing matte layer.')
      group.matte = matte
    }
  }
  if (!graph && !group.filters.length && layers.filter(r => r.fxStack === id).length === 1) {
    layers[index] = { ...row }
    delete layers[index].fxStack
    fxStacks.splice(i, 1)
  } else fxStacks[i] = group
  return { ...project, layers, fxStacks }
}

// Each temporary canvas is released for reuse as soon as its last consumer
// is drawn. An unused branch is skipped entirely.
export function runLight(graph, art, matte, buffer) {
  const { width: w, height: h } = art
  const frames = [art, matte || art]
  const used = new Set([graph.output])
  const lastUse = new Map()
  for (let i = graph.nodes.length - 1; i >= 0; i--) {
    const n = graph.nodes[i]
    if (!used.has(i + 2)) continue
    for (const id of operations[n.type][5] ? [n.a, n.b] : [n.a]) {
      used.add(id)
      if (!lastUse.has(id)) lastUse.set(id, i)
    }
  }
  const available = [],
    slots = []
  let count = 0
  for (const [i, n] of graph.nodes.entries()) {
    if (!used.has(i + 2)) continue
    const slot = available.pop() ?? count++
    const g = buffer('lightNode' + slot, w, h)
    const a = frames[n.a]
    g.save()
    if (n.type === 'move') g.drawImage(a, n.value, n.dy)
    else if (n.type === 'gain' || n.type === 'blur') {
      g.filter = n.type === 'gain' ? 'brightness(' + n.value + '%)' : 'blur(' + n.value + 'px)'
      g.drawImage(a, 0, 0)
    } else if (n.type === 'color') {
      g.drawImage(a, 0, 0)
      g.globalCompositeOperation = 'source-in'
      g.globalAlpha = n.value / 100
      g.fillStyle = n.color
      g.fillRect(0, 0, w, h)
    } else {
      g.drawImage(a, 0, 0)
      g.globalCompositeOperation =
        { mask: 'destination-in', cut: 'destination-out', over: 'source-over', add: 'lighter' }[n.type] ||
        n.type
      g.globalAlpha = n.value / 100
      g.drawImage(frames[n.b], 0, 0)
    }
    g.restore()
    slots[i + 2] = slot
    frames[i + 2] = g.canvas
    for (const ref of new Set([n.a, n.b]))
      if (ref >= 2 && lastUse.get(ref) === i) available.push(slots[ref])
  }
  return frames[graph.output]
}
