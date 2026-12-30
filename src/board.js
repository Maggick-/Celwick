import {
  addSource,
  boardLimit,
  boardText,
  compile,
  newBoard,
  parseBoard,
  position,
  relink,
  reviewAudio,
  soundtrack
} from './sequence.js'
import { showSharedSets } from './sets18-board.js'
import { demo, parseProject, projectLimit } from './model.js'
import { paint, loadImages } from './render.js'
import { draft, saveFile } from './storage.js'
import { deliver } from './export.js'
import { windowDemo } from './window.js'
import { ravineDemo } from './ravine.js'
import { icon } from './icons.js'
import { reviewDialog, reviseField, states, freshReview } from './review.js'
import { editorialDialog } from './editorial.js'
import { contactSheet } from './contact.js'
import { queueDialog } from './queue.js'
import { makePreviewCache, fadeAt } from './cuts.js'
import { savedThumbnail, compareRevisions, cutTools } from './reel.js'

function screens(seq, cache) {
  const temp = document.createElement('canvas')
  const ctx = temp.getContext('2d')
  return (target, n, poster, preview = false) => {
    const { span, frame } = position(seq, n)
    const { width: w, height: h } = target.canvas
    target.clearRect(0, 0, w, h)
    const draw = (p, f, alpha) => {
      let picture = temp
      if (preview && cache.stats().mib) {
        const width = Math.ceil(p.width * cache.scale),
          height = Math.ceil(p.height * cache.scale)
        picture = cache.frame(p, f, width, height, () => {
          const c = Object.assign(document.createElement('canvas'), { width, height })
          if (cache.scale === 1) paint(c.getContext('2d'), p, f)
          else {
            if (temp.width !== p.width || temp.height !== p.height) {
              temp.width = p.width
              temp.height = p.height
            }
            paint(ctx, p, f)
            c.getContext('2d').drawImage(temp, 0, 0, width, height)
          }
          return c
        })
      } else {
        if (temp.width !== p.width || temp.height !== p.height) {
          temp.width = p.width
          temp.height = p.height
        }
        paint(ctx, p, f)
      }
      const k = Math.min(w / p.width, h / p.height)
      target.globalAlpha = alpha
      target.drawImage(picture, (w - p.width * k) / 2, (h - p.height * k) / 2, p.width * k, p.height * k)
    }
    const cross = poster === undefined && fadeAt(seq, n, span)
    target.save()
    if (cross) {
      draw(cross.left.project, cross.a, 1 - cross.weight)
      target.globalCompositeOperation = 'lighter'
      draw(cross.right.project, cross.b, cross.weight)
    } else draw(span.project, poster ?? frame, 1)
    target.restore()
  }
}

const markup = `
<div class="cutHead">
 <h2>Sequence</h2><input id="boardTitle" aria-label="Sequence name" type="text" maxlength="80">
 <span id="cutStats"></span>
 <div class="right">
 <button id="boardLoad">Open…</button><button id="boardSave">Save as…</button>
 <button id="boardOtio" title="Exchange a timeline and export proxies">OTIO…</button><button id="boardPDF" class="secondary">Contact PDF</button>
 <button id="boardClose" aria-label="Close sequence"></button></div>
</div>
<div class="cutView">
 <div class="cutScreen"><canvas id="cutStage"></canvas></div>
 <section id="cutDetail">
   <small id="cutLabel"></small><h2 id="cutName"></h2><p id="cutSource"></p>
   <button id="cutReview" title="Review this shot and inspect revision history"></button>
   <div class="fxLine"><button id="cutSets">Sets…</button><button id="cutToolsOpen" class="secondary">Edit & playback…</button><button id="cutCompare" title="Compare the current thumbnail with the last approval">Compare</button></div>
   <div class="pair"><label class="field">In<input type="number" id="cutIn" min="1"></label><label class="field">Out<input type="number" id="cutOut" min="1"></label></div>
   <label class="field">Shot notes<textarea maxlength="500" rows="2" id="cutNote" placeholder="Action, dialogue or timing…"></textarea></label>
   <div class="fxLine"><button id="cutEdit" class="secondary">Edit shot</button><button id="cutLink" title="Replace every cut using this source">Relink…</button></div>
   <button id="cutUpdate" title="Replace this source everywhere in the sequence">Update from current scene</button>
 </section>
</div>
<div class="cutTransport">
 <button id="cutPlay" aria-label="Play sequence"></button><strong id="cutClock"></strong><input type="range" min="1" aria-label="Sequence frame" id="cutScrub">
 <button id="cutPoster" title="Use this frame on the cut card and printed contact sheet">Set thumbnail</button>
 <button id="cutPending" title="Jump to the next cut awaiting approval"></button>
 <label><input type="checkbox" id="cutSound" checked>Sound</label>
</div>
<div id="cutStrip" aria-label="Cuts"></div>
<div class="cutControls">
 <button id="cutAdd" class="secondary">+ Current scene</button><button id="cutImport">+ Project…</button>
 <button id="cutCopy">Duplicate</button><button id="cutLeft" aria-label="Earlier">←</button><button id="cutRight" aria-label="Later">→</button><button id="cutRemove">Remove</button><button id="cutUndo">Undo</button>
 <div class="right"><button id="cutExample">Try example</button><button id="cutQueue">Queue…</button><button id="cutBatch" class="secondary">Batch PNG</button><button id="cutWeb" class="primary">Review WebM</button></div>
</div>
<div id="cutMessage" role="status"></div>
<input hidden type="file" accept=".celwick,.json" id="cutFile">
<input hidden type="file" accept=".celboard" id="boardFile">
<div id="cutWait" hidden><h2>Rendering sequence</h2><progress max="1"></progress><button class="secondary">Cancel</button></div>`

