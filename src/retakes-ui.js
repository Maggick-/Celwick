import { heldAt, frames, drawing } from './model.js'
import { markPose, roles, sheetPages, retake } from './retakes.js'
import { pdf } from './contact.js'
import { paint } from './render.js'

async function saveSheet(p, saveFile, status, signal) {
  const plans = sheetPages(p),
    pages = []
  const page = Object.assign(document.createElement('canvas'), { width: 1785, height: 2526 })
  const g = page.getContext('2d')
  g.scale(3, 3)
  const block = (x, y, w, h, c) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const label = (s, x, y, max, size = 9, c = '#16334e', weight = 400) => {
    g.fillStyle = c
    g.font = weight + ' ' + size + 'px "Segoe UI", sans-serif'
    g.fillText(s, x, y, max)
  }
  let size = 0
  for (const [i, plan] of plans.entries()) {
    signal.throwIfAborted()
    status.textContent = 'Rendering sheet ' + (i + 1) + ' / ' + plans.length
    block(0, 0, 595, 842, 'white')
    block(26, 20, 35, 4, '#edaa32')
    label('CELWICK    /    EXPOSURE SHEET', 26, 43, 220, 9, '#51718b', 700)
    label(p.name, 26, 69, 362, 18, '#152743', 600)
    label(p.fps + ' fps    •    Frames ' + plan.start + '–' + plan.lines.at(-1).frame, 405, 42, 162, 10)
    label('Page ' + (i + 1) + ' / ' + plans.length, 405, 64, 162, 10)
    block(26, 84, 543, 26, '#1d3851')
    label('Frame', 31, 101, 35, 9, 'white')
    for (const [j, col] of plan.cols.entries())
      label(plan.index + j + 1 + '  ' + col.name, 75 + j * 71, 101, 66, 9, 'white')
    label('Notes', 433, 101, 130, 9, 'white')
    const lineHeight = Math.min(34, 670 / plan.lines.length)
    plan.lines.forEach(({ frame, marker, camera, cells, notes }, k) => {
      const y = 110 + k * lineHeight
      block(26, y, 543, lineHeight, k % 2 ? '#f1f5f8' : '#fff')
      if ((frame - 1) % p.fps === 0) block(26, y, 543, 1, '#ffb74c')
      label(
        frame + (marker ? ' ●' : '') + (camera ? ' ◇' : ''),
        31,
        y + lineHeight * 0.7,
        39,
        9,
        '#173950',
        700
      )
      cells.forEach((c, j) => {
        const x = 75 + j * 71
        label(
          [c.cel, c.role?.slice(0, 1), c.name, c.key ? '◆' : ''].filter(Boolean).join(' '),
          x,
          y + lineHeight * 0.7,
          65,
          9,
          c.role ? '#9b4b16' : '#102740',
          c.role ? 700 : 400
        )
        block(x - 4, y, 0.5, lineHeight, '#dbe3ea')
      })
      label(notes.join('   /   '), 433, y + lineHeight * 0.67, 131, 8)
    })
    label(
      'K Key   •   B Breakdown   •   E Extreme   •   C Contact       ○ Blank     │ Hold     ◆ Motion     ◇ Camera     ● Sound',
      26,
      803,
      540,
      9
    )
    label(
      'Numbers refer to the first exposure of each drawing. Notes begin with the layer number.',
      26,
      820,
      540,
      8,
      '#567188'
    )
    const blob = await new Promise(done => page.toBlob(done, 'image/jpeg', 0.94))
    if (!blob || (size += blob.size) > 126 * 1024 * 1024)
      throw Error('Sheet too large. Print fewer layers or a shorter range.')
    pages.push(new Uint8Array(await blob.arrayBuffer()))
  }
  signal.throwIfAborted()
  return saveFile({ name: p.name + '-timing.pdf', data: pdf(pages) })
}

