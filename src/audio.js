// Two embedded, interleaved signed 16-bit PCM streams. A positive offset delays
// the first sample. Markers are attached to picture frames, independent of sound.
export const sampleRate = 48_000
const maxPcm = 24 * 1024 * 1024
const offsetLimit = sampleRate * 480
const clamp = (x, min, max) => Math.max(min, Math.min(x, max))
export const frameSample = (frame, fps) => Math.round(((frame - 1) * sampleRate) / fps)

export function validateAudio({ audio, audio2, length }) {
  if (audio2 != null && audio == null) throw Error('Invalid secondary audio track.')
  validateTrack(audio, length)
  validateTrack(audio2, length)
}

function validateTrack(audio, length) {
  if (audio == null) return
  const { name, pcm, channels, offset, muted, markers } = audio
  const check = ok => {
    if (!ok) throw Error('Invalid embedded audio track.')
  }
  check(typeof name === 'string' && name.trim().length && name.length <= 80)
  check(channels === 1 || channels === 2)
  check(audio.gain === undefined || (Number.isFinite(audio.gain) && audio.gain >= 0 && audio.gain <= 2))
  check(typeof pcm === 'string' && pcm.length > 0 && pcm.length <= (maxPcm * 4) / 3)
  check(pcm.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(pcm))
  const bytes = (pcm.length * 3) / 4 - (pcm.endsWith('==') ? 2 : pcm.endsWith('=') ? 1 : 0)
  check(bytes % (2 * channels) === 0)
  check(Number.isInteger(offset) && Math.abs(offset) <= offsetLimit && typeof muted === 'boolean')
  check(
    Array.isArray(markers) &&
      markers.length <= length &&
      markers.every((n, i) => Number.isInteger(n) && n <= length && n > (markers[i - 1] ?? 0))
  )
}

function base64(bytes) {
  if (bytes.toBase64) return bytes.toBase64()
  let result = ''
  // A multiple of three avoids padding in all but the final block.
  for (let i = 0; i < bytes.length; i += 24576)
    result += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)))
  return result
}

// Check the uncompressed format and decoded size before asking the platform
// decoder to resample. Ignore ancillary chunks, including odd-byte padding.
function waveInfo(buffer) {
  const view = new DataView(buffer)
  const size = buffer.byteLength
  const u16 = i => view.getUint16(i, true)
  const u32 = i => view.getUint32(i, true)
  const id = i => view.getUint32(i)
  const invalid = () => {
    throw Error('Choose a valid mono or stereo PCM or float WAV file.')
  }
  if (size < 44 || id(0) !== 0x52494646 || id(8) !== 0x57415645) invalid()
  let channels, rate, alignment, format, bits, data
  for (let pos = 12; pos + 8 <= size;) {
    const start = pos + 8,
      n = u32(pos + 4)
    if (start + n > size) invalid()
    if (id(pos) === 0x666d7420) {
      // fmt
      if (n < 16 || format !== undefined) invalid()
      format = u16(start)
      if (format === 0xfffe && n >= 40) format = u16(start + 24)
      channels = u16(start + 2)
      rate = u32(start + 4)
      alignment = u16(start + 12)
      bits = u16(start + 14)
    }
    if (id(pos) === 0x64617461) {
      // data
      if (data || !n) invalid()
      data = new Uint8Array(buffer, start, n)
    }
    pos = start + n + (n % 2)
  }
  if (
    !data ||
    ![1, 2].includes(channels) ||
    rate < 8000 ||
    rate > 192000 ||
    !((format === 1 && [8, 16, 24, 32].includes(bits)) || (format === 3 && bits === 32)) ||
    alignment !== (bits * channels) / 8 ||
    data.length % alignment
  )
    invalid()
  if (Math.ceil(((data.length / alignment) * sampleRate) / rate) * channels * 2 > maxPcm)
    throw Error('Audio is too long for this project. Trim the WAV to this shot first.')
  return { channels, rate, data, bits }
}

