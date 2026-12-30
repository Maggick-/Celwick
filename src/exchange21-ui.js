import { paint as render, images, loadImages } from './render.js'
import { parseProject, projectLimit } from './model.js'
import { saveFile } from './storage.js'
import { publishLook, deleteLook, bindLook, markWipe, missingInputs } from './templates21.js'
import { archive, passFiles, sequenceFiles, missingFrames } from './exchange21.js'
import { blenderFiles } from './blender21.js'
import { anchorProblems } from './card-track.js'
import { setWarnings } from './sets18-board.js'

const html = `
<h3>Texture preview</h3>
<label>Stage resolution<select id="outScale"><option value="1">Original textures</option><option value="2">Half size</option><option value="4">Quarter size</option></select></label>
<output id="outStats"></output>
<hr>
<h3>Compare motion</h3>
<div class="csRow"><button id="outFreeze">Hold this version</button><button id="outOpen">Open revision…</button></div>
<input type="file" hidden id="outFile" accept=".celwick">
<div id="outCompare" hidden>
<label class="inline"><input type="checkbox" id="outShow">Show previous on left</label>
<label>Wipe<input type="range" id="outWipe" min="0" max="100" value="50"></label>
<label>Previous frame offset<input id="outOffset" type="number" min="-479" max="479" step="1" value="0"></label>
<output id="outCompareRead"></output></div>
<label>Source frame note<input id="outNote" maxlength="64" placeholder="Check the edge of the shelf"></label>
<div class="csRow"><button id="outMark">Mark frame</button><button id="outUnmark">Remove mark</button></div>
<label>Jump to source<select id="outMarks"></select></label>
<hr>
<h3>Shared lighting</h3>
<label>Template<select id="outLooks"></select></label>
<div class="csRow"><button id="outBind">Link selected</button><button id="outFree">Detach</button></div>
<output id="outBinding"></output>
<label>Template name<input id="outName" value="Lantern" maxlength="64"></label>
<label>Required glow mask · optional<input id="outMask" maxlength="64" placeholder="e.g. Flame silhouette"></label>
<div class="csRow"><button id="outCreate">Create</button><button id="outPush">Update linked</button><button id="outDelete">Delete</button></div>
<p>Share spill, shadow and glow from this card. Each linked card keeps its own mask and animation keys.</p>
<hr>
<h3>Deliver full resolution</h3>
<p id="outWarn" class="warn" role="alert"></p>
<button id="outBlender" class="csWide secondary">Blender stage ZIP</button>
<button id="outPass" class="csWide secondary">Card passes ZIP</button>
<p>Beauty, card IDs, linear depth and the selected card’s visible matte at this frame.</p>
<div class="csPair">
<label>In<input id="outIn" type="number" value="1" min="1"></label>
<label>Out<input id="outOut" type="number" min="1"></label>
<label>Handles<input id="outHandles" type="number" min="0" max="480" value="8"></label>
<label>Digits<input id="outPad" type="number" min="1" max="9" value="4"></label>
</div>
<label>Number for source frame 1<input id="outStart" type="number" min="0" max="99999999" value="1001"></label>
<button id="outSequence" class="csWide secondary">RGBA frames + OTIO</button>
<button id="outCheck" class="csWide">Check exported frames…</button>
<input type="file" id="outFrames" hidden webkitdirectory multiple>
<output id="outMissing"></output>
<p>Includes handles within the source. Clears the solid canvas color. Hide painted backdrops to isolate foreground artwork. Exports ignore Solo and comparison views.</p>`

