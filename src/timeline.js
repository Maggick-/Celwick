import { frames, hasArt, clamp } from './model.js'
import { icon } from './icons.js'
import { selection, source, moveRange, planMove, holdAt, advanceCel, rangeTracks } from './timing.js'
import { cueEditor } from './cues.js'
import { roles } from './retakes.js'

const byId = id => document.getElementById(id)
const rangeText = range => (range.start === range.end ? String(range.start) : range.start + '–' + range.end)

export function timeline({ select, seek, move, stop, commit, toast, camera }) {
  const tracks = byId('tracks'),
    grid = byId('grid'),
    zoom = byId('density')
  const bar = byId('timingBar')
  const notice = toast || (() => {})
  let project, index, frame, drag, step, offset, range
  let increment = 0,
    start = 1,
    end = null,
    speed = 1
  const bounds = () => ({ start, end: end ?? project.length, speed })
  const x = f => (f - 0.5) * step
  const frameAt = (clientX, limit = true) => {
    const n = Math.floor((clientX - grid.getBoundingClientRect().left - offset) / step) + 1
    return limit ? clamp(n, 1, project.length) : n
  }
  const layout = () => {
    if (!project) return
    const detail = {
      step,
      offset,
      scrollLeft: tracks.scrollLeft,
      length: project.length,
      width: tracks.clientWidth
    }
    tracks.dispatchEvent(new CustomEvent('timinglayout', { detail }))
  }
  tracks.addEventListener('scroll', layout)
  bar.innerHTML =
    '<button id="sheetToggle" title="Show exposure sheet" popovertarget="timingSheet">' +
    icon('frame', 15) +
    'X-sheet</button><button data-action="retakes" id="retakeOpen" title="Mark poses, paste cycles, stretch time, adjust strokes and print timing">Timing…</button>' +
    '<div class="tGroup" id="cueTools"><button id="cueOpen" title="Map CSV or JSON timing to saved drawings">Cues…</button>' +
    '<button id="cuePin" title="Protect this hold from cue imports">Pin</button></div>' +
    '<div class="tGroup" id="stepGroup"><span>Step</span>' +
    [0, 1, 2, 4]
      .map(
        n =>
          '<button data-step="' +
          n +
          '" title="' +
          (n
            ? 'F6 or F7 advances ' + n + ' frame' + (n === 1 ? '' : 's') + ' and protects existing cels'
            : 'Turn off auto-advance') +
          '">' +
          (n || 'Off') +
          '</button>'
      )
      .join('') +
    '</div><span id="holdInfo"></span>' +
    '<div class="tGroup" id="timingRange" title="Shift-drag across layers to select drawings. Include motion with + Keys, or start on a diamond for motion only. Drag the selection or use Alt + Left / Right.">' +
    '<button id="rangeMotion" title="Include motion keys on the selected layers" hidden>+ Keys</button>' +
    '<button id="nudgeBack" aria-label="Nudge selection left" title="Nudge left (Alt + Left)">' +
    icon('prev', 13) +
    '</button>' +
    '<span id="rangeInfo" role="status"></span>' +
    '<button id="nudgeAhead" aria-label="Nudge selection right" title="Nudge right (Alt + Right)">' +
    icon('next', 13) +
    '</button></div>' +
    '<div id="reviewBounds" class="tGroup">' +
    '<button id="inPoint" title="Set in point at playhead (Shift + I)"></button>' +
    '<button id="outPoint" title="Set out point at playhead (Shift + O)"></button>' +
    '<button id="clearPoints" aria-label="Reset playback range" title="Reset playback range (Shift + X)">' +
    icon('undo', 14) +
    '</button>' +
    '<button id="halfSpeed" title="Preview at half speed">½×</button></div>'
  const sheet = createSheet(selectSheet)
  const cues = cueEditor({ state: () => ({ project, index, frame }), commit, stop, notice })
  byId('rangeMotion').onclick = () => {
    if (range?.track !== 'cels') return
    range.motion = !range.motion
    highlight()
  }
  const pressed = (button, on) => {
    button.classList.toggle('active', on)
    button.setAttribute('aria-pressed', String(on))
  }
  function controls() {
    const limits = bounds()
    byId('inPoint').textContent = 'In ' + limits.start
    byId('outPoint').textContent = 'Out ' + limits.end
    byId('inPoint').classList.toggle('active', start !== 1)
    byId('outPoint').classList.toggle('active', limits.end !== project.length)
    byId('clearPoints').disabled = start === 1 && end === null
    pressed(byId('halfSpeed'), speed === 0.5)
    bar.querySelectorAll('[data-step]').forEach(b => pressed(b, +b.dataset.step === increment))
    const loop = byId('reviewSpan')
    loop.hidden = start === 1 && limits.end === project.length
    loop.style.left = (start - 1) * step + 'px'
    loop.style.width = (limits.end - start + 1) * step + 'px'
  }
  function setPoint(which) {
    stop()
    if (which === 'start') {
      start = frame
      if (end !== null && end < start) end = start
    } else if (which === 'end') {
      end = frame
      if (start > end) start = end
    } else {
      start = 1
      end = null
    }
    controls()
  }
  bar.querySelectorAll('[data-step]').forEach(
    b =>
      (b.onclick = () => {
        increment = +b.dataset.step
        controls()
      })
  )
  byId('inPoint').onclick = () => setPoint('start')
  byId('outPoint').onclick = () => setPoint('end')
  byId('clearPoints').onclick = () => setPoint()
  byId('halfSpeed').onclick = () => {
    stop()
    speed = speed === 1 ? 0.5 : 1
    controls()
  }
  byId('nudgeBack').onclick = () => shift(-1)
  byId('nudgeAhead').onclick = () => shift(1)
  byId('sheetToggle').onclick = () => {
    stop()
    sheet.populate(project, index, frame)
  }

  function reset() {
    drag = null
    range = null
    increment = 0
    start = 1
    end = null
    speed = 1
    sheet.close()
    tracks.scrollTop = 0
  }
  function clear() {
    drag = null
    range = null
    highlight()
  }
  function advance(kind) {
    if (!increment || !['blank', 'duplicate'].includes(kind)) return false
    try {
      const result = advanceCel(project, index, frame, kind, increment)
      clear()
      commit(result.project, index, result.frame)
    } catch (err) {
      notice(err.message)
    }
    return true
  }
  function keydown(e) {
    if (e.ctrlKey || e.metaKey) return false
    const key = e.key.toLowerCase()
    if (e.altKey && range && ['arrowleft', 'arrowright'].includes(key)) {
      if (!drag) shift(key === 'arrowleft' ? -1 : 1)
    } else if (e.shiftKey && !e.altKey && ['i', 'o', 'x'].includes(key)) {
      setPoint({ i: 'start', o: 'end', x: 'reset' }[key])
    } else return false
    e.preventDefault()
    return true
  }

  function rebuild(p, i, f) {
    const reveal = index !== i || project?.layers[index]?.id !== p.layers[i].id
    if (
      range &&
      (index !== i ||
        range.end > p.length ||
        rangeTracks(range).some(
          ({ layer, track }) =>
            source(project, layer)?.[track] !== source(p, layer)?.[track] ||
            source(project, layer)?.id !== source(p, layer)?.id
        ))
    ) {
      range = null
      drag = null
    }
    project = p
    index = i
    frame = f
    start = Math.min(start, p.length)
    if (end !== null) end = Math.min(end, p.length)
    offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--names'))
    step = Math.max(10, Math.min(58, (tracks.clientWidth - offset) / p.length)) + Number(zoom.value) * 0.38
    grid.style.setProperty('--tick', step + 'px')
    grid.style.width = offset + step * p.length + 'px'
    let html =
      '<div class="ruler"><div class="trackName">Layers<button data-action="addLayer" title="New layer">' +
      icon('add', 15) +
      '</button></div><div class="lane"><span id="reviewSpan"></span>'
    const stride = step < 16 ? 8 : step < 31 ? 4 : 2
    for (let n = 1; n <= p.length; n++) {
      if (n === 1 || !(n % stride))
        html += '<span class="tick" style="left:' + (n - 1) * step + 'px">' + n + '</span>'
    }
    html += '<div id="marker"></div></div></div>'
    function track(row, idx) {
      const cam = idx === -1
      html +=
        '<div class="track' +
        (idx === index ? ' selected' : '') +
        (cam ? ' cameraTrack' : '') +
        '" data-row="' +
        idx +
        '" style="--tint:' +
        (cam ? '#ffc061' : row.color) +
        '"><div class="trackName' +
        (idx === index ? ' current' : '') +
        '"><span></span>' +
        (row.locked ? icon('lock', 13) : '') +
        '</div><div class="lane' +
        (row.visible === false ? ' muted' : '') +
        '">'
      const keys = frames(row.cels || {})
      for (const n of frames(row.opacityKeys || {}))
        html += '<span class="opacityTick" style="left:' + x(n) + 'px"></span>'
      if (!cam) {
        for (const [n, m] of Object.entries(row.marks || {})) {
          if (m.role && Object.hasOwn(roles, m.role))
            html +=
              '<span class="poseFlag ' +
              m.role +
              '" style="left:' +
              x(+n) +
              'px">' +
              roles[m.role].slice(0, 1) +
              '</span>'
        }
        for (const n of row.onion?.tags || []) {
          html += '<span class="onionTagMark" style="left:' + x(n) + 'px"></span>'
        }
        for (const c of row.chain?.contacts || []) {
          html +=
            '<span class="contactMark ' +
            (c.prop ? 'tracked' : 'fixed') +
            '" style="left:' +
            ((c.first - 1) * step + 1) +
            'px;width:' +
            ((c.last - c.first + 1) * step - 2) +
            'px"></span>'
        }
      }
      for (const n of row.cuePins || []) {
        html +=
          '<span class="cuePinMark" style="left:' + (n - 1) * step + 'px;width:' + step + 'px"></span>'
      }
      keys.forEach((n, j) => {
        const span = (keys[j + 1] || p.length + 1) - n
        const has = hasArt(row.cels[n])
        if (has)
          html +=
            '<div class="exposure" style="left:' +
            ((n - 1) * step + 1) +
            'px;width:' +
            (span * step - 2) +
            'px"></div>'
        html +=
          '<span class="dot' +
          (has ? '' : ' blank') +
          '" data-track="cels" data-at="' +
          n +
          '" style="left:' +
          x(n) +
          'px" title="' +
          (has ? 'Drawing' : 'Blank cel') +
          ' · ' +
          span +
          'f"></span>'
      })
      for (const n of frames(row.keys))
        html +=
          '<span class="diamond" data-track="keys" data-at="' +
          n +
          '" style="left:' +
          x(n) +
          'px" title="' +
          (cam ? 'Camera' : 'Motion') +
          ' key · ' +
          n +
          '"></span>'
      html += '</div></div>'
    }
    if (p.camera && frames(p.camera.keys).length) track(p.camera, -1)
    p.layers.forEach(track)
    grid.innerHTML = html + '<div id="playhead"></div>'
    grid.querySelectorAll('[data-row]').forEach(el => {
      const n = +el.dataset.row
      el.querySelector('.trackName span').textContent = n === -1 ? 'Camera' : p.layers[n].name
      if (n >= 0)
        el.querySelector('.trackName').title =
          'Ctrl or ⌘ click to add or remove this layer from a timing range'
    })
    if (reveal) {
      const selected = grid.querySelector('.track.selected')
      const header =
        grid.querySelector('.ruler').offsetHeight + (grid.querySelector('.cameraTrack')?.offsetHeight || 0)
      if (selected.offsetTop < tracks.scrollTop + header) tracks.scrollTop = selected.offsetTop - header
      else if (selected.offsetTop + selected.offsetHeight > tracks.scrollTop + tracks.clientHeight)
        tracks.scrollTop = selected.offsetTop + selected.offsetHeight - tracks.clientHeight
    }
    controls()
    highlight()
    playhead(f)
    layout()
    if (sheet.open()) sheet.populate(project, index, frame)
  }
  function playhead(f) {
    frame = f
    const pos = x(f)
    byId('marker').style.left = pos + 'px'
    byId('marker').textContent = f
    byId('playhead').style.left = offset + pos + 'px'
    grid.querySelector('.cameraTrack')?.style.setProperty('--cursor', pos - 1 + 'px')
    const hold = holdAt(project.layers[index], frame, project.length)
    cues.refresh(hold)
    byId('holdInfo').textContent = hold ? 'Hold ' + hold.duration + 'f' : 'No cel'
    byId('holdInfo').title = hold
      ? 'Drawing exposed on frames ' + rangeText(hold)
      : 'No drawing is exposed here.'
    if (pos < tracks.scrollLeft || offset + pos + step / 2 > tracks.scrollLeft + tracks.clientWidth + 1)
      tracks.scrollLeft = Math.max(0, pos - tracks.clientWidth * 0.32)
    if (sheet.open()) sheet.focusFrame(range?.layer === -1 ? -1 : index, f)
  }

  function highlight(delta = 0) {
    grid.querySelectorAll('.rangeBox').forEach(el => el.remove())
    const info = byId('rangeInfo')
    byId('nudgeBack').disabled = byId('nudgeAhead').disabled = !range
    byId('timingRange').classList.toggle('chosen', !!range)
    byId('rangeMotion').hidden = range?.track !== 'cels'
    pressed(byId('rangeMotion'), !!range?.motion)
    info.classList.remove('blocked')
    info.textContent = 'Shift-drag range'
    if (!range) return
    const count = range.layers?.length ?? 1
    info.textContent =
      (range.track === 'keys' ? 'Keys ' : 'Cels ') + rangeText(range) + (count > 1 ? ' × ' + count : '')
    const target = { ...range, start: range.start + delta, end: range.end + delta }
    let plans
    if (delta) {
      try {
        plans = planMove(project, range, delta).plans
        info.textContent = '→ ' + rangeText(target)
      } catch {
        info.classList.add('blocked')
        info.textContent = '× ' + rangeText(target)
      }
    }
    for (const [i, { layer, track }] of rangeTracks(range).entries()) {
      const lane = grid.querySelector('[data-row="' + layer + '"] .lane')
      if (!lane) continue
      const box = (start, suffix = '') => {
        const el = document.createElement('div')
        el.className = 'rangeBox ' + track + suffix
        el.style.left = (start - 1) * step + 'px'
        el.style.width = (range.end - range.start + 1) * step + 'px'
        lane.append(el)
        return el
      }
      box(range.start)
      if (!delta || target.start < 1 || target.end > project.length) continue
      const preview = box(target.start, plans ? ' destination' : ' destination blocked')
      for (const n of plans?.[i].starts ?? []) {
        const ghost = document.createElement('i')
        ghost.style.left = x(n - range.start + 1) + 'px'
        preview.append(ghost)
      }
    }
  }

  function shift(delta, anchor = range?.start) {
    if (!range || !delta) return
    stop()
    try {
      const updated = moveRange(project, range, delta)
      if (commit) commit(updated.project, index, anchor + delta)
      else if (range.start === range.end && range.layer !== -1)
        move(range.track, range.start, range.start + delta)
      range = updated.destination
    } catch (err) {
      notice(err.message)
    }
    highlight()
  }
  function selectSheet(layer, n, track) {
    stop()
    if (layer < 0) camera?.()
    else select(layer)
    range = source(project, layer)[track][n] ? selection(layer, track, n) : null
    seek(n)
    highlight()
  }
  tracks.onpointerdown = e => {
    if (e.button !== 0 || e.target.closest('button') || drag) return
    stop()
    const row = e.target.closest('[data-row]')
    const lane = e.target.closest('.lane')
    const layer = row ? +row.dataset.row : null
    const { track, at } = e.target.dataset
    const from = +at || frameAt(e.clientX)
    if (row && !lane && (e.ctrlKey || e.metaKey) && range?.layer >= 0 && layer >= 0) {
      e.preventDefault()
      if (layer === range.layer) {
        notice('The starting layer stays selected. Escape clears the range.')
        return
      }
      const layers = new Set(range.layers ?? [range.layer])
      if (layers.has(layer)) layers.delete(layer)
      else layers.add(layer)
      range = { ...range, layers: [...layers] }
      highlight()
      return
    }
    // Selecting a layer can synchronously redraw the grid. A drag from any
    // selected lane keeps the original selection and its active layer intact.
    const inside =
      !e.shiftKey &&
      row &&
      range &&
      from >= range.start &&
      from <= range.end &&
      rangeTracks(range).some(t => t.layer === layer && (!track || t.track === track))
    if (!inside) {
      if (layer === -1) camera?.()
      else if (row) select(layer)
    }
    if (!lane) {
      clear()
      return
    }
    const channel = track || (layer === -1 ? 'keys' : 'cels')
    let mode = 'scrub'
    if (row && e.shiftKey) {
      mode = 'select'
      range = selection(layer, channel, from)
    } else if (inside) {
      mode = 'move'
    } else if (track) {
      mode = 'move'
      range = selection(layer, channel, from)
    } else range = null
    drag = { id: e.pointerId, from, mode, start: e.clientX, startY: e.clientY, delta: 0 }
    tracks.setPointerCapture(e.pointerId)
    highlight()
    seek(from)
    e.preventDefault()
  }
  tracks.onpointermove = e => {
    if (drag?.id !== e.pointerId) return
    if (Math.abs(e.clientX - drag.start) > 3 || Math.abs(e.clientY - drag.startY) > 3) drag.moved = true
    if (!drag.moved) return
    const n = frameAt(e.clientX)
    if (drag.mode === 'move') {
      const rect = tracks.getBoundingClientRect()
      if (e.clientX < rect.left + offset + 6) tracks.scrollLeft -= step
      else if (e.clientX > rect.right - 12) tracks.scrollLeft += step
      drag.delta = frameAt(e.clientX, false) - drag.from
      highlight(drag.delta)
    } else {
      if (drag.mode === 'select') {
        range = selection(range.layer, range.track, drag.from, n)
        if (range.layer >= 0) {
          const rect = tracks.getBoundingClientRect()
          if (e.clientY > rect.bottom - 16) tracks.scrollTop += 8
          else if (e.clientY < rect.top + 40) tracks.scrollTop -= 8
          const row = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-row]')
          const last = Number(row?.dataset.row)
          if (last >= 0 && last !== range.layer) {
            range.layers = Array.from(
              { length: 1 + Math.abs(last - range.layer) },
              (_, i) => range.layer + i * Math.sign(last - range.layer)
            )
          }
        }
        highlight()
      }
      seek(n)
    }
  }
  tracks.onpointerup = e => {
    if (drag?.id !== e.pointerId) return
    const d = drag
    drag = null
    if (d.mode === 'move' && d.delta) shift(d.delta, d.from)
  }
  tracks.onlostpointercapture = tracks.onpointercancel = e => {
    if (drag?.id === e.pointerId) clear()
  }
  const refresh = () => {
    if (project) rebuild(project, index, frame)
  }
  zoom.addEventListener('input', refresh)
  new ResizeObserver(refresh).observe(tracks)
  byId('resize').onpointerdown = e => {
    e.target.setPointerCapture(e.pointerId)
    e.target.onpointermove = ev => {
      const min = 165 + (byId('audioBar')?.offsetHeight || 0)
      document.documentElement.style.setProperty(
        '--timeline',
        clamp(innerHeight - ev.clientY, min, innerHeight - 355) + 'px'
      )
    }
    e.target.onlostpointercapture = () => (e.target.onpointermove = null)
  }
  return { rebuild, playhead, bounds, advance, keydown, clear, reset, range: () => range }
}