const actions = {
  mark: 'Pose marks',
  cycle: 'Paste cycle',
  stretch: 'Stretch',
  correct: 'Multi-frame',
  sheet: 'Print sheet'
}
export function retakePanel({ project: p, index, frame }, range, selected, commit, seek, saveFile) {
  const d = document.createElement('dialog')
  d.id = 'retake'
  d.innerHTML = `<div class="heading"><h2>Timing and retakes</h2><span></span></div>
 <div class="rtTabs"></div>
 <div class="rtColumns"><section>
 <div class="rtPreview"><canvas></canvas></div>
 <label class="rtScrub">Frame <input id="rtPlay" type="range" min="1"><output></output></label>
 <div id="rtSummary"></div><div id="rtFrames"></div>
 </section><section>
 <div id="rtRange">
 <div class="rtPair"><label>From<input type="number" id="rtFrom" min="1"></label><label>Through<input id="rtTo" type="number" min="1"></label></div>
 <label class="rtCheck"><input type="checkbox" id="rtMulti">All selected layers</label></div>
 <div data-operation="mark">
 <label>Pose type<select id="rtRole"><option value="">Unmarked</option></select></label>
 <label>Note for the sheet<input id="rtNote" maxlength="80" placeholder="e.g. Grip on rail"></label>
 <label>Show poses<select id="rtFilter"><option value="">All marked poses</option></select></label>
 <p>Marks attach to the start of a hold. Click a result to go to it. Onion tags stay independent.</p>
 </div><div data-operation="cycle">
 <label>Direction<select id="rtMode"><option value="forward">Forward</option><option value="reverse">Reverse</option><option value="swing">Ping-pong</option></select></label>
 <div class="rtPair"><label>Paste at<input type="number" id="rtDest" min="1"></label><label>Repeats<input type="number" id="rtCount" min="1" value="1"></label></div>
 <label class="rtCheck"><input type="checkbox" checked id="rtLink">Link to source drawings</label>
 <p>Ping-pong skips the turnaround frame on the return. The last drawing holds until the next exposure.</p>
 </div><div data-operation="stretch">
 <label>New length in frames<input id="rtDuration" type="number" min="1" max="480"></label>
 <label class="rtCheck"><input type="checkbox" id="rtKeys" checked>Move motion and opacity keys</label>
 <label class="rtCheck"><input type="checkbox" id="rtContacts" checked>Move contact boundaries</label>
 <label class="rtCheck"><input type="checkbox" id="rtMarks" checked>Move pose marks</label>
 <p>First and last frames map to the ends of the new span. Later keys stay at their original times. The shot can grow to fit.</p>
 </div><div data-operation="correct">
 <div class="rtPair"><label>Move X<input type="number" value="0" id="rtX"></label><label>Move Y<input type="number" value="0" id="rtY"></label></div>
 <label>Stroke<select id="rtStroke"><option value="-1">All strokes</option></select></label>
 <label>Center frame<input type="number" id="rtFocus"></label>
 <label class="rtCheck"><input type="checkbox" id="rtFade" checked>Taper toward both ends</label>
 <label class="rtCheck"><input type="checkbox" id="rtDetach">Detach affected shared drawings</label>
 <p>Stroke numbers follow drawing order. Scrub to check the same stroke across poses.</p>
 </div><div data-operation="sheet">
 <p>The PDF includes numbered drawings, pose types, notes, named mouth shapes, camera and motion keys, and sound markers.</p>
 <p>Up to five layers per page. All shot layers are included, even locked or hidden layers.</p>
 </div>
 </section></div>
 <div class="actions"><span role="status" id="rtStatus"></span><button id="rtCancel">Cancel</button><button class="primary" id="rtApply">Apply</button></div>`
  const row = p.layers[index],
    anchor = heldAt(row.cels, frame) ?? frame
  const layers = range?.layers || [index]
  const $ = id => d.querySelector('#rt' + id)
  d.querySelector('.heading span').textContent = row.name + ' · Frame ' + frame
  const input = id => +$(id).value
  const start = range?.layer >= 0 ? range.start : frame
  const end = range?.layer >= 0 ? range.end : Math.min(p.length, frame + 11)
  $('From').value = start
  $('To').value = end
  $('Dest').value = end + 1
  $('Duration').value = end - start + 1
  $('Focus').value = frame
  $('Multi').checked = layers.length > 1
  $('Multi').parentElement.hidden = layers.length < 2
  $('Play').value = frame
  for (const id of ['Role', 'Filter'])
    for (const [key, label] of Object.entries(roles)) $(id).add(new Option(label, key))
  $('Role').value = row.marks?.[anchor]?.role || ''
  $('Note').value = row.marks?.[anchor]?.note || ''
  drawing(row, frame)?.strokes.forEach((s, i) => $('Stroke').add(new Option(i + 1 + ' · ' + s.tool, i)))
  if (selected >= 0 && drawing(row, frame)?.strokes[selected]) $('Stroke').value = selected
  const canvas = d.querySelector('canvas')
  canvas.width = p.width
  canvas.height = p.height
  const ctx = canvas.getContext('2d')
  const controller = new AbortController()
  let op,
    next,
    pending = false
  function preview() {
    $('Play').max = next?.length || p.length
    $('Play').style.setProperty(
      '--pos',
      ((input('Play') - 1) * 100) / Math.max(1, +$('Play').max - 1) + '%'
    )
    d.querySelector('output').textContent = $('Play').value
    paint(ctx, next || p, input('Play'))
  }
  function update() {
    if (pending) return
    next = null
    $('Status').textContent = ''
    $('Frames').replaceChildren()
    $('Summary').textContent = ''
    $('Apply').disabled = false
    try {
      if (op === 'mark') {
        const marks = row.marks || {}
        for (const n of frames(marks)) {
          const m = marks[n]
          if ($('Filter').value && $('Filter').value !== m.role) continue
          const b = document.createElement('button')
          b.textContent = [n, roles[m.role], m.note].filter(Boolean).join(' · ')
          b.onclick = () => {
            d.close()
            seek(n)
          }
          $('Frames').append(b)
        }
        $('Summary').textContent =
          'Frame ' + anchor + ' · ' + $('Frames').childElementCount + ' matching marks'
        next = markPose(p, index, frame, $('Role').value, $('Note').value)
      } else if (op === 'sheet') {
        $('Summary').textContent =
          p.length + ' frames   ·   ' + p.fps + ' fps   ·   ' + sheetPages(p).length + ' A4 pages'
      } else {
        const targets = $('Multi').checked ? layers : [index]
        const result = retake(p, targets, {
          action: op,
          start: input('From'),
          end: input('To'),
          mode: $('Mode').value,
          dest: input('Dest'),
          repeats: input('Count'),
          linked: $('Link').checked,
          duration: input('Duration'),
          keys: $('Keys').checked,
          contacts: $('Contacts').checked,
          marks: $('Marks').checked,
          focus: input('Focus'),
          dx: input('X'),
          dy: input('Y'),
          stroke: input('Stroke'),
          fade: $('Fade').checked,
          detach: $('Detach').checked
        })
        next = result.project
        $('Summary').textContent =
          result.count +
          ' changes   ·   ' +
          targets.length +
          ' layers   ·   ' +
          next.length +
          ' frames' +
          (result.shared ? '   ·   ' + result.shared + ' detached' : '')
        const chosen = next.layers[index]
        for (const n of frames(chosen.cels)) {
          if (n < (op === 'cycle' ? input('Dest') : input('From')) || n > result.final) continue
          const b = document.createElement('button')
          b.textContent = n + (chosen.marks?.[n]?.role ? ' · ' + roles[chosen.marks[n].role] : '')
          b.onclick = () => {
            $('Play').value = n
            preview()
          }
          $('Frames').append(b)
        }
      }
    } catch (e) {
      $('Status').textContent = e.message
      $('Apply').disabled = true
    }
    preview()
  }
  function show(action) {
    if (pending) return
    op = action
    for (const b of d.querySelectorAll('.rtTabs button')) b.classList.toggle('active', b.dataset.tab === op)
    for (const div of d.querySelectorAll('[data-operation]')) div.hidden = div.dataset.operation !== op
    $('Range').hidden = op === 'sheet' || op === 'mark'
    $('Apply').textContent = op === 'sheet' ? 'Save PDF…' : op === 'mark' ? 'Save mark' : 'Apply'
    update()
    if (action === 'cycle' && next) {
      $('Play').value = input('Dest')
      preview()
    }
  }
  for (const [key, value] of Object.entries(actions)) {
    const b = document.createElement('button')
    b.dataset.tab = key
    b.textContent = value
    b.onclick = () => show(key)
    d.querySelector('.rtTabs').append(b)
  }
  d.oninput = e => (e.target === $('Play') ? preview() : update())
  $('Apply').onclick = async () => {
    if (op === 'sheet') {
      try {
        pending = true
        $('Apply').disabled = true
        if (await saveSheet(p, saveFile, $('Status'), controller.signal)) d.close()
        else $('Status').textContent = 'Save cancelled.'
      } catch (e) {
        $('Status').textContent = e.message
      } finally {
        pending = false
        $('Apply').disabled = false
      }
    } else if (next) {
      commit(next, index, op === 'cycle' ? input('Dest') : frame)
      d.close()
    }
  }
  $('Cancel').onclick = () => d.close()
  d.onclose = () => {
    controller.abort()
    canvas.width = 0
    d.remove()
  }
  document.body.append(d)
  $('Play').max = p.length
  $('Play').value = frame
  show('mark')
  d.showModal()
}
