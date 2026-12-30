import { blank, layer, parseProject, serialize } from './model.js'
import { loadImages } from './render.js'
import { cleanPaper, registration } from './ink.js'

const canvas = p => Object.assign(document.createElement('canvas'), { width: p.width, height: p.height })
const identity = [1, 0, 0, 1, 0, 0]

export function scanPanel({ project: p, index, frame }, commit) {
  const d = document.createElement('dialog')
  d.id = 'scans'
  d.innerHTML = `<div class="heading"><h2>Clean scanned drawings</h2><span></span></div>
 <div class="rtColumns"><section>
 <div class="scanPreview"></div>
 <div id="scanFiles"></div>
 <p id="scanInstructions">Select images in page order. The list uses natural filename order, including numbered drawings. Mark two points on the first scan and the same points on later scans for registration.</p>
 </section><section>
 <button id="scanSelect" class="secondary">Choose scans…</button><input type="file" id="scanInput" hidden multiple accept="image/png,image/webp,image/jpeg">
 <label>View<select id="scanMode"><option value="source">Source · set two marks</option><option value="ink">Cleaned ink</option><option value="trace">Check against first page</option></select></label>
 <div class="rtPair"><label>White point<input id="scanThreshold" type="number" min="1" max="255" value="234"></label>
 <label>Softness<input id="scanSoft" type="number" min="0" max="255" value="154"></label></div>
 <label>Frame step<select id="scanStep"><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label>
 <label class="rtCheck"><input type="checkbox" id="scanKeep" checked>Keep fitted originals hidden</label>
 <button id="scanReset">Clear marks for page</button>
 <p>A high white point retains pale pencil lines. A softness of zero gives hard black outlines. No changes are written to source files.</p>
 </section></div>
 <div class="actions"><span role="status" id="scanStatus"></span><button id="scanCancel">Cancel</button><button id="scanApply" class="primary" disabled>Insert sequence</button></div>`
  const $ = id => d.querySelector('#scan' + id)
  const view = canvas(p),
    g = view.getContext('2d')
  d.querySelector('.scanPreview').append(view)
  const scratch = canvas(p),
    ctx = scratch.getContext('2d', { willReadFrequently: true })
  let pages = [],
    at = 0,
    busy = false
  const total = () => frame + (pages.length - 1) * +$('Step').value
  const info = message => ($('Status').textContent = message)
  const incomplete = () =>
    pages.some(item => item.marks.length > 0) && pages.some(item => item.marks.length !== 2)
  function clean(page) {
    const matrix =
      page.marks.length === 2 && pages[0].marks.length === 2
        ? registration(page.marks, pages[0].marks)
        : identity
    ctx.clearRect(0, 0, p.width, p.height)
    ctx.save()
    ctx.transform(...matrix)
    ctx.drawImage(page.source, 0, 0)
    ctx.restore()
    const data = ctx.getImageData(0, 0, p.width, p.height)
    cleanPaper(data.data, +$('Threshold').value, +$('Soft').value)
    ctx.putImageData(data, 0, 0)
    return scratch
  }
  function refresh() {
    $('Apply').disabled = true
    if (!pages.length || busy) return
    const item = pages[at]
    d.querySelector('.heading span').textContent = item.name
    for (const [j, b] of [...$('Files').children].entries()) {
      b.classList.toggle('active', j === at)
      b.textContent = j + 1 + ' · ' + pages[j].marks.length + '/2'
    }
    g.fillStyle = $('Mode').value === 'source' ? '#646975' : '#fff'
    g.fillRect(0, 0, p.width, p.height)
    try {
      if ($('Mode').value === 'source') {
        g.drawImage(item.source, 0, 0)
        for (const [i, [x, y]] of item.marks.entries()) {
          const size = Math.max(3, p.width / 80)
          g.beginPath()
          g.arc(x, y, size, 0, Math.PI * 2)
          g.strokeStyle = i ? '#d2551e' : '#008099'
          g.lineWidth = size * 0.25
          g.stroke()
          g.fillStyle = g.strokeStyle
          g.fillRect(x - size * 0.15, y - size * 0.15, size * 0.3, size * 0.3)
        }
      } else {
        if ($('Mode').value === 'trace' && at) {
          g.drawImage(clean(pages[0]), 0, 0)
          g.fillStyle = 'rgba(200,240,254,0.74)'
          g.fillRect(0, 0, p.width, p.height)
          g.globalAlpha = 0.72
        }
        g.drawImage(clean(item), 0, 0)
        g.globalAlpha = 1
      }
      if (incomplete()) throw Error('Set both registration points on every page or clear all marks.')
      for (const page of pages) if (page.marks.length) registration(page.marks, pages[0].marks)
      if (
        !+$('Threshold').value ||
        !$('Soft').value ||
        !$('Threshold').checkValidity() ||
        !$('Soft').checkValidity()
      )
        throw Error('Use values from 0–255 and a positive white point.')
      if (total() > 480) throw Error('Reduce the frame step or start earlier in the shot.')
      if (p.layers.length + 1 + Number($('Keep').checked) > 48)
        throw Error('Not enough free layers for these scans.')
      info(
        'Frames ' +
          frame +
          '–' +
          total() +
          ' · ' +
          (item.marks.length ? 'Two-point registration' : 'No registration')
      )
      $('Apply').disabled = false
    } catch (e) {
      g.globalAlpha = 1
      info(e.message)
    }
  }
  view.onclick = e => {
    if (!pages.length || busy || $('Mode').value !== 'source') return
    const rect = view.getBoundingClientRect(),
      item = pages[at]
    if (item.marks.length >= 2) item.marks = []
    item.marks.push([
      ((e.clientX - rect.left) * p.width) / rect.width,
      ((e.clientY - rect.top) * p.height) / rect.height
    ])
    refresh()
  }
  $('Reset').onclick = () => {
    if (pages[at]) pages[at].marks = []
    refresh()
  }
  $('Select').onclick = () => $('Input').click()
  d.oninput = refresh
  $('Input').onchange = async e => {
    const files = [...e.target.files].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true })
    )
    e.target.value = ''
    if (!files.length || busy) return
    $('Apply').disabled = true
    busy = true
    $('Select').disabled = true
    try {
      if (files.length > 24 || p.width * p.height * files.length > 24e6)
        throw Error('Choose up to 24 scans totaling at most 24 megapixels after fitting.')
      const loaded = []
      for (const file of files) {
        if (!d.open) return
        if (file.size > 24 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
          throw Error('Use PNG, JPEG or WebP scans up to 24 MiB each.')
        const bmp = await createImageBitmap(file)
        const source = canvas(p),
          fit = Math.min(p.width / bmp.width, p.height / bmp.height)
        const width = bmp.width * fit,
          height = bmp.height * fit
        const brush = source.getContext('2d')
        brush.imageSmoothingQuality = 'high'
        brush.drawImage(bmp, (p.width - width) / 2, (p.height - height) / 2, width, height)
        bmp.close()
        loaded.push({ source, name: file.name, marks: [] })
      }
      pages = loaded
      at = 0
      $('Mode').value = 'source'
      $('Files').replaceChildren(
        ...pages.map((item, i) => {
          const b = document.createElement('button')
          b.title = item.name
          b.onclick = () => {
            at = i
            refresh()
          }
          return b
        })
      )
      busy = false
      refresh()
    } catch (e) {
      info(e.message)
    } finally {
      busy = false
      $('Select').disabled = false
    }
  }
  $('Apply').onclick = async () => {
    if (busy) return
    busy = true
    for (const item of d.querySelectorAll('input,select,button')) item.disabled = true
    try {
      const ink = layer('Registered ink', index),
        raw = { ...layer('Source scans', index + 1), locked: true, visible: false }
      ink.cels = {}
      raw.cels = {}
      for (const [i, page] of pages.entries()) {
        const n = frame + i * +$('Step').value
        ink.cels[n] = { ...blank(), image: clean(page).toDataURL() }
        if ($('Keep').checked) raw.cels[n] = { ...blank(), image: page.source.toDataURL() }
      }
      const added = $('Keep').checked ? [ink, raw] : [ink]
      const layers = p.layers.slice()
      layers.splice(index, 0, ...added)
      const next = { ...p, layers, length: Math.max(p.length, total()) }
      parseProject(serialize(next))
      await loadImages(next)
      if (d.open) {
        commit(next, index, frame)
        d.close()
      }
    } catch (e) {
      info(e.message)
    } finally {
      busy = false
      for (const item of d.querySelectorAll('input,select,button')) item.disabled = false
    }
  }
  $('Cancel').onclick = () => d.close()
  d.onclose = () => {
    view.width = scratch.width = 0
    pages = []
    d.remove()
  }
  document.body.append(d)
  d.showModal()
}