// This is another view of the live tracks. No exposure data is duplicated.
function createSheet(choose) {
  const panel = document.createElement('section')
  panel.id = 'timingSheet'
  panel.popover = 'auto'
  panel.setAttribute('aria-label', 'Exposure sheet')
  panel.innerHTML =
    '<div><strong>Exposure sheet</strong><span>○ Blank &nbsp; │ Hold &nbsp; ◆ Motion</span><button aria-label="Close sheet">' +
    icon('close', 15) +
    '</button></div><div class="sheetScroll"><table></table></div>'
  document.body.append(panel)
  const table = panel.querySelector('table')
  const close = () => panel.hidePopover()
  const open = () => panel.matches(':popover-open')
  const label = byId('sheetToggle')
  const reveal = () =>
    table.querySelector('td.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  panel.ontoggle = () => {
    if (open()) reveal()
  }
  const focusFrame = (index, frame) => {
    table.querySelectorAll('.current').forEach(cell => cell.classList.remove('current'))
    const row = table.rows[frame]
    row?.classList.add('current')
    const cell = row?.querySelector('[data-col="' + index + '"]')
    cell?.classList.add('current')
    if (open()) reveal()
  }
  const populate = (p, index, frame) => {
    const layers = p.layers.map((row, i) => ({ row, i, firstUse: new Map() }))
    if (p.camera && frames(p.camera.keys).length) layers.unshift({ row: p.camera, i: -1 })
    let html = '<thead><tr><th>Frame</th>' + layers.map(() => '<th></th>').join('') + '</tr></thead><tbody>'
    for (let n = 1; n <= p.length; n++) {
      html += '<tr><th>' + n + '</th>'
      for (const { row, i, firstUse } of layers) {
        const cel = row.cels?.[n]
        const key = row.keys[n]
        if (cel && !firstUse.has(cel.id)) firstUse.set(cel.id, n)
        const mark = cel ? (hasArt(cel) ? firstUse.get(cel.id) : '○') : firstUse?.size ? '│' : ''
        html +=
          '<td data-col="' +
          i +
          '" class="' +
          (cel ? 'head' : '') +
          '">' +
          mark +
          (key ? '<b>◆</b>' : '') +
          '</td>'
      }
      html += '</tr>'
    }
    table.innerHTML = html + '</tbody>'
    layers.forEach(({ row, i }, j) => {
      const th = table.rows[0].cells[j + 1]
      th.textContent = th.title = i === -1 ? 'Camera' : row.name
      th.style.borderBottomColor = row.color || '#ffc061'
    })
    panel.style.bottom = innerHeight - label.getBoundingClientRect().top + 6 + 'px'
    panel.style.maxHeight = Math.max(120, label.getBoundingClientRect().top - 12) + 'px'
    focusFrame(index, frame)
  }
  panel.querySelector('button').onclick = close
  table.onclick = e => {
    const cell = e.target.closest('td')
    if (!cell) return
    const i = +cell.dataset.col
    choose(i, cell.parentNode.rowIndex, i === -1 || e.target.tagName === 'B' ? 'keys' : 'cels')
  }
  return { populate, close, open, focusFrame }
}
