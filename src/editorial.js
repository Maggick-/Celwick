import { writeOtio, suggestions, conform, proxyName, stemName } from './otio.js'
import { waveBytes } from './cuts.js'
import { importWav } from './audio.js'
import { updateProxies } from './proxy-folder.js'
import { boardText, compile, boardLimit } from './sequence.js'
import { parseProject, projectLimit } from './model.js'
import { bundle, proxy, readEdit } from './bundle.js'
import { saveFile } from './storage.js'

const markup = `
<div class="heading"><h2>OpenTimelineIO</h2><button id="otioClose">Close</button></div>
<section id="otioExport">
 <div class="exchangeTools"><button class="secondary" id="otioChoose">Import edit…</button><div class="right"><button id="otioSave">Save .otio</button><button class="primary" id="otioBundle">Bundle proxies · .otioz</button></div></div>
 <p>Includes notes, decisions, dissolves and timing. Bundles include full-length proxies with unmuted sound and any separate WAV stem. For a standalone .otio, save each file beside it using the suggested name.</p>
 <button class="secondary" id="otioFolder">Update folder · .otiod…</button>
 <p>Create or update Celwick.otiod in a chosen folder. Unchanged proxies keep their timestamps. Earlier versions stay in media. Choose an empty destination for a clean delivery.</p>
 <div class="mediaMap" id="otioProxies"></div>
</section>
<section id="otioImport" hidden>
 <strong id="otioSummary"></strong>
 <p>Check each reference against the original project. Choose a local file for any missing shots. The editor never opens media links automatically.</p>
 <div class="mediaMap" id="otioSources"></div>
 <div class="actions"><button id="otioBack">Back</button><button id="otioApply" class="primary">Load edit</button></div>
</section>
<p id="otioResult" role="status"></p>
<div id="proxyWait" hidden><progress max="1"></progress><button>Cancel</button></div>
<input type="file" id="otioInput" hidden accept=".otio,.otioz">
<input type="file" id="otioStem" hidden accept=".wav">
<input type="file" id="otioResolve" hidden accept=".celwick,.json">`

