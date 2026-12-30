import { remapCard, trimSet, validateStage } from './cards.js'
import { boardText } from './sequence.js'
import { revise } from './review.js'
import { anchorProblems } from './card-track.js'
import { holdoutProblems } from './space19.js'
import { missingInputs } from './templates21.js'
import { paint } from './render.js'

// Only the set is revised. Camera takes, actor depth, helper layers and
// unconnected drawing/effect work belong to the receiving shot. Deduplicate
// by image content rather than assuming two shots share a palette of indexes.
export function mergeSet(master, shot, length) {
  if (!master?.shared || master.shared.id !== shot?.shared?.id)
    throw Error('Choose sources created from the same shared set.')
  const images = [],
    lookup = new Map()
  function copy(stage, card) {
    return remapCard(card, n => {
      const data = stage.images[n]
      if (!lookup.has(data)) lookup.set(data, images.push(data) - 1)
      return lookup.get(data)
    })
  }
  const existing = new Map(shot.cards.map(c => [c.uid, c]))
  const cards = []
  for (const c of master.cards) {
    const current = existing.get(c.uid)
    existing.delete(c.uid)
    if (c.local || current?.local) {
      if (current) cards.push(copy(shot, current))
    } else cards.push(copy(master, c))
  }
  for (const card of existing.values()) if (card.local) cards.push(copy(shot, card))
  const included = (key, field) => {
    const list = master[key] || []
    return [
      ...list,
      ...(shot[key] || []).filter(
        old => !list.some(g => g.id === old.id) && cards.some(c => c[field] === old.id)
      )
    ]
  }
  const merged = {
    ...shot,
    shared: master.shared,
    cards,
    images,
    groups: included('groups', 'group'),
    contacts: included('contacts', 'snap'),
    looks: included('looks', 'look')
  }
  return validateStage(trimSet(merged, length), length)
}

export function reviseSets(board, selected, targets) {
  const masterId = board.cuts[selected]?.id
  const master = board.sources.find(row => row.id === masterId)?.project.stage
  if (!master?.shared || !targets.size || targets.has(masterId))
    throw Error('Select a master and at least one other linked shot.')
  const sources = board.sources.map(row => {
    if (!targets.has(row.id)) return row
    const p = row.project
    const stage = mergeSet(master, p.stage, p.length)
    return { ...row, versionId: crypto.randomUUID(), project: { ...p, stage } }
  })
  const cuts = board.cuts.map((cut, i) => {
    if (targets.has(cut.id)) return revise(cut, 'Source replaced')
    const prev = board.cuts[i - 1]
    if ((prev?.dissolve && targets.has(prev.id)) || (cut.dissolve && targets.has(board.cuts[i + 1]?.id)))
      return revise(cut, 'Dissolve changed')
    return cut
  })
  const result = { ...board, sources, cuts }
  boardText(result)
  return result
}

export function setWarnings(project) {
  const stage = project.stage
  const problems = [...anchorProblems(project), ...holdoutProblems(project), ...missingInputs(stage)]
  for (const camera of [stage, ...(stage.takes || [])]) {
    const target = camera.optics?.aim?.uid
    if (target && !stage.cards.some(c => c.uid === target))
      problems.push((camera.name || 'Camera') + ' · Missing framing target. Relock in Camera.')
  }
  return problems
}

export function showSharedSets(board, selected, replace) {
  const id = board.cuts[selected]?.id
  const master = board.sources.find(row => row.id === id)
  const shared = master?.project.stage?.shared
  const linked = board.sources.filter(
    row => row.id !== id && shared && row.project.stage?.shared?.id === shared.id
  )
  const dlg = document.createElement('dialog')
  dlg.id = 'setRevision'
  dlg.innerHTML = `<div class="heading"><h2>Revise a shared set</h2><button id="setClose">Cancel</button></div>
    <p id="setMaster"></p>
    <div id="setTargets"></div>
    <p id="setNote" role="status"></p>
    <div class="actions"><button id="setApply" class="primary">Update selected</button></div>`
  document.body.append(dlg)
  const el = id => dlg.querySelector('#set' + id)
  const apply = el('Apply')
  el('Close').onclick = () => dlg.close()
  dlg.onclose = () => dlg.remove()
  dlg.showModal()
  if (!linked.length) {
    el('Master').textContent = shared
      ? 'No other sources use “' + shared.name + '”.'
      : 'Select a shot with a shared set.'
    el('Note').textContent =
      'Open Card stage → Sets, name a shared set and save it. Open that set in a second project, apply it and add both projects to the sequence.'
    apply.hidden = true
    return
  }
  el('Master').textContent =
    master.project.name + '   →   ' + shared.name + ' · Review changes at each shot’s thumbnail frame.'
  const checks = []
  const count = () => {
    const n = checks.filter(c => c.checked).length
    apply.disabled = !n
    apply.textContent = 'Update ' + n + ' source' + (n === 1 ? '' : 's')
  }
  function preview(canvas, p, f) {
    const temp = Object.assign(document.createElement('canvas'), { width: p.width, height: p.height })
    paint(temp.getContext('2d'), p, f)
    const scale = Math.min(360 / p.width, 270 / p.height)
    canvas.width = Math.max(1, Math.round(scale * p.width))
    canvas.height = Math.max(1, Math.round(scale * p.height))
    canvas.getContext('2d').drawImage(temp, 0, 0, canvas.width, canvas.height)
    temp.width = 0
  }
  for (const row of linked) {
    const item = document.createElement('section')
    item.innerHTML = `<label class="inline"><input type="checkbox" checked><strong></strong></label>
    <div class="pair"><div>Before<canvas></canvas></div><div>After<canvas></canvas></div></div><p></p>`
    el('Targets').append(item)
    const c = item.querySelector('input')
    c.value = row.id
    c.onchange = count
    checks.push(c)
    const note = item.querySelector('p')
    const p = row.project
    const cuts = board.cuts.filter(c => c.id === row.id)
    const frame = cuts[0]?.poster ?? cuts[0]?.first ?? 1
    item.querySelector('strong').textContent =
      p.name + ' · Frame ' + frame + ' · ' + cuts.length + ' cut' + (cuts.length === 1 ? '' : 's')
    const [before, after] = item.querySelectorAll('canvas')
    try {
      const stage = mergeSet(master.project.stage, p.stage, p.length)
      const next = { ...p, stage }
      preview(before, p, frame)
      preview(after, next, frame)
      const local = stage.cards.filter(c => c.local).length
      const removed = p.stage.cards.filter(c => !stage.cards.some(k => c.uid === k.uid)).length
      const added = stage.cards.length - p.stage.cards.length + removed
      const problems = setWarnings(next)
      note.textContent = [added + ' added', removed + ' removed', local + ' local', ...problems].join(' · ')
      if (problems.length) c.checked = false
    } catch (e) {
      c.checked = false
      c.disabled = true
      note.textContent = e.message
    }
  }
  el('Note').textContent =
    'Selected sources inherit the new set and keep local cards and cameras. Affected cuts return to review. Board Undo restores them together.'
  count()
  apply.onclick = async () => {
    try {
      const targets = new Set(checks.filter(c => c.checked).map(c => c.value))
      const next = reviseSets(board, selected, targets)
      dlg.inert = true
      await replace(next, selected)
      dlg.close()
    } catch (e) {
      dlg.inert = false
      el('Note').textContent = e.message
    }
  }
}
