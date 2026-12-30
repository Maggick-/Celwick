// One embedded, interleaved signed 16-bit PCM stream. A positive offset delays
// the first sample. Markers are attached to picture frames, independent of sound.
export const sampleRate = 48_000
const maxPcm = 24 * 1024 * 1024
const offsetLimit = sampleRate * 480
const clamp = (x, min, max) => Math.max(min, Math.min(x, max))
export const frameSample = (frame, fps) => Math.round(((frame - 1) * sampleRate) / fps)

export function validateAudio({ audio, length }) {
  if (audio == null) return
  const { name, pcm, channels, offset, muted, markers } = audio
  const check = ok => {
    if (!ok) throw Error('Invalid embedded audio track.')
  }
  check(typeof name === 'string' && name.trim().length && name.length <= 80)
  check(channels === 1 || channels === 2)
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

let cached
function samples(track) {
  if (cached?.pcm !== track.pcm) {
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(track.pcm)
      : Uint8Array.from(atob(track.pcm), c => c.charCodeAt(0))
    cached = { pcm: track.pcm, data: new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2) }
  }
  return cached.data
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
  let context, sound, pcm, timer, epoch, speed
  const sources = new Set()
  function prepare(track) {
    context ??= new AudioContext({ latencyHint: 'interactive' })
    if (context.state === 'suspended') context.resume().catch(e => report(e.message))
    if (track.pcm === pcm && sound.numberOfChannels === track.channels) return
    const data = samples(track)
    sound = context.createBuffer(track.channels, data.length / track.channels, sampleRate)
    for (let ch = 0; ch < track.channels; ch++) {
      const dest = sound.getChannelData(ch)
      for (let i = 0; i < dest.length; i++) dest[i] = data[i * track.channels + ch] / 32768
    }
    pcm = track.pcm
  }
  function stop() {
    clearInterval(timer)
    epoch = undefined
    for (const source of sources) source.stop()
    sources.clear()
  }
  function segment(when, from, until, rate, offset) {
    const begin = Math.max(from, offset)
    const end = Math.min(until, offset + sound.duration)
    if (end <= begin) return
    const source = context.createBufferSource()
    source.buffer = sound
    source.playbackRate.value = rate
    source.connect(context.destination)
    source.onended = () => sources.delete(source)
    source.start(when + (begin - from) / rate, begin - offset, end - begin)
    sources.add(source)
  }
  function start({ audio, length, fps }, { origin, first = 1, last = length, loop, speed: rate = 1 }) {
    stop()
    if (!audio || audio.muted) return
    try {
      prepare(audio)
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
          segment(epoch + (at + late) / speed, from + late, right, speed, audio.offset / sampleRate)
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
  function scrub({ audio, fps }, frame) {
    if (!audio || audio.muted || epoch !== undefined) return
    stop()
    try {
      prepare(audio)
      const t = (frame - 1) / fps
      segment(context.currentTime, t, t + 0.08, 1, audio.offset / sampleRate)
    } catch (err) {
      report(err.message)
    }
  }
  return { start, elapsed, stop, scrub }
}

export function audioTrack({ commit, seek, stop, toast }) {
  const bar = document.getElementById('audioBar')
  const clock = soundClock(toast)
  bar.hidden = true
  bar.innerHTML = [
    '<div class="audioTools">',
    '<span class="audioName"></span>',
    '<button id="audioMute">Mute</button>',
    '<label title="Hear a short sample as you move between frames"><input type="checkbox" id="audioScrub" checked>Scrub</label>',
    '<button id="audioPrev" title="Previous marker" aria-label="Previous marker">‹</button>',
    '<button id="audioMark">+ Marker</button>',
    '<button id="audioNext" title="Next marker" aria-label="Next marker">›</button>',
    '<label for="audioOffset">Offset</label>',
    '<button id="audioEarlier" title="Move audio one frame earlier">−1f</button>',
    '<input id="audioOffset" aria-label="Audio offset in samples" type="number" step="1" value="0">',
    '<button id="audioLater" title="Move audio one frame later">+1f</button>',
    '<span class="audioUnits">samples</span>',
    '<button id="audioRemove" title="Remove audio and markers">Remove</button></div>',
    '<div class="audioRow"><span class="audioInfo"></span>',
    '<div class="audioLane" title="Drag to scrub · Shift-click to toggle a marker">',
    '<canvas aria-label="Audio waveform"></canvas><div class="audioCursor"></div></div></div>'
  ].join('')
  const $ = selector => bar.querySelector(selector)
  const canvas = $('canvas'),
    lane = $('.audioLane'),
    cursor = $('.audioCursor')
  let project, frame, layout, peaks, drag
  function edit(patch) {
    stop()
    commit({ ...project, audio: { ...project.audio, ...patch } })
  }
  function offset(samples) {
    const value = clamp(Math.round(samples), -offsetLimit, offsetLimit)
    if (Number.isFinite(value) && value !== project.audio.offset) edit({ offset: value })
    $('#audioOffset').value = project.audio.offset
  }
  function toggle(n) {
    const markers = project.audio.markers
    edit({
      markers: markers.includes(n) ? markers.filter(v => v !== n) : [...markers, n].sort((a, b) => a - b)
    })
  }
  const prev = () => project.audio.markers.findLast(n => n < frame)
  const next = () => project.audio.markers.find(n => n > frame)
  $('#audioMark').onclick = () => toggle(frame)
  $('#audioPrev').onclick = () => {
    stop()
    seek(prev())
  }
  $('#audioNext').onclick = () => {
    stop()
    seek(next())
  }
  $('#audioMute').onclick = () => edit({ muted: !project.audio.muted })
  $('#audioScrub').onchange = () => stop()
  $('#audioEarlier').onclick = () => offset(project.audio.offset - sampleRate / project.fps)
  $('#audioLater').onclick = () => offset(project.audio.offset + sampleRate / project.fps)
  $('#audioOffset').onchange = e => offset(e.target.valueAsNumber)
  $('#audioRemove').onclick = () => {
    stop()
    commit({ ...project, audio: null })
    toast('Audio removed. Undo to restore it.')
  }
  function position() {
    if (!layout || !project?.audio) return
    cursor.style.left = (frame - 0.5) * layout.step - layout.scrollLeft + 'px'
  }
  function draw() {
    if (!project?.audio || !layout) return
    const { step, scrollLeft, offset, width } = layout
    const w = Math.max(1, Math.min(width - offset, step * project.length - scrollLeft))
    const h = lane.clientHeight || 26
    bar.style.setProperty('--audioNames', offset + 'px')
    lane.style.width = w + 'px'
    canvas.width = Math.ceil(w * devicePixelRatio)
    canvas.height = Math.ceil(h * devicePixelRatio)
    const g = canvas.getContext('2d')
    g.scale(devicePixelRatio, devicePixelRatio)
    const track = project.audio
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
      const height = Math.max(1, Math.sqrt(level) * (h - 2))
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
    position()
  }
  function playhead(n) {
    frame = n
    if (!project?.audio) return
    const marked = project.audio.markers.includes(n)
    $('#audioMark').textContent = marked ? '− Marker' : '+ Marker'
    $('#audioMark').title = (marked ? 'Remove' : 'Add') + ' marker at frame ' + n
    $('#audioMark').classList.toggle('active', marked)
    $('#audioPrev').disabled = !prev()
    $('#audioNext').disabled = !next()
    position()
  }
  function refresh(p, f) {
    const before = project?.audio
    project = p
    const track = p.audio
    bar.hidden = !track
    if (!track) {
      peaks = cached = undefined
      return
    }
    if (track.pcm !== before?.pcm || track.channels !== before.channels) peaks = envelope(track)
    const seconds = samples(track).length / track.channels / sampleRate
    $('.audioName').textContent = $('.audioName').title = track.name
    $('.audioInfo').textContent =
      (track.channels === 1 ? 'Mono' : 'Stereo') + ' · ' + seconds.toFixed(2) + ' s'
    $('.audioInfo').title = '48 kHz · 16-bit PCM'
    $('#audioMute').textContent = track.muted ? 'Unmute' : 'Mute'
    $('#audioMute').classList.toggle('active', track.muted)
    $('#audioOffset').value = track.offset
    $('#audioOffset').title = 'Offset in samples at 48 kHz · ' + (track.offset / 48).toFixed(2) + ' ms'
    playhead(f)
    draw()
  }
  function frameAt(e) {
    const x = e.clientX - canvas.getBoundingClientRect().left + layout.scrollLeft
    return clamp(Math.floor(x / layout.step) + 1, 1, project.length)
  }
  lane.onpointerdown = e => {
    if (e.button || !layout) return
    e.preventDefault()
    stop()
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
  document.getElementById('tracks').addEventListener('timinglayout', e => {
    layout = e.detail
    draw()
  })
  return {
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
