import { keyHint } from './workspace.js'
import { icon } from './icons.js'
import { createProject, resize } from './model.js'
import { deliver } from './export.js'
import { hasSound } from './audio.js'
import { saveFile } from './storage.js'
import { paint } from './render.js'

const dialog = document.getElementById('dialog')
let timer
export function toast(text) {
  const el = document.getElementById('toast')
  el.textContent = text
  el.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (el.hidden = true), 3500)
}

function prompt(title, fields, ok = 'Apply', only = false) {
  return new Promise(resolve => {
    let result = null
    dialog.innerHTML =
      '<form><div class="heading"><h2></h2><button type="button" aria-label="Close">' +
      icon('close') +
      '</button></div>' +
      fields +
      '<div class="actions">' +
      (only ? '' : '<button type="button">Cancel</button>') +
      '<button class="primary" type="submit">' +
      ok +
      '</button></div></form>'
    dialog.querySelector('h2').textContent = title
    const form = dialog.firstElementChild
    form.querySelectorAll('[type=button]').forEach(b => (b.onclick = () => dialog.close()))
    form.onsubmit = e => {
      e.preventDefault()
      const data = Object.fromEntries(new FormData(form))
      if (data.name !== undefined && !data.name.trim()) {
        form.elements.name.value = ''
        form.reportValidity()
        return
      }
      result = data
      dialog.close()
    }
    dialog.onclose = () => {
      dialog.onclose = null
      resolve(result)
    }
    dialog.showModal()
  })
}

export const confirmChange = (text, yes) => prompt('Unsaved changes', '<p>' + text + '</p>', yes)
const nameField =
  '<label class="field">Name<input maxlength="80" name="name" type="text" required autofocus></label>'
export async function rename(value) {
  const request = prompt('Rename layer', nameField, 'Rename')
  dialog.querySelector('input').value = value
  dialog.querySelector('input').select()
  return (await request)?.name.trim()
}

export async function colorDialog(swatch, color) {
  const request = prompt(
    swatch ? 'Edit shared color' : 'New shared color',
    nameField +
      '<label class="inline"><input type="color" name="shade">Color</label>' +
      '<p>Shared colors update every linked stroke across the project. Choose a custom ink in Tools to use a color once.</p>',
    swatch ? 'Update all' : 'Add color'
  )
  dialog.querySelector('[name=name]').value = swatch?.name || 'New color'
  dialog.querySelector('[name=shade]').value = swatch?.color || color
  dialog.querySelector('[name=name]').select()
  const result = await request
  if (result) return { name: result.name.trim(), color: result.shade }
}

export async function settings(existing) {
  const p = existing || createProject()
  const fields =
    nameField +
    '<div class="pair"><label class="field">Width (px)<input name="w" type="number" min="64" max="2560" required></label>' +
    '<label class="field">Height (px)<input name="h" type="number" min="64" max="2560" required></label></div>' +
    '<div class="pair"><label class="field">Frames<input name="length" type="number" min="1" max="480" required></label>' +
    '<label class="field">Frames per second<input name="fps" type="number" min="1" max="60" required></label></div>' +
    '<label class="inline"><input type="color" name="bg">Background</label><label class="inline"><input name="clear" type="checkbox"> Transparent background</label>'
  const request = prompt(
    existing ? 'Scene settings' : 'New scene',
    fields,
    existing ? 'Apply' : 'Create scene'
  )
  const inputs = dialog.querySelector('form').elements
  for (const [k, v] of Object.entries({
    name: p.name,
    w: p.width,
    h: p.height,
    length: p.length,
    fps: p.fps,
    bg: p.background || '#ffffff'
  }))
    inputs.namedItem(k).value = v
  inputs.clear.checked = p.background === null
  inputs.bg.oninput = () => (inputs.clear.checked = false)
  inputs.w.disabled = inputs.h.disabled = Boolean(existing)
  inputs.name.select()
  const data = await request
  if (!data) return
  const name = data.name.trim(),
    fps = +data.fps,
    length = +data.length,
    background = data.clear ? null : data.bg
  if (!existing) return createProject(name, +data.w, +data.h, length, fps, background)
  if (
    length < p.length &&
    !(await prompt(
      'Shorten scene?',
      '<p>This removes all cels and keys after frame ' + length + '. You can undo this edit.</p>',
      'Shorten'
    ))
  )
    return
  return { ...resize(p, length), name, fps, background }
}