export async function importWav(file) {
  if (file.size > 64 * 1024 * 1024) throw Error('Choose a WAV file up to 64 MiB.')
  const buffer = await file.arrayBuffer()
  const { channels, rate, data, bits } = waveInfo(buffer)
  let bytes = data
  if (rate !== sampleRate || bits !== 16) {
    const offline = new OfflineAudioContext(channels, 1, sampleRate)
    const decoded = await offline.decodeAudioData(buffer)
    if (decoded.numberOfChannels !== channels || decoded.length * channels * 2 > maxPcm)
      throw Error('Could not convert this recording to 48 kHz PCM.')
    const pcm = new Int16Array(decoded.length * channels)
    for (let ch = 0; ch < channels; ch++) {
      const samples = decoded.getChannelData(ch)
      for (let i = 0; i < samples.length; i++)
        pcm[i * channels + ch] = clamp(Math.round(samples[i] * 32768), -32768, 32767)
    }
    bytes = new Uint8Array(pcm.buffer)
  }
  return {
    name: file.name?.trim().slice(0, 80) || 'Dialogue.wav',
    pcm: base64(bytes),
    channels,
    offset: 0,
    markers: [],
    muted: false
  }
}

const cached = []
function samples(track) {
  let entry = cached.find(a => a.pcm === track.pcm)
  if (!entry) {
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(track.pcm)
      : Uint8Array.from(atob(track.pcm), c => c.charCodeAt(0))
    entry = { pcm: track.pcm, data: new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2) }
    cached.unshift(entry)
    if (cached.length > 2) cached.pop()
  }
  return entry.data
}

// Read a timeline interval with exact silence before and after the recording.
export function audioWindow(track, start, length) {
  const data = samples(track),
    channels = track.channels
  const first = (start - track.offset) * channels
  const out = new Int16Array(length * channels)
  const left = Math.max(0, first),
    right = Math.min(data.length, first + out.length)
  if (left < right) out.set(data.subarray(left, right), left - first)
  return out
}

const audible = project => [project.audio, project.audio2].filter(a => a && !a.muted)
export const hasSound = project => audible(project).length > 0
export const mixChannels = project => Math.max(1, ...audible(project).map(a => a.channels))

// Mix in small sample windows. Accumulate both lanes at full precision before
// rounding and saturating. A mono recording is centered in stereo exports.
export function mixWindow(project, start, length, channels = mixChannels(project)) {
  if (![1, 2].includes(channels)) throw Error('Invalid channel count.')
  const tracks = audible(project)
  if (tracks.length === 1 && tracks[0].channels === channels && (tracks[0].gain ?? 1) === 1)
    return audioWindow(tracks[0], start, length)
  // A review reel may request a whole shot in one call. Accumulate each pair
  // in registers so there is no extra full-length floating point buffer.
  const inputs = tracks.map(track => ({
    data: samples(track),
    stride: track.channels,
    gain: track.gain ?? 1,
    offset: (start - track.offset) * track.channels
  }))
  const out = new Int16Array(length * channels)
  if (!inputs.length) return out
  const integer = x => clamp(Math.round(x), -32768, 32767)
  for (let i = 0; i < length; i++) {
    let left = 0,
      right = 0
    for (let k = 0; k < inputs.length; k++) {
      const { data, stride, offset, gain } = inputs[k]
      const pos = offset + i * stride
      if (pos < 0 || pos >= data.length) continue
      left += gain * data[pos]
      right += gain * data[pos + stride - 1]
    }
    if (channels === 1) out[i] = integer((left + right) / 2)
    else {
      out[i * 2] = integer(left)
      out[i * 2 + 1] = integer(right)
    }
  }
  return out
}

// Peak envelopes combine both channels without cancellation. A 32-sample
// summary keeps redraw cost bounded while scrolling long recordings.
function envelope(track) {
  const data = samples(track),
    block = track.channels * 32
  const peaks = new Float32Array(Math.ceil(data.length / block))
  for (let i = 0; i < data.length; i += block) {
    let peak = 0
    for (let j = i; j < Math.min(i + block, data.length); j++) peak = Math.max(peak, Math.abs(data[j]))
    peaks[i / block] = peak / 32768
  }
  return peaks
}

