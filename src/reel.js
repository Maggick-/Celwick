import { importWav, frameSample } from './audio.js'
import { stemFrames } from './cuts.js'
import { revise } from './review.js'
import { compile } from './sequence.js'

export function cutTools(board, seq, i, change, cache) {
  const d = document.createElement('dialog')
  d.id = 'cutTools'
  d.innerHTML = `<form>
 <div class="heading"><h2>Edit & playback</h2><button type="button" id="toolsClose">Close</button></div>
 <section><strong id="crossLabel"></strong><p id="crossHelp"></p>
 <div class="pair"><label class="field">Frames before cut<input type="number" id="crossIn" min="0" max="240" required></label><label class="field">Frames after cut<input type="number" id="crossOut" min="0" max="240" required></label></div>
 <button id="crossReset" type="button">Straight cut</button></section>
 <section><strong>Dialogue stem</strong><p id="stemStatus"></p>
 <div class="fxLine"><button type="button" id="stemLoad">Choose WAV…</button><button id="stemRemove" type="button">Remove</button></div><input type="file" hidden id="stemInput" accept=".wav">
 <div class="pair"><label class="field">Start frame<input id="stemStart" type="number" min="1" max="36001" required></label><label class="field">Fine offset · samples<input type="number" id="stemShift" min="-48000" max="48000" required></label></div></section>
 <section><strong>Picture cache</strong><div class="fxLine"><select id="cacheSize" aria-label="Picture cache size"><option value="0">Off</option><option value="32">32 MiB</option><option value="96">96 MiB</option><option value="192">192 MiB</option></select><select id="cacheScale" aria-label="Preview resolution"><option value="1">Full size</option><option value="0.5">Half size</option><option value="0.25">Quarter size</option></select><button type="button" id="cacheClear">Clear cache</button></div><p id="cacheStats"></p></section>
 <p role="status" id="crossWarning"></p><div class="actions"><button class="primary" id="toolsApply">Apply edit</button></div></form>`
  const $ = id => d.querySelector('#' + id)
  const left = seq.spans[i],
    right = seq.spans[i + 1]
  const before = $('crossIn'),
    after = $('crossOut')
  const warn = e => {
    $('crossWarning').textContent = e.message
  }
  $('crossLabel').textContent = right ? 'Dissolve · Shot ' + (i + 1) + ' → ' + (i + 2) : 'Last shot'
  $('crossHelp').textContent = right
    ? 'Available handles · ' +
      Math.floor(((right.first - 1) * seq.fps) / right.project.fps) +
      ' before, ' +
      Math.floor(((left.project.length - left.last) * seq.fps) / left.project.fps) +
      ' after. Trim both sides to free more. Timing stays fixed.'
    : 'Select a shot before the last to set a dissolve.'
  before.disabled = after.disabled = $('crossReset').disabled = !right
  before.value = left.dissolve?.before || 0
  after.value = left.dissolve?.after || 0
  $('crossReset').onclick = () => {
    before.value = after.value = 0
  }
  let stem = board.stem
  const refresh = () => {
    $('stemStatus').textContent = stem
      ? stem.track.name + ' · ' + (stem.count / 48000).toFixed(3) + ' s · mixes with shot audio'
      : 'Optional sequence-wide track, mixed at 48 kHz.'
    $('stemRemove').disabled = $('stemStart').disabled = $('stemShift').disabled = !stem
    const frame = Math.round(((stem?.start || 0) * seq.fps) / 48000) + 1
    $('stemStart').value = frame
    $('stemShift').value = (stem?.start || 0) - frameSample(frame, seq.fps)
  }
  $('stemLoad').onclick = () => $('stemInput').click()
  $('stemInput').onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    $('toolsApply').disabled = true
    try {
      const track = await importWav(file)
      stem = { track, in: 0, start: 0, count: stemFrames(track) }
      $('crossWarning').textContent = ''
      refresh()
    } catch (err) {
      warn(err)
    } finally {
      $('toolsApply').disabled = false
    }
  }
  $('stemRemove').onclick = () => {
    stem = undefined
    refresh()
  }
  function stats() {
    const { size, hits, misses, count, mib, peak, skips, resolution } = cache.profile()
    $('cacheSize').value = mib
    $('cacheScale').value = resolution
    $('cacheScale').disabled = !mib
    $('cacheStats').textContent =
      count +
      ' frames · ' +
      (size / 1048576).toFixed(1) +
      ' MiB · ' +
      hits +
      ' hits · ' +
      misses +
      ' misses · ' +
      (peak / 1048576).toFixed(1) +
      ' MiB peak · ' +
      skips +
      ' skipped in playback. Exports use full resolution.'
  }
  $('cacheClear').onclick = () => {
    cache.reset()
    stats()
  }
  $('cacheSize').onchange = e => {
    cache.limit(+e.target.value)
    stats()
  }
  $('cacheScale').onchange = e => {
    cache.scale = +e.target.value
    stats()
  }
  refresh()
  stats()
  $('toolsClose').onclick = () => d.close()
  d.querySelector('form').onsubmit = e => {
    e.preventDefault()
    try {
      const count = +before.value + +after.value
      const dissolve = count ? { before: +before.value, after: +after.value } : undefined
      const next = { ...board, cuts: [...board.cuts] }
      if (stem) {
        const start = frameSample(+$('stemStart').value, seq.fps) + Number($('stemShift').value)
        if (start < 0 || start >= frameSample(seq.length + 1, seq.fps))
          throw Error('Place the stem inside the sequence.')
        next.stem = { ...stem, start }
      } else delete next.stem
      if (dissolve?.before !== left.dissolve?.before || dissolve?.after !== left.dissolve?.after) {
        next.cuts[i] = { ...revise(board.cuts[i], 'Dissolve changed'), dissolve }
        next.cuts[i + 1] = revise(board.cuts[i + 1], 'Dissolve changed')
      }
      compile(next)
      d.close()
      change(next, i)
    } catch (err) {
      warn(err)
    }
  }
  d.onclose = () => d.remove()
  document.body.append(d)
  d.showModal()
}