export async function exportDialog(project, frame) {
  const opts = await prompt(
    'Export scene',
    '<label class="field">Format<select name="format"><option value="webm">WebM video</option><option value="zip">PNG sequence · ZIP</option><option value="png">PNG image · frame ' +
      frame +
      '</option><option value="ora">Layered frame · OpenRaster</option></select></label>' +
      (project.audio
        ? '<label class="inline"><input type="checkbox" name="sound" ' +
          (hasSound(project) ? 'checked' : 'disabled') +
          '>Include unmuted tracks in WebM</label>'
        : '') +
      '<p>' +
      project.width +
      ' × ' +
      project.height +
      ' px · ' +
      project.length +
      ' frames · ' +
      project.fps +
      ' fps</p><p>PNG keeps transparency. WebM uses white behind transparent areas.</p>',
    'Export'
  )
  if (!opts) return
  const controller = new AbortController()
  dialog.innerHTML =
    '<h2>Rendering</h2><progress max="1"></progress><div class="actions"><button>Cancel</button></div>'
  const cancel = () => controller.abort()
  dialog.oncancel = e => {
    e.preventDefault()
    cancel()
  }
  dialog.querySelector('button').onclick = cancel
  dialog.showModal()
  try {
    const file = await deliver(
      {
        format: opts.format,
        project,
        frame,
        signal: controller.signal,
        includeAudio: !!opts.sound,
        render: (ctx, n) => paint(ctx, project, n),
        progress: k => (dialog.querySelector('progress').value = k)
      },
      saveFile
    )
    if (file) toast('Exported ' + file)
  } catch (error) {
    if (!controller.signal.aborted) toast(error.message)
  } finally {
    dialog.oncancel = null
    dialog.close()
  }
}

export function shortcuts() {
  return prompt(
    'Keyboard shortcuts',
    [
      ['Play / pause', 'Space'],
      ['Step one / ten frames', '← → / Shift ← →'],
      ['Previous / next drawing', ',  .'],
      ['Brush / eraser / fill', ['brush', 'eraser', 'fill'].map(keyHint).join('   ')],
      ['Line / rectangle / ellipse', ['line', 'rect', 'ellipse'].map(keyHint).join('   ')],
      ['Edit points / camera', ['points', 'camera'].map(keyHint).join(' / ')],
      ['Select timing range', 'Shift + drag'],
      ['Move range', 'Alt + ← / →'],
      ['Link a drawing in Rig', '1 – 9'],
      ['Loop start / end / clear', 'Shift + I / O / X'],
      ['Eyedropper / hand / move', ['dropper', 'hand', 'move'].map(keyHint).join('   ')],
      ['Blank / duplicate drawing', 'F7 / F6'],
      ['Remove cel', 'Delete'],
      ['Toggle motion key', keyHint('key')],
      ['Sequence / export', ['sequence', 'export'].map(keyHint).join(' / ')],
      ['Onion skin / loop', ['onion', 'loop'].map(keyHint).join(' / ')],
      ['Guides / fit scene', keyHint('guides') + ' / 0'],
      ['Brush size', '[  ]'],
      ['Copy / paste drawing', 'Ctrl or ⌘   C / V'],
      ['Save / open', 'Ctrl or ⌘   S / O'],
      ['Undo / redo', 'Ctrl or ⌘   Z / Shift Z']
    ]
      .map(([a, b]) => '<div class="shortcut">' + a + '<kbd>' + b + '</kbd></div>')
      .join(''),
    'Done',
    true
  )
}