// Schedule from the Web Audio clock. Each loop starts at an absolute sample
// time, even if the UI was busy and a playback tick arrived late.
export function soundClock(report) {
  let context, timer, epoch, speed
  let buffers = []
  const sources = new Set()
  function prepare(track) {
    context ??= new AudioContext({ latencyHint: 'interactive' })
    if (context.state === 'suspended') context.resume().catch(e => report(e.message))
    const found = buffers.find(b => b.pcm === track.pcm && b.sound.numberOfChannels === track.channels)
    if (found) return found.sound
    const data = samples(track)
    const sound = context.createBuffer(track.channels, data.length / track.channels, sampleRate)
    for (let ch = 0; ch < track.channels; ch++) {
      const dest = sound.getChannelData(ch)
      for (let i = 0; i < dest.length; i++) dest[i] = data[i * track.channels + ch] / 32768
    }
    buffers.unshift({ pcm: track.pcm, sound })
    if (buffers.length > 2) buffers.pop()
    return sound
  }
  const prepareLanes = project =>
    audible(project).map(track => ({
      sound: prepare(track),
      offset: track.offset / sampleRate,
      gain: track.gain ?? 1
    }))
  function stop() {
    clearInterval(timer)
    epoch = undefined
    for (const source of sources) source.stop()
    sources.clear()
  }
  function segment(when, from, until, rate, { offset, sound, gain }) {
    const begin = Math.max(from, offset)
    const end = Math.min(until, offset + sound.duration)
    if (end <= begin) return
    const source = context.createBufferSource()
    source.buffer = sound
    source.playbackRate.value = rate
    if (gain === 1) source.connect(context.destination)
    else {
      const node = context.createGain()
      node.gain.value = gain
      source.connect(node)
      node.connect(context.destination)
    }
    source.onended = () => sources.delete(source)
    source.start(when + (begin - from) / rate, begin - offset, end - begin)
    sources.add(source)
  }
  function start(project, { origin, first = 1, last = project.length, loop, speed: rate = 1 }) {
    stop()
    const { fps } = project
    try {
      const lanes = prepareLanes(project)
      if (!lanes.length) return
      speed = rate
      epoch = context.currentTime
      const initial = (origin - 1) / fps
      const left = (first - 1) / fps,
        right = last / fps
      const duration = right - left
      let pass = 0
      function schedule() {
        const now = (context.currentTime - epoch) * speed
        while (true) {
          const from = pass ? left : initial
          const at = pass ? right - initial + (pass - 1) * duration : 0
          if (at > now + 0.6) break
          const late = Math.max(0, now - at)
          for (const lane of lanes) segment(epoch + (at + late) / speed, from + late, right, speed, lane)
          if (!loop) break
          pass++
        }
      }
      schedule()
      if (loop) timer = setInterval(schedule, 100)
    } catch (err) {
      stop()
      report('Playing without sound. ' + err.message)
    }
  }
  function elapsed() {
    if (epoch === undefined) return null
    const latency = (context.baseLatency || 0) + (context.outputLatency || 0)
    return Math.max(0, context.currentTime - epoch - latency) * speed
  }
  function scrub(project, frame) {
    if (!hasSound(project) || epoch !== undefined) return
    stop()
    try {
      const lanes = prepareLanes(project)
      const t = (frame - 1) / project.fps,
        now = context.currentTime
      for (const lane of lanes) segment(now, t, t + 0.08, 1, lane)
    } catch (err) {
      report(err.message)
    }
  }
  return {
    start,
    elapsed,
    stop,
    scrub,
    clearBuffers: () => {
      buffers = []
    }
  }
}

