import { blank, drawing, editRow, frames, parseProject, serialize } from './model.js'
import { copyCel } from './rig.js'
import { levelCues } from './levels.js'

function requireValue(valid, message) {
  if (!valid) throw Error(message)
}

// Cue interchange uses one-based frame starts and positive frame durations.
// A quoted CSV field may contain commas and doubled quotes, but not newlines.
function fields(line) {
  const result = []
  let rest = line.trim()
  for (;;) {
    const field = /^(?:"((?:[^"]|"")*)"\s*|([^",]*))(,|$)/.exec(rest)
    requireValue(field, 'Invalid CSV quoting.')
    result.push((field[1]?.replaceAll('""', '"') ?? field[2]).trim())
    if (!field[3]) break
    rest = rest.slice(field[0].length).trimStart()
    requireValue(result.length < 12, 'Too many CSV columns.')
  }
  return result
}

// Rhubarb JSON reports the start and exclusive end in seconds to two places.
// Work in integer centiseconds to keep adjacent boundaries identical after
// rounding, and ignore metadata containing local paths to external WAVs.
function fromRhubarb(mouthCues) {
  requireValue(Array.isArray(mouthCues) && mouthCues.length <= 480, 'Supply up to 480 Rhubarb cues.')
  const centisec = t => Number.isFinite(t) && t >= 0 && Math.abs(t * 100 - Math.round(t * 100)) < 1e-6
  return {
    fps: 100,
    cues: mouthCues.map((c, i) => {
      requireValue(
        centisec(c?.start) && centisec(c?.end) && c.end > c.start,
        'Invalid Rhubarb timing at cue ' + (i + 1) + '.'
      )
      const left = Math.round(c.start * 100)
      return { start: left + 1, duration: Math.round(c.end * 100) - left, label: c.value }
    })
  }
}

export function readCues(text, defaultFps) {
  requireValue(typeof text === 'string' && text.length <= 262144, 'Choose cue data up to 256 KiB.')
  text = text.trim()
  let data
  let rhubarb = false
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      data = JSON.parse(text)
    } catch {
      throw Error('Invalid JSON cue file.')
    }
    if (Array.isArray(data)) data = { cues: data }
    else if (Object.hasOwn(data, 'mouthCues')) {
      data = fromRhubarb(data.mouthCues)
      rhubarb = true
    }
  } else {
    const lines = text.split(/\r\n?|\n/).filter(line => line.trim())
    requireValue(lines.length <= 481, 'Supply up to 480 CSV rows plus a header.')
    const names = fields(lines.shift() ?? '').map(field => field.toLowerCase())
    requireValue(
      ['start', 'duration', 'label'].every(k => names.includes(k)) &&
        names.every(k => ['start', 'duration', 'label', 'fps', 'offset'].includes(k)) &&
        new Set(names).size === names.length,
      'Use CSV columns start,duration,label and optional fps,offset.'
    )
    const cues = lines.map((line, i) => {
      const row = fields(line)
      requireValue(
        row.length === names.length && row.every(Boolean),
        'Check the fields in CSV row ' + (i + 2) + '.'
      )
      return Object.fromEntries(names.map((k, j) => [k, k === 'label' ? row[j] : Number(row[j])]))
    })
    const { fps, offset } = cues[0] ?? {}
    requireValue(
      cues.every(c => c.fps === fps && c.offset === offset),
      'Use one frame rate and offset per file.'
    )
    data = { fps, offset, cues }
  }
  const { fps = defaultFps, offset = 0, cues } = data
  checkTiming(fps, offset)
  requireValue(Array.isArray(cues) && cues.length >= 1 && cues.length <= 480, 'Supply 1–480 cues.')
  return {
    fps,
    offset,
    ...(rhubarb ? { rhubarb: true } : {}),
    cues: cues.map((c, i) => {
      requireValue(
        Number.isInteger(c?.start) &&
          c.start >= 1 &&
          c.start <= 1e6 &&
          Number.isInteger(c.duration) &&
          c.duration > 0 &&
          c.duration <= 1e6 &&
          typeof c.label === 'string' &&
          c.label.trim() &&
          c.label.length <= 80,
        'Check start, duration and label for cue ' + (i + 1) + '.'
      )
      return { start: c.start, duration: c.duration, label: c.label.trim() }
    })
  }
}