const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height })
export function setupExchange({ root, p, stage, active, index, frame, msg, set, seek, handle, draw, run }) {
  root.innerHTML = html
  const el = id => root.querySelector('#out' + id)
  const button = (id, fn) => (el(id).onclick = handle(fn))
  const val = id => el(id).valueAsNumber
  const project = () => ({ ...p, stage: stage() })
  const proxy = new Map()
  let ref,
    refCanvas,
    missed = 0,
    drawn = 0,
    ms = 0,
    ratio = 1,
    selected = '',
    savedList,
    marks
  function clear() {
    for (const token of proxy.values()) {
      const img = images.get(token)
      if (img) img.width = 0
      images.delete(token)
    }
    proxy.clear()
  }
  function scaled(s) {
    if (ratio === 1) return s
    const start = performance.now()
    const sources = s.images.map(src => {
      if (!proxy.has(src)) {
        const image = images.get(src)
        const c = canvas(
          Math.max(1, Math.ceil(image.width / ratio)),
          Math.max(1, Math.ceil(image.height / ratio))
        )
        const g = c.getContext('2d')
        g.imageSmoothingQuality = 'high'
        g.drawImage(image, 0, 0, c.width, c.height)
        const key = Symbol('preview')
        images.set(key, c)
        proxy.set(src, key)
      }
      return proxy.get(src)
    })
    for (const [key, token] of proxy)
      if (!s.images.includes(key)) {
        images.delete(token)
        proxy.delete(key)
      }
    ms += performance.now() - start
    return { ...s, images: sources }
  }
  function paint(g, v, f) {
    render(g, { ...v, stage: scaled(v.stage) }, f)
    if (!ref || !el('Show').checked) return
    const n = Math.round(((f - 1) * ref.fps) / p.fps) + 1 + (val('Offset') || 0)
    const ok = n >= 1 && n <= ref.length
    el('CompareRead').textContent =
      ref.name + ' · ' + (ok ? 'frame ' + n : 'outside revision') + ' / ' + ref.length
    if (!ok) return
    render(refCanvas.getContext('2d'), ref, n)
    const x = Math.round((g.canvas.width * val('Wipe')) / 100)
    g.save()
    g.beginPath()
    g.rect(0, 0, x, p.height)
    g.clip()
    g.clearRect(0, 0, x, p.height)
    g.drawImage(refCanvas, 0, 0, p.width, p.height)
    g.restore()
    if (x > 0 && x < p.width) {
      g.fillStyle = '#ffc573'
      g.fillRect(x, 0, 2, p.height)
    }
  }
  function capture(prev) {
    if (prev.width * p.height !== p.width * prev.height)
      throw Error('Choose a revision with the same aspect ratio.')
    ref = prev
    refCanvas = canvas(ref.width, ref.height)
    el('Compare').hidden = false
    el('Show').checked = true
    draw()
  }
  el('Scale').onchange = handle(() => {
    clear()
    ratio = +el('Scale').value
    ms = 0
    missed = drawn = 0
    draw()
  })
  button('Freeze', () => capture(project()))
  button('Open', () => el('File').click())
  el('File').onchange = handle(async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > projectLimit) throw Error('Choose a project up to 32 MiB.')
    await run(async () => {
      const prev = parseProject(await file.text())
      await loadImages(prev)
      capture(prev)
    })
  })
  for (const id of ['Show', 'Wipe', 'Offset']) el(id).oninput = handle(() => draw())
  button('Mark', () => {
    set(markWipe(stage(), frame(), el('Note').value, ref ? val('Offset') : 0))
    el('Note').value = ''
  })
  button('Unmark', () => set({ ...stage(), marks: (stage().marks || []).filter(m => m.frame !== frame()) }))
  el('Marks').onchange = handle(() => {
    const m = stage().marks?.find(m => m.frame === +el('Marks').value)
    if (m) {
      el('Offset').value = m.offset
      el('Note').value = m.note
      seek(m.frame)
    }
    el('Marks').value = ''
  })
  const current = () => stage().looks?.find(l => l.id === selected)
  function choose(id) {
    selected = id
    const look = current()
    el('Name').value = look?.name || 'Lantern'
    el('Mask').value = look?.mask || ''
    refresh()
  }
  el('Looks').onchange = handle(() => choose(el('Looks').value))
  button('Bind', () => set(bindLook(stage(), index(), selected)))
  button('Free', () => set(bindLook(stage(), index(), null)))
  button('Create', () => {
    const next = publishLook(stage(), index(), el('Name').value, el('Mask').value)
    set(next)
    choose(next.looks.at(-1).id)
  })
  button('Push', () => set(publishLook(stage(), index(), el('Name').value, el('Mask').value, selected)))
  button('Delete', () => set(deleteLook(stage(), selected)))
  el('In').max = el('Out').max = el('Out').value = p.length
  function exportZip(id, fn) {
    button(id, () =>
      run(async () => {
        const abort = new AbortController()
        const wait = document.createElement('dialog')
        wait.id = 'csExportWait'
        wait.innerHTML = '<p role="status">Preparing full resolution…</p><button>Cancel</button>'
        wait.oncancel = e => {
          e.preventDefault()
          abort.abort()
        }
        wait.querySelector('button').onclick = () => abort.abort()
        document.body.append(wait)
        wait.showModal()
        try {
          const problems = setWarnings(project())
          if (problems.length) throw Error(problems[0])
          const name = (p.name.replace(/[^a-z0-9_-]+/gi, '-') || 'Set') + '-' + id + '-' + frame() + '.zip'
          const files = fn(project(), text => (wait.querySelector('p').textContent = text))
          const done = await archive(name, files, saveFile, abort.signal)
          msg(done ? 'Saved ' + name : 'Cancelled.')
        } catch (e) {
          if (!abort.signal.aborted) throw e
          msg('Cancelled.')
        } finally {
          wait.close()
          wait.remove()
        }
      })
    )
  }
  exportZip('Blender', p => blenderFiles(p))
  exportZip('Pass', p => passFiles(p, frame(), index()))
  const range = () => ({
    first: val('In'),
    last: val('Out'),
    start: val('Start'),
    handles: val('Handles'),
    pad: val('Pad')
  })
  exportZip('Sequence', (p, progress) => sequenceFiles(p, range(), progress))
  button('Check', () => el('Frames').click())
  el('Frames').onchange = handle(e => {
    const { missing, expected } = missingFrames(project(), range(), e.target.files)
    e.target.value = ''
    el('Missing').textContent = missing.length
      ? missing.length + ' missing or empty of ' + expected + ' · ' + missing.slice(0, 4).join(', ')
      : 'All ' + expected + ' expected filenames present with nonempty files.'
  })
  function refresh() {
    const s = stage(),
      c = active()
    const mib = srcs =>
      [...new Set(srcs)].reduce((a, k) => {
        const im = images.get(k)
        return a + (im ? im.width * im.height * 4 : 0)
      }, 0) / 1048576
    const full = mib(s.images),
      size = ratio === 1 ? full : mib(proxy.values())
    el('Stats').textContent =
      size.toFixed(1) +
      ' / ' +
      full.toFixed(1) +
      ' MiB of RGBA textures · ' +
      Math.round(ms) +
      ' ms proxy build · ' +
      missed +
      ' skipped / ' +
      (missed + drawn) +
      ' playback frames'
    if (savedList !== s.looks || !el('Looks').options.length) {
      savedList = s.looks
      el('Looks').replaceChildren(
        new Option('Choose a template…', ''),
        ...(s.looks || []).map(l => new Option(l.name, l.id))
      )
      if (!current()) selected = ''
    }
    el('Looks').value = selected
    if (marks !== s.marks || !el('Marks').options.length) {
      marks = s.marks
      el('Marks').replaceChildren(
        new Option('Review marks · ' + (marks?.length || 0), ''),
        ...(marks || []).map(m => new Option(m.frame + ' · ' + m.note, m.frame))
      )
    }
    el('Unmark').disabled = !marks?.some(m => m.frame === frame())
    el('Bind').disabled = el('Push').disabled = !current() || !c
    el('Delete').disabled = !current()
    el('Free').disabled = !c?.look
    el('Create').disabled = el('Pass').disabled = el('Blender').disabled = !c
    const linked = s.looks?.find(l => l.id === c?.look)
    el('Binding').textContent =
      (linked ? 'Linked to ' + linked.name : 'Independent') +
      (selected ? ' · ' + s.cards.filter(c => c.look === selected).length + ' using this template' : '')
    el('Warn').textContent = [...missingInputs(s), ...anchorProblems(project(), frame())]
      .slice(0, 2)
      .join(' ')
  }
  return {
    paint,
    refresh,
    dispose: clear,
    start() {
      missed = drawn = 0
    },
    tick(f, n, length) {
      missed += (n - f - 1 + length) % length
      drawn++
    }
  }
}