export function editorialDialog(board, replace) {
  const d = document.createElement('dialog')
  d.id = 'editorial'
  d.innerHTML = markup
  const el = id => d.querySelector('#' + id)
  const status = (s, error = false) => {
    el('otioResult').textContent = s
    el('otioResult').classList.toggle('warning', error)
  }
  const result = (ok, filename) => status(ok ? 'Saved ' + filename : 'Cancelled.')
  const report = error => status(error.message, true)
  let controller, plan, mapping, resolving, options, extraBytes
  const mode = importing => {
    el('otioImport').hidden = !importing
    el('otioExport').hidden = importing
    status('')
  }
  const prevent = e => {
    if (controller) {
      e.preventDefault()
      controller.abort()
    }
  }
  d.oncancel = prevent
  d.onclose = () => d.remove()
  el('otioClose').onclick = () => d.close()
  el('otioBack').onclick = () => mode(false)
  el('otioChoose').onclick = () => el('otioInput').click()
  el('otioFolder').disabled = el('otioBundle').disabled = el('otioSave').disabled = !board.cuts.length
  el('otioSave').onclick = async () => {
    try {
      const name = board.name + '.otio'
      result(await saveFile({ name, data: new TextEncoder().encode(writeOtio(board)) }), name)
    } catch (e) {
      report(e)
    }
  }
  function line(id, title, subtitle) {
    const section = document.createElement('div')
    section.className = 'sourceChoice'
    section.innerHTML = '<div><strong></strong><small></small></div>'
    section.querySelector('strong').textContent = title
    section.querySelector('small').textContent = subtitle
    el(id).append(section)
    return section
  }
  async function render(name, project, folder = false) {
    if (controller) return
    controller = new AbortController()
    const wait = el('proxyWait')
    wait.hidden = false
    el('otioExport').inert = el('otioClose').disabled = true
    wait.querySelector('button').onclick = () => controller.abort()
    status('Rendering ' + name)
    try {
      const progress = (v, filename) => {
        if (filename) status('Rendering ' + filename)
        wait.querySelector('progress').value = v
      }
      if (folder) {
        const done = await updateProxies(board, controller.signal, progress)
        if (!done) return status('Cancelled.')
        return status(
          'Celwick.otiod · ' + done.written + ' written · ' + done.reused + ' verified and reused'
        )
      }
      const data = project
        ? await proxy(project, controller.signal, progress)
        : await bundle(board, controller.signal, progress)
      controller.signal.throwIfAborted()
      result(await saveFile({ name, data }), name)
    } catch (e) {
      if (controller.signal.aborted || e.name === 'AbortError') status('Cancelled.')
      else report(e)
    } finally {
      controller = null
      el('otioExport').inert = el('otioClose').disabled = false
      wait.hidden = true
    }
  }
  el('otioBundle').onclick = () => render(board.name + '.otioz')
  el('otioFolder').onclick = () => render('Celwick.otiod', null, true)
  if (board.stem) {
    const row = line('otioProxies', board.stem.track.name, stemName)
    const b = document.createElement('button')
    b.id = 'otioSaveStem'
    b.textContent = 'Save WAV'
    b.onclick = async () => {
      try {
        result(await saveFile({ name: stemName, data: waveBytes(board.stem.track) }), stemName)
      } catch (e) {
        report(e)
      }
    }
    row.append(b)
  }
  board.sources.forEach((s, i) => {
    if (!board.cuts.some(c => c.id === s.id)) return
    const name = proxyName(s, i)
    const row = line('otioProxies', s.project.name, name)
    const button = document.createElement('button')
    button.className = 'secondary'
    button.textContent = 'Save proxy'
    button.onclick = () => render(name, s.project)
    row.append(button)
  })
  function preview() {
    el('otioApply').disabled = true
    try {
      const test = compile(conform(plan, mapping, plan.audio?.track, board))
      status(
        'Ready · ' +
          test.length +
          ' frames at ' +
          test.fps +
          ' fps. Load replaces this board. Undo restores it.'
      )
      el('otioApply').disabled = false
    } catch (error) {
      report(error)
    }
  }
  function mapSources() {
    el('otioSources').replaceChildren()
    if (plan.audio) {
      const row = line(
        'otioSources',
        plan.audio.label,
        plan.audio.track?.name || 'Choose the WAV for this stem'
      )
      const b = document.createElement('button')
      b.textContent = 'Locate WAV…'
      b.onclick = () => el('otioStem').click()
      row.append(b)
    }
    plan.refs.forEach((ref, i) => {
      const row = line(
        'otioSources',
        ref.label,
        ref.uses + ' cut' + (ref.uses === 1 ? '' : 's') + ' · through ' + ref.end.toFixed(3) + ' s'
      )
      const choice = document.createElement('select')
      choice.setAttribute('aria-label', 'Project for ' + ref.label)
      choice.add(new Option('Missing source', ''))
      options.forEach((s, index) =>
        choice.add(new Option(index + 1 + ' · ' + s.project.name + ' · ' + s.project.fps + ' fps', index))
      )
      choice.value = mapping[i] ? String(options.indexOf(mapping[i])) : ''
      choice.onchange = () => {
        mapping[i] = choice.value === '' ? undefined : options[+choice.value]
        preview()
      }
      const button = document.createElement('button')
      button.className = 'secondary'
      button.textContent = 'Locate…'
      button.onclick = () => {
        resolving = i
        el('otioResolve').click()
      }
      row.append(choice, button)
    })
    preview()
  }
  el('otioInput').onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      plan = await readEdit(file)
      options = [...board.sources]
      mapping = suggestions(plan, options)
      extraBytes = 0
      el('otioSummary').textContent =
        plan.name + ' · ' + plan.cuts.length + ' cuts · ' + plan.refs.length + ' sources'
      mode(true)
      mapSources()
    } catch (err) {
      report(err)
    }
  }
  el('otioStem').onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    el('otioImport').inert = true
    try {
      plan.audio.track = await importWav(file)
      mapSources()
    } catch (err) {
      report(err)
    } finally {
      el('otioImport').inert = false
    }
  }
  el('otioResolve').onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    el('otioImport').inert = true
    try {
      if (file.size > projectLimit) throw Error('Choose a Celwick project up to 32 MiB.')
      if (extraBytes + file.size > boardLimit || options.length >= 128)
        throw Error('Too many project files. Use Back and reopen the edit.')
      const source = { id: crypto.randomUUID(), label: file.name, project: parseProject(await file.text()) }
      extraBytes += file.size
      options.push(source)
      mapping[resolving] = source
      mapSources()
    } catch (err) {
      report(err)
    } finally {
      el('otioImport').inert = false
    }
  }
  el('otioApply').onclick = async () => {
    try {
      const next = conform(plan, mapping, plan.audio?.track, board)
      boardText(next)
      d.close()
      await replace(next, 0)
    } catch (err) {
      report(err)
    }
  }
  document.body.append(d)
  d.showModal()
}