function checkTiming(fps, offset) {
  requireValue(Number.isFinite(fps) && fps >= 1 && fps <= 240, 'Choose a source rate from 1 to 240 fps.')
  requireValue(
    Number.isInteger(offset) && Math.abs(offset) <= 1e6,
    'Enter a whole offset in destination frames.'
  )
}

export function planCues(project, index, { fps, offset, cues }, mapping) {
  checkTiming(fps, offset)
  const row = project.layers[index]
  requireValue(row && !row.locked, 'Unlock the layer before importing cues.')
  const occupied = frames(row.cels)
  const pins = new Set(row.cuePins)
  const owners = new Map()
  const convert = boundary => 1 + offset + Math.round((boundary * project.fps) / fps)
  return cues.map(({ start, duration, label }, id) => {
    const from = convert(start - 1),
      to = convert(start - 1 + duration) - 1
    const cel = row.library.find(c => c.id === mapping.get(label))
    const changes = occupied.filter(n => n >= from && n <= to)
    const item = { id, from, to, label, cel, changes }
    if (from < 1 || to > project.length) item.blocked = 'Outside shot'
    else if (to < from) item.blocked = 'Under one frame'
    else {
      for (let n = from; n <= to; n++) {
        if (pins.has(n)) item.blocked = 'Pinned at ' + n
        const prior = owners.get(n)
        if (prior) {
          prior.blocked ??= 'Overlapping cue'
          item.blocked ??= 'Overlapping cue'
        } else owners.set(n, item)
      }
    }
    if (!cel) item.blocked ??= 'Choose drawing'
    return item
  })
}

// Change only the chosen intervals. An ordinary split creates an independent
// drawing for the resumed hold, whereas a library link keeps its identity.
export function applyCues(project, index, options, mapping, accepted) {
  const original = project.layers[index]
  const items = planCues(project, index, options, mapping)
    .filter(c => accepted.has(c.id))
    .sort((a, b) => a.from - b.from)
  requireValue(items.length && items.length === accepted.size, 'Choose valid cues to apply.')
  requireValue(!items.some(c => c.blocked), 'Resolve the blocked cues first.')
  const result = editRow(project, index, row => {
    for (const { from, to, cel, changes } of items) {
      for (const n of changes) delete row.cels[n]
      row.cels[from] = cel
      if (to < project.length && !original.cels[to + 1]) {
        const resume = drawing(original, to + 1)
        row.cels[to + 1] = !resume ? blank() : resume.name ? resume : copyCel(resume)
      }
    }
  })
  // Refuse a dense set of heavy substitutions that could not be saved again.
  let points = 0
  for (const layer of result.layers) {
    for (const cel of [...Object.values(layer.cels), ...layer.library]) {
      for (const stroke of cel.strokes) {
        points += stroke.points.length
        requireValue(points <= 1_500_000, 'Too many drawing points. Apply fewer cues to this shot.')
      }
    }
  }
  parseProject(serialize(result))
  return result
}

export function pinHold(project, index, { start, end }) {
  const layer = project.layers[index]
  requireValue(!layer.locked, 'Unlock the layer to change pins.')
  requireValue(
    Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end <= project.length && start <= end,
    'Select a valid hold.'
  )
  const pins = new Set(layer.cuePins)
  const target = Array.from({ length: end - start + 1 }, (_, i) => i + start)
  const remove = target.every(n => pins.has(n))
  for (const n of target) remove ? pins.delete(n) : pins.add(n)
  return editRow(project, index, row => {
    row.cuePins = [...pins].sort((a, b) => a - b)
  })
}