export function savedThumbnail(span, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: 384, height: 216 })
  const frame = span.poster ?? span.first
  draw(c.getContext('2d'), span.start, frame)
  return { image: c.toDataURL(), number: span.review.number, frame }
}

export function compareRevisions(seq, index, draw, show) {
  const d = document.createElement('dialog')
  d.id = 'revisionView'
  d.innerHTML = `<div class="heading"><h2>Compare revisions</h2><button id="compareClose">Close</button></div>
 <strong></strong><div class="pair"><figure><img alt="Last approved frame"><figcaption></figcaption></figure><figure><canvas width="384" height="216"></canvas><figcaption></figcaption></figure></div>
 <div id="wipeControl" hidden><label for="wipePosition">Approved</label><input type="range" min="0" max="100" value="50" aria-label="Wipe position" id="wipePosition"><label for="wipePosition">Current</label></div>
 <p></p><div class="actions"><button id="compareWipe">Wipe</button><button id="compareNext">Next change →</button><button class="primary" id="compareSelect">Go to shot</button></div>`
  const changed = seq.spans
    .map((s, i) => (s.approval && s.review.number !== s.approval.number ? i : -1))
    .filter(i => i >= 0)
  if (!seq.spans[index].approval) index = changed[0]
  const el = id => d.querySelector('#' + id)
  const update = () => {
    const s = seq.spans[index],
      a = s.approval,
      n = s.poster ?? s.first
    d.querySelector('strong').textContent = 'Shot ' + (index + 1) + ' · ' + s.project.name
    d.querySelector('img').src = a.image
    const labels = d.querySelectorAll('figcaption')
    labels[0].textContent = 'Approved · r' + a.number + ' · frame ' + a.frame
    labels[1].textContent = 'Current · r' + s.review.number + ' · frame ' + n
    draw(d.querySelector('canvas').getContext('2d'), s.start, n)
    d.querySelector('p').textContent =
      changed.length + ' revised since approval · ' + (s.review.history[0]?.reason || 'Current approval')
    el('compareNext').disabled = !changed.length || (changed.length === 1 && changed[0] === index)
  }
  el('compareNext').onclick = () => {
    index = changed.find(n => n > index) ?? changed[0]
    update()
  }
  el('compareWipe').onclick = () => {
    const on = d.classList.toggle('wipe')
    el('wipeControl').hidden = !on
    el('compareWipe').textContent = on ? 'Side by side' : 'Wipe'
  }
  el('wipePosition').oninput = e => d.style.setProperty('--split', e.target.value + '%')
  el('compareSelect').onclick = () => {
    d.close()
    show(seq.spans[index].start)
  }
  el('compareClose').onclick = () => d.close()
  update()
  d.onclose = () => d.remove()
  document.body.append(d)
  d.showModal()
}
