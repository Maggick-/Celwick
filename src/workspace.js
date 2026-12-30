import { draft } from './storage.js'
const letters = 'abcdefghijklmnopqrstuvwxyz'.split('')
const labels = {
  brush: 'Brush',
  eraser: 'Eraser',
  fill: 'Fill',
  rect: 'Rectangle',
  line: 'Line',
  ellipse: 'Ellipse',
  move: 'Move layer',
  points: 'Edit points',
  hand: 'Pan',
  dropper: 'Eyedropper',
  camera: 'Camera',
  loop: 'Loop',
  guides: 'Guides',
  onion: 'Onion skin',
  key: 'Motion key',
  sequence: 'Sequence',
  duplicate: 'Duplicate drawing',
  blank: 'Blank cel',
  export: 'Export'
}
const defaults = {
  brush: 'b',
  eraser: 'e',
  fill: 'f',
  rect: 'r',
  line: 'u',
  ellipse: 'o',
  move: 'v',
  points: 'a',
  hand: 'h',
  dropper: 'i',
  camera: 'c',
  loop: 'l',
  guides: 'g',
  onion: 'n',
  key: 'k',
  sequence: 'q',
  duplicate: 'd',
  blank: 'j',
  export: 'x'
}
let keys = { ...defaults }
const keyName = 'celwick.bindings'
try {
  const saved = JSON.parse(localStorage.getItem(keyName))
  if (
    saved &&
    Object.keys(defaults).every(k => letters.includes(saved[k])) &&
    new Set(Object.values(saved)).size === Object.keys(defaults).length
  )
    keys = saved
} catch {}
export function binding(letter) {
  return Object.keys(defaults).find(key => keys[key] === letter)
}
export function keyHint(id) {
  return keys[id]?.toUpperCase()
}
export function updateHints() {
  for (const b of document.querySelectorAll('#toolbar button[data-action]')) {
    b.title = b.getAttribute('aria-label') + ' (' + keyHint(b.dataset.action) + ')'
  }
  for (const b of document.querySelectorAll(
    '#stageBar [data-action=camera],#stageBar [data-action=guides],#menuBar [data-action=sequence]'
  )) {
    const k = b.dataset.action
    b.title = labels[k] + ' (' + keyHint(k) + ')'
  }
}
function modal(id, title) {
  const d = document.createElement('dialog')
  d.id = id
  d.innerHTML = '<div class="heading"><h2></h2><button type="button">Close</button></div>'
  d.querySelector('h2').textContent = title
  d.querySelector('button').onclick = () => d.close()
  document.body.append(d)
  d.onclose = () => d.remove()
  return d
}
export function customKeys() {
  const d = modal('customKeys', 'Customize shortcuts')
  d.insertAdjacentHTML(
    'beforeend',
    '<p>Choose a letter. Assigning a used key swaps the two commands. Modified keys and function keys stay available.</p><section></section><div class="actions"><button>Restore defaults</button><button class="primary">Save shortcuts</button></div>'
  )
  let edits = { ...keys }
  const fields = d.querySelector('section')
  for (const [key, name] of Object.entries(labels)) {
    const label = document.createElement('label')
    label.textContent = name
    const select = document.createElement('select')
    select.name = key
    for (const l of letters) select.add(new Option(l.toUpperCase(), l))
    select.value = edits[key]
    select.onchange = () => {
      const conflict = Object.keys(defaults).find(k => edits[k] === select.value)
      if (conflict) fields.querySelector('[name=' + conflict + ']').value = edits[conflict] = edits[key]
      edits[key] = select.value
    }
    label.append(select)
    fields.append(label)
  }
  const [reset, save] = d.querySelectorAll('.actions button')
  reset.onclick = () => {
    edits = { ...defaults }
    for (const field of fields.querySelectorAll('select')) field.value = edits[field.name]
  }
  save.onclick = () => {
    try {
      localStorage.setItem(keyName, JSON.stringify(edits))
    } catch {
      d.querySelector('p').textContent = 'Unable to save shortcuts on this device.'
      return
    }
    keys = edits
    updateHints()
    d.close()
  }
  d.showModal()
}
export async function recovery() {
  const list = (await draft(undefined, 'recent')) || []
  const d = modal('recentDrafts', 'Recover a scene')
  const p = document.createElement('p')
  p.textContent = list.length
    ? 'The last ten editing sessions are kept on this device. Open a snapshot as a new unsaved scene.'
    : 'No local snapshots yet. Edit a scene to make one.'
  d.append(p)
  return new Promise(resolve => {
    for (const item of list) {
      const b = document.createElement('button')
      b.innerHTML = '<span></span><small></small>'
      b.firstChild.textContent = item.name
      b.lastChild.textContent = 'Frame ' + item.frame + ' · ' + new Date(item.when).toLocaleString()
      b.onclick = async () => {
        try {
          const data = await draft(undefined, 'shot:' + item.id)
          if (!data) throw Error('Snapshot unavailable.')
          resolve(data)
          d.close()
        } catch (err) {
          p.textContent = err.message
        }
      }
      d.append(b)
    }
    d.addEventListener('close', () => resolve(null))
    d.showModal()
  })
}
