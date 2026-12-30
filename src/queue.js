import { deliver } from './export.js'
import { draft, saveFile } from './storage.js'
import { digest, frameCache, planSequence, runJobs, verified } from './jobs.js'

const size = bytes =>
  bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KiB' : (bytes / 1048576).toFixed(1) + ' MiB'

export async function queueDialog(board, seq, draw) {
  if (!seq.length) throw Error('Add a shot to the sequence first.')
  const dlg = document.createElement('dialog')
  dlg.id = 'renderQueue'
  dlg.innerHTML = `<div class="heading"><h2>Render queue</h2><button id="queueClose">Close</button></div>
 <p id="queueInfo"></p>
 <section id="jobList"></section>
 <p id="queueSpace"></p>
 <div id="jobStatus" role="status">Checking the local frame cache…</div>
 <div class="actions"><button id="queueClear">Clear cache…</button><button id="queuePause" hidden>Pause</button><button class="primary" id="queueStart">Render selected</button><button class="secondary" id="queueSave">Save ZIP…</button></div>
 <p>Each PNG stays on this device until cleared or evicted. Resume checks saved frames and only renders missing or changed pictures. Queue order affects rendering, not the edit.</p>`
  const el = id => dlg.querySelector('#' + id)
  const list = el('jobList'),
    start = el('queueStart'),
    save = el('queueSave'),
    pause = el('queuePause')
  const info = t => (el('jobStatus').textContent = t)
  const canvas = Object.assign(document.createElement('canvas'), { width: seq.width, height: seq.height })
  const ctx = canvas.getContext('2d')
  let work,
    cache,
    jobs = [],
    prefKey,
    free
  document.body.append(dlg)
  el('queueInfo').textContent =
    board.name + ' · ' + seq.width + ' × ' + seq.height + ' · ' + seq.length + ' frames'
  dlg.onclose = () => {
    cache?.close()
    canvas.width = 0
    dlg.remove()
  }
  function busy(mode) {
    list.inert = !!mode
    el('queueClose').disabled = el('queueClear').disabled = !!mode
    pause.hidden = !mode
    pause.textContent = mode === 'save' ? 'Cancel' : 'Pause'
    start.hidden = !!mode
    save.disabled = !!mode
    pause.disabled = false
  }
  const chosen = () => jobs.filter(j => j.enabled)
  function refresh() {
    let total = 0,
      ready = 0,
      bytes = 0
    for (const j of jobs) {
      const row = el('shotJob' + j.index)
      if (!row) continue
      row.querySelector('progress').value = j.checked
      row.querySelector('small').textContent = j.checked + ' / ' + j.frames.length
      if (j.enabled) {
        total += j.frames.length
        ready += j.checked
        bytes += j.bytes
      }
    }
    start.disabled = !total
    save.disabled = !!work || !total || ready !== total
    start.textContent = ready === total && total ? 'Verify again' : ready ? 'Resume' : 'Render selected'
    const estimate = Math.ceil((total - ready) * (ready ? bytes / ready : seq.width * seq.height * 4))
    el('queueSpace').textContent =
      ready +
      ' / ' +
      total +
      ' frames · ' +
      size(bytes) +
      ' ready · ' +
      size(estimate) +
      ' remaining ' +
      (ready ? '(estimate)' : '(raw size)') +
      (free !== undefined ? ' · ' + size(Math.max(0, free)) + ' available locally' : '')
  }
  function rows() {
    list.replaceChildren()
    for (const [i, j] of jobs.entries()) {
      const line = document.createElement('div')
      line.id = 'shotJob' + j.index
      line.innerHTML =
        '<label><input type="checkbox"><span></span></label><progress></progress><small></small><button aria-label="Render earlier">↑</button><button aria-label="Render later">↓</button>'
      line.querySelector('span').textContent = String(j.index + 1).padStart(2, '0') + '  ' + j.name
      const input = line.querySelector('input')
      input.checked = j.enabled
      input.onchange = () => {
        j.enabled = input.checked
        remember()
        refresh()
      }
      line.querySelector('progress').max = j.frames.length
      line.querySelectorAll('button').forEach((b, k) => {
        const to = i + (k ? 1 : -1)
        b.disabled = !jobs[to]
        b.onclick = () => {
          jobs.splice(to, 0, ...jobs.splice(i, 1))
          remember()
          rows()
        }
      })
      list.append(line)
    }
    refresh()
  }
  function remember() {
    draft(
      jobs.map(({ index, enabled }) => ({ index, enabled })),
      prefKey
    ).catch(err => info(err.message))
  }
  function stop() {
    work?.abort()
    pause.disabled = true
  }
  pause.onclick = stop
  dlg.oncancel = e => {
    if (work) {
      e.preventDefault()
      stop()
    }
  }
  el('queueClose').onclick = () => dlg.close()
  function begin(mode) {
    work = new AbortController()
    busy(mode)
    return work.signal
  }
  function idle() {
    work = null
    busy(false)
    refresh()
  }
  async function space() {
    if (navigator.storage?.estimate) {
      const e = await navigator.storage.estimate().catch(() => null)
      if (e?.quota) free = e.quota - e.usage
    }
  }
  async function picture(n) {
    ctx.reset()
    draw(ctx, n)
    const blob = await new Promise(done => canvas.toBlob(done, 'image/png'))
    if (!blob) throw Error('PNG encoding failed at frame ' + n)
    if (free !== undefined) {
      if (blob.size + 4 * 1024 * 1024 > free)
        throw Error('Insufficient local storage. Free space and resume.')
      free -= blob.size
    }
    return new Uint8Array(await blob.arrayBuffer())
  }
  async function scan() {
    for (const job of jobs) {
      job.checked = 0
      job.bytes = 0
      for (const frame of job.frames) {
        work.signal.throwIfAborted()
        const file = await verified(cache, frame.key)
        if (file) {
          job.checked++
          job.bytes += file.length
        }
      }
      refresh()
    }
  }
  start.onclick = async () => {
    const signal = begin('render')
    try {
      await space()
      const totals = await runJobs(jobs, cache, picture, signal, (job, f, stats) => {
        info(
          'Shot ' +
            (job.index + 1) +
            ' · Frame ' +
            f.n +
            ' · ' +
            stats.rendered +
            ' rendered · ' +
            stats.reused +
            ' reused'
        )
        refresh()
      })
      info('Ready · ' + totals.rendered + ' rendered · ' + totals.reused + ' verified and reused')
    } catch (error) {
      info(signal.aborted ? 'Paused. Finished frames are safe to reuse.' : error.message)
    } finally {
      idle()
    }
  }
  save.onclick = async () => {
    const frames = chosen()
      .sort((a, b) => a.index - b.index)
      .flatMap(s => s.frames)
    const signal = begin('save')
    try {
      const name = await deliver(
        {
          format: 'zip',
          project: { ...seq, length: frames.length },
          signal,
          frameReader: async n => {
            const bytes = await verified(cache, frames[n - 1].key)
            if (!bytes) throw Error('A cached frame changed. Verify again before exporting.')
            return bytes
          },
          entryName: n => frames[n - 1].name,
          progress: p => info('Writing ZIP · ' + Math.round(p * 100) + '%')
        },
        saveFile
      )
      info(name ? 'Saved ' + name : 'Export cancelled.')
    } catch (err) {
      info(signal.aborted ? 'Export cancelled.' : err.message)
    } finally {
      idle()
    }
  }
  el('queueClear').onclick = async () => {
    if (!window.confirm('Clear all queued PNGs on this device? Projects and exported files will be kept.'))
      return
    begin('clear')
    pause.hidden = true
    try {
      await cache.clear()
      for (const job of jobs) {
        job.bytes = 0
        job.checked = 0
      }
      await space()
      info('Render cache cleared.')
    } catch (e) {
      info(e.message)
    } finally {
      idle()
    }
  }
  const signal = begin('check')
  dlg.showModal()
  try {
    cache = await frameCache()
    jobs = await planSequence(seq)
    prefKey = 'queue:' + (await digest(JSON.stringify(jobs.map(j => j.frames.map(f => f.key)))))
    const prefs = await draft(undefined, prefKey)
    if (
      prefs?.length === jobs.length &&
      new Set(prefs.map(p => p.index)).size === jobs.length &&
      prefs.every(p => jobs[p.index])
    )
      jobs = prefs.map(({ index, enabled }) => ({ ...jobs[index], enabled: !!enabled }))
    rows()
    await space()
    await scan()
    info('Select shots and use the arrows to change render priority.')
  } catch (err) {
    if (!signal.aborted) {
      dlg.close()
      throw err
    }
    info('Check paused. Resume to verify the remaining frames.')
  } finally {
    idle()
  }
}