const get = id => document.getElementById(id)
export function cueEditor({ state, commit, stop, notice }) {
  let hold
  const pin = get('cuePin')
  pin.onclick = () => {
    stop()
    const { project, index } = state()
    if (hold) commit(pinHold(project, index, hold))
  }
  get('cueOpen').onclick = () => {
    stop()
    const { project, index } = state()
    const row = project.layers[index]
    if (row.locked) return notice('Unlock the layer to import cues.')
    if (!row.library.length) return notice('Save drawings on this layer in Rig before mapping cues.')
    openCues(project, index, next => {
      requireValue(state().project === project, 'The scene changed. Import again.')
      commit(next)
    })
  }
  return {
    refresh(next) {
      hold = next
      const { project, index } = state(),
        row = project.layers[index]
      pin.disabled = !hold || row.locked
      const pinned =
        !!hold &&
        !!row.cuePins &&
        row.cuePins.filter(n => n >= hold.start && n <= hold.end).length === hold.duration
      pin.textContent = pinned ? 'Unpin' : 'Pin'
      pin.title = pinned ? 'Allow cue imports on this hold' : 'Protect these frames from cue imports'
      pin.setAttribute('aria-pressed', String(pinned))
    }
  }
}

function openCues(project, index, commit) {
  const row = project.layers[index]
  const dialog = document.createElement('dialog')
  dialog.id = 'cueEditor'
  dialog.innerHTML =
    '<h2>Map drawing cues</h2><p id="cueTarget"></p>' +
    '<div class="cueSource"><button class="secondary" id="cueLoad">Choose CSV or JSON…</button>' +
    '<input id="cueFile" type="file" hidden accept=".csv,.json">' +
    '<button id="cueSample">Try sample</button>' +
    '<label><span id="cueUnits">Source fps</span> <input id="cueRate" type="number" min="1" max="240" step="any"></label>' +
    '<label>Offset (frames) <input id="cueOffset" type="number" step="1" value="0"></label></div>' +
    '<details id="cueLocal"><summary>Generate mouth cues from a WAV</summary>' +
    '<p>Estimate mouth opening from volume on a dry dialogue track. Review consonants and breaths by hand. The track stays on this device.</p>' +
    '<div class="cueSource"><label>Track<select id="cueTrack"></select></label>' +
    '<label>Rest below · dB<input id="cueGate" type="number" min="-90" max="-1" value="-38"></label>' +
    '<label>Wide above · dB<input id="cueWide" type="number" min="-89" max="0" value="-18" placeholder="Off"></label>' +
    '<label>Hold · frames<input id="cueHold" type="number" min="1" max="8" value="2"></label>' +
    '<button class="secondary" id="cueAnalyze">Analyze</button></div>' +
    '<canvas id="cueLevels" width="1300" height="88" aria-label="Volume per frame across the shot" hidden></canvas>' +
    '<p id="cuePeak" role="status"></p></details>' +
    '<p id="cueInstructions">Choose Rhubarb JSON, or a cue list with start, duration and label fields. Use one-based frames and offsets in scene frames. Pin a hold in the timeline to protect it.</p>' +
    '<div class="cueGrid"><section id="cueMap"></section><div id="cueList"></div></div>' +
    '<div class="actions"><span id="cueStatus" role="status"></span><button id="cueAll" hidden>Include replacements</button><button id="cueClear" hidden>Clear</button><button id="cueCancel">Cancel</button>' +
    '<button class="primary" id="cueApply" disabled>Apply cues</button></div>'
  document.body.append(dialog)
  dialog.addEventListener('keydown', e => e.stopPropagation())
  dialog.onclose = () => dialog.remove()
  get('cueTarget').textContent = row.name + ' · ' + project.fps + ' fps · ' + project.length + ' frames'
  const rate = get('cueRate'),
    offset = get('cueOffset'),
    file = get('cueFile'),
    status = get('cueStatus'),
    apply = get('cueApply')
  const list = get('cueList'),
    map = get('cueMap')
  const mapping = new Map(),
    accepted = new Set(),
    excluded = new Set(),
    approved = new Set()
  let cues,
    eligible = []
  rate.value = project.fps
  const options = () => ({ fps: rate.valueAsNumber, offset: offset.valueAsNumber, cues })
  const warn = e => {
    status.textContent = e.message
    status.className = 'warn'
    apply.disabled = true
  }
  function update() {
    status.className = ''
    status.textContent = accepted.size + ' of ' + cues.length + ' selected'
    apply.disabled = !accepted.size
    get('cueClear').hidden = !accepted.size
    get('cueAll').hidden = eligible.length === accepted.size
    get('cueAll').textContent = eligible.some(item => !accepted.has(item.id) && item.changes.length)
      ? 'Select all incl. replacements'
      : 'Select all'
  }
  function preview() {
    accepted.clear()
    eligible = []
    get('cueClear').hidden = get('cueAll').hidden = true
    list.replaceChildren()
    if (!cues) return
    try {
      const items = planCues(project, index, options(), mapping)
      eligible = items.filter(item => !item.blocked)
      const table = document.createElement('table')
      table.innerHTML = '<thead><tr><th>Use</th><th>Frames</th><th>Cue</th><th>Exposure</th></tr></thead>'
      const body = table.createTBody()
      for (const { id, from, to, label, blocked, changes } of items) {
        const tr = body.insertRow()
        const box = document.createElement('input')
        box.type = 'checkbox'
        box.disabled = !!blocked
        box.checked = !blocked && !excluded.has(id) && (!changes.length || approved.has(id))
        box.setAttribute('aria-label', 'Use cue ' + (id + 1))
        if (box.checked) accepted.add(id)
        box.onchange = () => {
          if (box.checked) {
            accepted.add(id)
            approved.add(id)
            excluded.delete(id)
          } else {
            accepted.delete(id)
            approved.delete(id)
            excluded.add(id)
          }
          update()
        }
        tr.insertCell().append(box)
        tr.insertCell().textContent = from === to ? String(from) : from + '–' + to
        tr.insertCell().textContent = label
        tr.insertCell().textContent =
          blocked || (changes.length ? 'Replace at ' + changes.join(', ') : 'Ready')
        if (blocked || changes.length) tr.className = blocked ? 'warn' : 'conflict'
      }
      list.append(table)
      update()
    } catch (e) {
      warn(e)
    }
  }
  function load(text, suggested = false) {
    get('cueLevels').hidden = true
    get('cuePeak').textContent = ''
    mapping.clear()
    approved.clear()
    excluded.clear()
    cues = undefined
    eligible = []
    get('cueClear').hidden = get('cueAll').hidden = true
    map.replaceChildren()
    list.replaceChildren()
    try {
      const data = readCues(text, project.fps)
      get('cueUnits').textContent = data.rhubarb ? 'Rhubarb · ticks/s' : 'Source fps'
      rate.disabled = !!data.rhubarb
      rate.value = data.fps
      offset.value = data.offset
      cues = data.cues
      get('cueInstructions').textContent =
        'Check a replacement to approve it. Pinned intervals stay untouched. Each drawing holds for its cue duration.'
      for (const label of new Set(cues.map(c => c.label))) {
        const group = document.createElement('label')
        const sel = document.createElement('select')
        group.textContent = label
        sel.add(new Option('Choose drawing', ''))
        for (const item of row.library) sel.add(new Option(item.name, item.id))
        const matches = row.library.filter(item => item.name.toLowerCase() === label.toLowerCase())
        const match =
          matches.find(item => item.name === label) ?? (matches.length === 1 ? matches[0] : null)
        const suggestion = suggested ? row.library[{ Rest: 0, Open: 1, Wide: 2 }[label]] : null
        sel.value = match?.id ?? suggestion?.id ?? ''
        mapping.set(label, sel.value)
        sel.onchange = () => {
          mapping.set(label, sel.value)
          preview()
        }
        group.append(sel)
        map.append(group)
      }
      preview()
    } catch (e) {
      warn(e)
    }
  }
  rate.oninput = offset.oninput = () => {
    approved.clear()
    preview()
  }
  get('cueAll').onclick = () => {
    for (const { id } of eligible) {
      approved.add(id)
      excluded.delete(id)
    }
    preview()
  }
  get('cueClear').onclick = () => {
    approved.clear()
    for (const { id } of eligible) excluded.add(id)
    preview()
  }
  get('cueLoad').onclick = () => file.click()
  for (const [i, key] of ['audio', 'audio2'].entries()) {
    if (project[key]) get('cueTrack').add(new Option(i + 1 + ' · ' + project[key].name, key))
  }
  if (!project.audio) {
    get('cueTrack').add(new Option('Import WAV first', ''))
    get('cueAnalyze').disabled = true
  } else if (row.library.length < 3) get('cueWide').value = ''
  get('cueAnalyze').onclick = () => {
    try {
      const gate = get('cueGate').valueAsNumber,
        wide = get('cueWide').value === '' ? null : get('cueWide').valueAsNumber
      const {
        levels,
        cues: result,
        fps
      } = levelCues(project, row, {
        gate,
        wide,
        lane: get('cueTrack').value,
        hold: get('cueHold').valueAsNumber
      })
      load(JSON.stringify({ cues: result, fps }), true)
      const chart = get('cueLevels')
      chart.hidden = false
      const ctx = chart.getContext('2d')
      ctx.clearRect(0, 0, chart.width, chart.height)
      const step = chart.width / project.length
      const pins = new Set(row.cuePins ?? [])
      for (const { frame, db } of levels) {
        ctx.fillStyle = pins.has(frame)
          ? '#f5aada'
          : db < gate
            ? '#64768a'
            : wide !== null && db >= wide
              ? '#ffba60'
              : '#82ccd1'
        const h = Math.max(2, chart.height * (1 + db / 96))
        ctx.fillRect((frame - 1) * step, chart.height - h, step * 0.95, h)
      }
      get('cuePeak').textContent =
        'Peak frame level ' +
        Math.max(...levels.map(l => l.db)).toFixed(1) +
        ' dBFS · ' +
        result.length +
        ' holds. Pink marks protected frames. Clear Wide for two shapes.'
      get('cueInstructions').textContent =
        'Check the suggested drawings and review replacements before applying. Pink frames stay protected.'
    } catch (error) {
      get('cuePeak').textContent = error.message
      get('cueLevels').hidden = true
      apply.disabled = true
      list.replaceChildren()
      map.replaceChildren()
      get('cueAll').hidden = get('cueClear').hidden = true
      status.textContent = ''
      cues = undefined
    }
  }
  file.onchange = async () => {
    const source = file.files[0]
    file.value = ''
    if (!source) return
    try {
      requireValue(source.size <= 262144, 'Choose cue data up to 256 KiB.')
      const text = await source.text()
      if (dialog.open) load(text)
    } catch (e) {
      warn(e)
    }
  }
  get('cueSample').onclick = () => {
    const cues = [3, 7, 11, 15, 19, 23]
      .filter(n => n <= project.length - 1)
      .map((start, i) => ({
        start,
        duration: 2,
        label: row.library[(i + 1) % row.library.length].name
      }))
    load(JSON.stringify({ fps: project.fps, cues }))
  }
  get('cueCancel').onclick = () => dialog.close()
  apply.onclick = () => {
    try {
      commit(applyCues(project, index, options(), mapping, accepted))
      dialog.close()
    } catch (e) {
      warn(e)
    }
  }
  dialog.showModal()
}