export function audioTrack({ commit, seek, stop, toast }) {
  const bar = document.getElementById('audioBar')
  const clock = soundClock(toast)
  bar.hidden = true
  bar.innerHTML = `
    <div class="audioTools">
      <span class="audioName"></span>
      <button id="audioAdd" title="Import a second WAV file">+ WAV</button>
      <button id="audioMute">Mute</button>
      <label>Gain <input id="audioGain" type="number" min="0" max="200" step="1" aria-label="Track gain in percent">%</label>
      <label title="Hear a short sample as you move between frames"><input type="checkbox" id="audioScrub" checked>Scrub</label>
      <button id="audioPrev" title="Previous marker" aria-label="Previous marker">‹</button>
      <button id="audioMark">+ Marker</button>
      <button id="audioNext" title="Next marker" aria-label="Next marker">›</button>
      <label for="audioOffset">Offset</label>
      <button id="audioEarlier" title="Move audio one frame earlier">−1f</button>
      <input id="audioOffset" aria-label="Audio offset in samples" type="number" step="1" value="0">
      <button id="audioLater" title="Move audio one frame later">+1f</button>
      <span class="audioUnits">samples</span>
      <button id="audioRemove" title="Remove selected audio and its markers">Remove</button>
    </div>`
  const $ = selector => bar.querySelector(selector)
  const file = document.getElementById('openAudio')
  let project,
    frame,
    layout,
    active = 'audio',
    adding = false
  const rows = new Map()
  const track = () => project[active]
  function edit(patch) {
    stop()
    commit({ ...project, [active]: { ...track(), ...patch } })
  }
  function offset(samples) {
    const value = clamp(Math.round(samples), -offsetLimit, offsetLimit)
    if (Number.isFinite(value) && value !== track().offset) edit({ offset: value })
    $('#audioOffset').value = track().offset
  }
  function toggle(n) {
    const markers = track().markers
    edit({
      markers: markers.includes(n) ? markers.filter(v => v !== n) : [...markers, n].sort((a, b) => a - b)
    })
  }
  const prev = () => track().markers.findLast(n => n < frame)
  const next = () => track().markers.find(n => n > frame)
  $('#audioMark').onclick = () => toggle(frame)
  $('#audioPrev').onclick = () => {
    stop()
    seek(prev())
  }
  $('#audioNext').onclick = () => {
    stop()
    seek(next())
  }
  $('#audioMute').onclick = () => edit({ muted: !track().muted })
  $('#audioScrub').onchange = () => stop()
  $('#audioEarlier').onclick = () => offset(track().offset - sampleRate / project.fps)
  $('#audioLater').onclick = () => offset(track().offset + sampleRate / project.fps)
  $('#audioOffset').onchange = e => offset(e.target.valueAsNumber)
  $('#audioGain').onchange = e => {
    const value = e.target.valueAsNumber
    if (Number.isFinite(value)) edit({ gain: clamp(value, 0, 200) / 100 })
    else e.target.value = (track().gain ?? 1) * 100
  }
  $('#audioRemove').onclick = () => {
    stop()
    const audio = active === 'audio' ? (project.audio2 ?? null) : project.audio
    commit({ ...project, audio, audio2: null })
    toast('Audio removed. Undo to restore it.')
  }
  $('#audioAdd').onclick = () => {
    stop()
    adding = true
    file.click()
  }
  file.addEventListener('cancel', () => {
    adding = false
  })
  function importTarget() {
    const target = adding && project.audio && !project.audio2 ? 'audio2' : active
    adding = false
    return target
  }
  function position() {
    if (!layout || !project?.audio) return
    for (const { cursor } of rows.values())
      cursor.style.left = (frame - 0.5) * layout.step - layout.scrollLeft + 'px'
  }
  function drawLane({ canvas, lane, peaks }, track) {
    const { step, scrollLeft, offset, width } = layout
    const w = Math.max(1, Math.min(width - offset, step * project.length - scrollLeft))
    const h = lane.clientHeight || 26
    bar.style.setProperty('--audioNames', offset + 'px')
    lane.style.width = w + 'px'
    canvas.width = Math.ceil(w * devicePixelRatio)
    canvas.height = Math.ceil(h * devicePixelRatio)
    const g = canvas.getContext('2d')
    g.scale(devicePixelRatio, devicePixelRatio)
    const samplesPerPixel = sampleRate / (project.fps * step)
    const start = track.offset / samplesPerPixel - scrollLeft
    const end = start + samples(track).length / track.channels / samplesPerPixel
    g.fillStyle = track.muted ? '#34363a' : '#253c3f'
    g.fillRect(start, 0, end - start, h)
    g.fillStyle = '#ffffff12'
    for (let x = -(scrollLeft % step); x < w; x += step) g.fillRect(Math.round(x), 0, 1, h)
    g.fillStyle = track.muted ? '#858893' : '#75d1bd'
    for (let x = Math.max(0, Math.floor(start)); x < Math.min(w, end); x++) {
      const first = Math.max(0, Math.floor(((x - start) * samplesPerPixel) / 32))
      const last = Math.min(peaks.length, Math.ceil(((x + 1 - start) * samplesPerPixel) / 32))
      let level = 0
      for (let i = first; i < last; i++) level = Math.max(level, peaks[i])
      const height = Math.max(1, Math.sqrt(Math.min(1, level * (track.gain ?? 1))) * (h - 2))
      g.fillRect(x, (h - height) / 2, 1, height)
    }
    g.fillStyle = '#ff9d83'
    for (const n of track.markers) {
      const x = (n - 0.5) * step - scrollLeft
      g.fillRect(x - 1, 0, 2, h)
      g.beginPath()
      g.moveTo(x - 5, 0)
      g.lineTo(x + 5, 0)
      g.lineTo(x, 7)
      g.fill()
    }
  }
  function draw() {
    if (!layout || !project?.audio) return
    for (const [key, row] of rows) drawLane(row, project[key])
    position()
  }
  function playhead(n) {
    frame = n
    if (!project?.audio) return
    const marked = track().markers.includes(n)
    $('#audioMark').textContent = marked ? '− Marker' : '+ Marker'
    $('#audioMark').title = (marked ? 'Remove' : 'Add') + ' marker at frame ' + n
    $('#audioMark').classList.toggle('active', marked)
    $('#audioPrev').disabled = !prev()
    $('#audioNext').disabled = !next()
    position()
  }
  function controls() {
    const t = track()
    for (const [key, { info }] of rows) info.setAttribute('aria-pressed', String(active === key))
    $('#audioAdd').hidden = !!project.audio2
    $('.audioName').textContent = $('.audioName').title = t.name
    $('#audioMute').textContent = t.muted ? 'Unmute' : 'Mute'
    $('#audioMute').classList.toggle('active', t.muted)
    $('#audioGain').value = Number(((t.gain ?? 1) * 100).toFixed(2))
    $('#audioOffset').value = t.offset
    $('#audioOffset').title = 'Offset in samples at 48 kHz · ' + (t.offset / 48).toFixed(2) + ' ms'
    playhead(frame)
  }
  function createLane(key) {
    const row = document.createElement('div')
    row.className = 'audioRow'
    row.dataset.sound = key
    row.innerHTML = `<button class="audioInfo"></button>
      <div class="audioLane" title="Drag to scrub · Shift-click to toggle a marker">
      <canvas aria-label="Audio waveform"></canvas><div class="audioCursor"></div></div>`
    bar.append(row)
    const canvas = row.querySelector('canvas'),
      lane = row.querySelector('.audioLane'),
      info = row.querySelector('.audioInfo'),
      cursor = row.querySelector('.audioCursor')
    const choose = () => {
      stop()
      active = key
      controls()
    }
    info.onclick = choose
    let drag
    function frameAt(e) {
      const x = e.clientX - canvas.getBoundingClientRect().left + layout.scrollLeft
      return clamp(Math.floor(x / layout.step) + 1, 1, project.length)
    }
    lane.onpointerdown = e => {
      if (e.button || !layout) return
      e.preventDefault()
      choose()
      if (e.shiftKey) return toggle(frameAt(e))
      drag = e.pointerId
      lane.setPointerCapture(drag)
      seek(frameAt(e))
    }
    lane.onpointermove = e => {
      if (e.pointerId === drag && frameAt(e) !== frame) seek(frameAt(e))
    }
    lane.onlostpointercapture = () => {
      drag = undefined
    }
    return { row, canvas, lane, info, cursor }
  }
  function refresh(p, f) {
    const before = project
    project = p
    frame = f
    if (!p.audio2) active = 'audio'
    if (p.audio2 && !before?.audio2) active = 'audio2'
    bar.hidden = !p.audio
    for (const key of ['audio', 'audio2']) {
      const t = p[key]
      if (!t) {
        rows.get(key)?.row.remove()
        rows.delete(key)
        continue
      }
      if (!rows.has(key)) rows.set(key, createLane(key))
      const item = rows.get(key)
      if (t.pcm !== before?.[key]?.pcm || t.channels !== before?.[key]?.channels) item.peaks = envelope(t)
      const seconds = samples(t).length / t.channels / sampleRate
      const details = (t.channels === 1 ? 'Mono' : 'Stereo') + ' · ' + seconds.toFixed(2) + ' s'
      const display = p.audio2
        ? (key === 'audio' ? '1' : '2') + ' · ' + (t.muted ? 'Muted · ' : '') + t.name
        : details
      item.info.textContent = display
      item.info.title = 'Select ' + t.name + ' · ' + details + ' · 48 kHz · 16-bit PCM'
    }
    if (!p.audio) {
      cached.length = 0
      clock.clearBuffers()
      return
    }
    controls()
    draw()
  }
  document.getElementById('tracks').addEventListener('timinglayout', e => {
    layout = e.detail
    draw()
  })
  return {
    importTarget,
    refresh,
    playhead,
    start: options => clock.start(project, options),
    stop: clock.stop,
    elapsed: clock.elapsed,
    scrub: n => {
      if ($('#audioScrub').checked) clock.scrub(project, n)
    }
  }
}