// Work on a separate board. Source snapshots never alias mutable editor state.
export async function showBoard(active, edit, dirty) {
  const dlg = document.createElement('dialog')
  dlg.id = 'sequence'
  dlg.innerHTML = markup
  const el = id => dlg.querySelector('#' + id)
  let board,
    seq,
    draw,
    selected = 0,
    current = 1,
    player,
    audio,
    job,
    linking = false,
    version = 0,
    busy = false
  const history = []
  const cache = makePreviewCache(96, c => {
    c.width = 0
  })
  const status = text => (el('cutMessage').textContent = text)
  const report = err => status(err.message)
  const existing = await draft(undefined, 'board')
  board = existing ? parseBoard(existing) : addSource(newBoard(), active)
  async function prepare(data) {
    await loadImages({
      layers: data.sources.flatMap(s => s.project.layers),
      stage: { images: data.sources.flatMap(s => s.project.stage?.images || []) }
    })
  }
  await prepare(board)
  document.body.append(dlg)
  el('boardClose').innerHTML = icon('close')
  const playButton = el('cutPlay')
  const stage = el('cutStage')
  const strip = el('cutStrip')
  function stop() {
    if (player) {
      cancelAnimationFrame(player.raf)
      player.src?.stop()
      player = null
    }
    playButton.innerHTML = icon('play')
  }
  function pick(i) {
    selected = i
    const span = seq.spans[i]
    Array.from(strip.children).forEach((c, k) => c.classList.toggle('chosen', k === i))
    strip.children[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    for (const id of [
      'cutLeft',
      'cutRight',
      'cutCopy',
      'cutRemove',
      'cutPlay',
      'cutScrub',
      'cutPoster',
      'cutQueue',
      'boardPDF',
      'cutBatch',
      'cutWeb'
    ])
      el(id).disabled = !span
    el('cutLeft').disabled = i <= 0
    el('cutRight').disabled = i + 1 >= seq.spans.length
    el('cutUndo').disabled = !history.length
    el('cutDetail').hidden = !span
    if (!span) return
    const count = board.cuts.filter(c => c.id === span.id).length
    el('cutLabel').textContent =
      'SHOT ' + String(i + 1).padStart(2, '0') + '   /   ' + (span.end - span.start + 1) + ' FRAMES'
    el('cutName').textContent = span.project.name
    el('cutSource').textContent =
      span.label + ' · ' + span.project.fps + ' fps · ' + count + ' linked cut' + (count === 1 ? '' : 's')
    el('cutIn').max = el('cutOut').max = span.project.length
    el('cutIn').value = span.first
    el('cutOut').value = span.last
    el('cutNote').value = span.note
    el('cutReview').dataset.state = span.review.state
    el('cutCompare').disabled =
      !span.approval && !seq.spans.some(s => s.approval && s.review.number !== s.approval.number)
    el('cutToolsOpen').textContent =
      (span.dissolve
        ? 'Dissolve ' + (span.dissolve.before + span.dissolve.after) + 'f'
        : 'Edit & playback') +
      (seq.stem ? ' ♪' : '') +
      '…'
    el('cutToolsOpen').title = 'Set a dissolve, add a WAV stem and manage preview cache'
    el('cutReview').textContent = 'r' + span.review.number + ' · ' + states[span.review.state]
    el('cutReview').title = span.review.comment || 'Set approval, write a review or see previous revisions'
  }
  function show(n) {
    current = n
    el('cutScrub').value = n
    el('cutScrub').style.setProperty('--pos', ((n - 1) / Math.max(1, seq.length - 1)) * 100 + '%')
    el('cutClock').textContent = n + ' / ' + seq.length
    if (!seq.length) return
    const i = seq.spans.findIndex(s => s.end >= n)
    if (i !== selected) pick(i)
    draw(stage.getContext('2d'), n, undefined, true)
  }
  function rebuild(i = selected) {
    stop()
    seq = compile(board)
    draw = screens(seq, cache)
    el('boardTitle').value = board.name
    el('cutStats').textContent =
      seq.width +
      ' × ' +
      seq.height +
      '  ·  ' +
      seq.fps +
      ' fps  ·  ' +
      (seq.length / seq.fps).toFixed(2) +
      ' s'
    stage.width = seq.width
    stage.height = seq.height
    el('cutScrub').max = Math.max(1, seq.length)
    const pending = seq.spans.filter(s => s.review.state !== 'approved').length
    el('cutPending').disabled = !pending
    el('cutPending').textContent = pending
      ? pending + ' pending →'
      : seq.length
        ? 'All approved'
        : 'No cuts'
    strip.replaceChildren()
    seq.spans.forEach((s, index) => {
      const card = document.createElement('button')
      card.innerHTML = '<canvas width="252" height="142"></canvas><span></span><small></small>'
      card.title = s.note || s.project.name
      card.querySelector('span').textContent = String(index + 1).padStart(2, '0') + '   ' + s.project.name
      card.lastChild.textContent = (s.dissolve ? '↝ ' : '') + (s.end - s.start + 1) + 'f'
      const tag = document.createElement('b')
      tag.dataset.state = s.review.state
      tag.textContent = 'r' + s.review.number + ' · ' + states[s.review.state]
      card.append(tag)
      draw(card.firstChild.getContext('2d'), s.start, s.poster ?? s.first)
      card.onclick = () => {
        stop()
        show(s.start)
      }
      strip.append(card)
    })
    if (!seq.length) strip.textContent = 'Add a scene or import a project to start a sequence.'
    pick(Math.max(0, Math.min(i, seq.spans.length - 1)))
    show(seq.spans[selected]?.start || 0)
  }
  function change(next, i = selected, remember = true) {
    if (busy) return
    try {
      const data = boardText(next)
      if (remember) {
        history.push({ board, selected })
        if (history.length > 20) history.shift()
      }
      board = next
      rebuild(i)
      const v = ++version
      status('Saving locally…')
      draft(data, 'board')
        .then(() => {
          if (v === version)
            status('Saved locally · Save as… keeps a portable copy with the source projects.')
        })
        .catch(report)
    } catch (err) {
      rebuild()
      report(err)
    }
  }
  async function replace(next, i) {
    stop()
    busy = true
    try {
      await prepare(next)
      busy = false
      change(next, i)
    } catch (err) {
      report(err)
    } finally {
      busy = false
    }
  }
  function patch(field, value) {
    const cuts = board.cuts.map((c, i) => (i === selected ? reviseField(c, field, value) : c))
    change({ ...board, cuts })
  }
  el('cutIn').onchange = e => patch('first', +e.target.value)
  el('cutOut').onchange = e => patch('last', +e.target.value)
  el('cutNote').onchange = e => patch('note', e.target.value)
  for (const id of ['cutNote', 'cutIn', 'cutOut', 'boardTitle']) el(id).onfocus = stop
  el('cutReview').onclick = () => {
    stop()
    const i = selected
    reviewDialog(board.cuts[i], seq.spans[i].project.name, updated => {
      if (
        updated.review.state === 'approved' ||
        (updated.review.number > seq.spans[i].review.number &&
          updated.review.history[0]?.state === 'approved')
      )
        updated.approval = savedThumbnail(seq.spans[i], draw)
      change({ ...board, cuts: board.cuts.map((c, k) => (k === i ? updated : c)) }, i)
    })
  }
  el('cutSets').onclick = () => {
    stop()
    showSharedSets(board, selected, replace)
  }
  el('cutToolsOpen').onclick = () => {
    stop()
    cutTools(board, seq, selected, change, cache)
  }
  el('cutCompare').onclick = () => {
    stop()
    compareRevisions(seq, selected, draw, show)
  }
  el('cutPending').onclick = () => {
    stop()
    for (let step = 1; step <= seq.spans.length; step++) {
      const s = seq.spans[(selected + step) % seq.spans.length]
      if (s.review.state !== 'approved') return show(s.start)
    }
  }
  el('cutPoster').onclick = () => {
    stop()
    const n = current
    const { frame } = position(seq, n)
    patch('poster', frame)
    show(n)
  }
  el('boardOtio').onclick = () => {
    stop()
    editorialDialog(board, replace)
  }
  el('boardTitle').onchange = e => change({ ...board, name: e.target.value.trim() || board.name })
  el('cutScrub').oninput = e => {
    stop()
    show(+e.target.value)
  }
  el('cutUndo').onclick = () => {
    if (!history.length || busy) return
    const old = history.pop()
    change(old.board, old.selected, false)
  }
  function reorder(step) {
    const cuts = [...board.cuts]
    cuts.splice(selected + step, 0, ...cuts.splice(selected, 1))
    change({ ...board, cuts }, selected + step)
  }
  el('cutLeft').onclick = () => reorder(-1)
  el('cutRight').onclick = () => reorder(1)
  el('cutCopy').onclick = () => {
    const cuts = [...board.cuts]
    const { approval, dissolve, ...copy } = cuts[selected]
    cuts.splice(selected + 1, 0, { ...copy, review: freshReview() })
    change({ ...board, cuts }, selected + 1)
  }
  el('cutRemove').onclick = () => {
    const cuts = board.cuts.filter((_, i) => i !== selected)
    change({ ...board, cuts, sources: board.sources.filter(s => cuts.some(c => c.id === s.id)) })
  }
  el('cutAdd').onclick = () => change(addSource(board, active), board.cuts.length)
  el('cutUpdate').onclick = () => {
    try {
      change(relink(board, board.cuts[selected].id, active))
    } catch (e) {
      report(e)
    }
  }
  el('cutImport').onclick = () => {
    stop()
    linking = false
    el('cutFile').click()
  }
  el('cutLink').onclick = () => {
    stop()
    linking = true
    el('cutFile').click()
  }
  el('boardLoad').onclick = () => {
    stop()
    el('boardFile').click()
  }
  for (const id of ['cutFile', 'boardFile'])
    el(id).onchange = async e => {
      const file = e.target.files[0]
      e.target.value = ''
      if (!file) return
      try {
        const openBoard = id === 'boardFile'
        if (file.size > (openBoard ? boardLimit : projectLimit)) throw Error('File exceeds the size limit.')
        const text = await file.text()
        if (openBoard) return await replace(parseBoard(text), 0)
        const project = parseProject(text)
        if (linking) await replace(relink(board, board.cuts[selected].id, project, file.name), selected)
        else await replace(addSource(board, project, file.name), board.cuts.length)
      } catch (err) {
        report(err)
      }
    }
  el('boardSave').onclick = async () => {
    stop()
    try {
      if (
        await saveFile({ name: board.name + '.celboard', data: new TextEncoder().encode(boardText(board)) })
      )
        status('Portable sequence saved.')
    } catch (err) {
      report(err)
    }
  }
  el('cutExample').onclick = () => {
    let next = { ...newBoard(), name: 'Over the pass' }
    const notes = [
      'Establish the ridge and direction of wind.',
      'A gust through the open shutters.',
      'Hold the landing for the cut.'
    ]
    for (const project of [demo(), windowDemo(), ravineDemo()]) {
      next = addSource(next, project)
      next.cuts.at(-1).note = notes[next.cuts.length - 1]
    }
    change(next, 0)
  }
  el('cutEdit').onclick = () => {
    if (busy) return
    stop()
    if (
      dirty &&
      !window.confirm(
        'Leave your unsaved scene and edit this shot? Save a copy first to keep the current scene.'
      )
    )
      return
    const { span, frame } = position(seq, current)
    dlg.close()
    edit(span.project, frame)
  }
  el('cutSound').onchange = stop
  playButton.onclick = async () => {
    if (player) return stop()
    try {
      if (current >= seq.length) show(1)
      const from = current
      const task = (player = {})
      playButton.innerHTML = icon('pause')
      let clock = () => performance.now() / 1000
      const pcm = el('cutSound').checked && soundtrack(seq)
      if (pcm) {
        audio ??= new AudioContext()
        await audio.resume()
        if (task !== player) return
        const buf = audio.createBuffer(2, pcm.length / 2, 48000)
        for (let i = 0; i < 2; i++) {
          const channel = buf.getChannelData(i)
          for (let j = 0; j < channel.length; j++) channel[j] = pcm[j * 2 + i] / 32768
        }
        task.src = audio.createBufferSource()
        task.src.buffer = buf
        task.src.connect(audio.destination)
        task.src.start(0, (from - 1) / seq.fps)
        clock = () => audio.currentTime
      }
      const start = clock()
      function tick() {
        const n = from + Math.floor((clock() - start) * seq.fps)
        if (n !== current) {
          cache.played(Math.min(n, seq.length) - current)
          show(Math.min(n, seq.length))
        }
        if (n > seq.length) return stop()
        task.raf = requestAnimationFrame(tick)
      }
      tick()
    } catch (e) {
      stop()
      report(e)
    }
  }
  async function render(format) {
    if (job || busy) return
    stop()
    job = new AbortController()
    el('cutWait').hidden = false
    el('cutWait').querySelector('h2').textContent =
      format === 'pdf' ? 'Making contact sheet' : 'Rendering sequence'
    const cancel = el('cutWait').querySelector('button')
    cancel.onclick = () => job?.abort()
    for (const item of dlg.children) if (item !== el('cutWait')) item.inert = true
    cancel.focus()
    try {
      if (format === 'pdf') {
        const file = await contactSheet(
          seq,
          draw,
          job.signal,
          v => (el('cutWait').querySelector('progress').value = v)
        )
        status((await saveFile(file)) ? 'Saved ' + file.name : 'Export cancelled.')
        return
      }
      const project = { ...seq }
      if (format === 'webm' && el('cutSound').checked) project.audio = reviewAudio(soundtrack(seq))
      const file = await deliver(
        {
          format,
          project,
          signal: job.signal,
          render: draw,
          entryName: n => {
            const i = seq.spans.findIndex(s => s.end >= n)
            return (
              'shot-' +
              String(i + 1).padStart(2, '0') +
              '/frame-' +
              String(n - seq.spans[i].start + 1).padStart(4, '0') +
              '.png'
            )
          },
          progress: v => (el('cutWait').querySelector('progress').value = v)
        },
        saveFile
      )
      status(file ? 'Exported ' + file : 'Export cancelled.')
    } catch (err) {
      status(job.signal.aborted ? 'Export cancelled.' : err.message)
    } finally {
      job = null
      el('cutWait').hidden = true
      for (const item of dlg.children) item.inert = false
    }
  }
  const queue = el('cutQueue')
  if (queue)
    queue.onclick = () => {
      stop()
      queueDialog(board, seq, draw).catch(report)
    }
  el('cutBatch').onclick = () => render('zip')
  el('boardPDF').onclick = () => render('pdf')
  el('cutWeb').onclick = () => render('webm')
  dlg.oncancel = e => {
    if (job) {
      e.preventDefault()
      job.abort()
    }
  }
  el('boardClose').onclick = () => dlg.close()
  dlg.onclose = () => {
    stop()
    audio?.close()
    cache.reset()
    dlg.remove()
  }
  dlg.onkeydown = e => {
    if (e.key === ' ' && !job && !e.target.matches('input,textarea,button')) {
      e.preventDefault()
      playButton.click()
    }
  }
  rebuild()
  status('Trim or rearrange shots. Duplicate creates a linked cut. Undo reverses a board edit.')
  dlg.showModal()
  if (!existing) await draft(boardText(board), 'board')
}
