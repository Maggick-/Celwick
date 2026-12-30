import { blank, createProject, layer } from './model.js'
import { sampleRate } from './audio.js'

// A four-second audiovisual timing slate. Clicks are short, tapered impulses,
// not speech or a music bed. Frame 1 starts at sample zero.
export function syncDemo() {
  const p = createProject('Sync check', 960, 540, 96, 24, '#171e2b')
  const [flash, needle, marks] = (p.layers = ['Flash', 'Meter', 'Reference'].map(layer))
  const markers = [13, 85]
  const samples = new Int16Array(sampleRate * 4)
  function line(color, size, ...points) {
    return { tool: 'brush', color, size, opacity: 100, points: points.map(([x, y]) => [x, y, 1]) }
  }
  const normal = '#576475',
    hit = '#ffbd60'
  const px = f => 100 + 8 * (f - 1)
  const baseline = 390
  const ref = marks.cels[1].strokes
  for (let f = 1; f <= 96; f++) {
    const tick = markers.includes(f)
    ref.push(
      line(
        tick ? hit : normal,
        tick ? 5 : 2,
        [px(f), baseline],
        [px(f), baseline + (tick ? 46 : f % 4 === 1 ? 26 : 12)]
      )
    )
  }
  for (const f of markers) {
    const start = ((f - 1) * sampleRate) / p.fps
    for (let k = 0; k < 360; k++)
      samples[start + k] = Math.round(12000 * Math.exp(-k / 72) * Math.cos(0.45 * k))
    flash.cels[f] = {
      ...blank(),
      strokes: [{ tool: 'fill', color: '#fff8eb', opacity: 100, size: 1, points: [[1, 1, 1]] }]
    }
    flash.cels[f + 1] = blank()
    const x = px(f)
    ref.push(line(hit, 6, [x, 110], [x, 340]), line(hit, 16, [x, 211]))
  }
  const dot = needle.cels[1].strokes
  dot.push(
    line('#65cab6', 4, [100, 114], [100, 336]),
    line('#65cab6', 39, [100, 211]),
    line('#fdf4db', 14, [100, 211])
  )
  needle.keys = {
    1: { x: 0, y: 0, scale: 100, angle: 0, ease: 'linear' },
    96: { x: 760, y: 0, scale: 100, angle: 0, ease: 'linear' }
  }
  const bytes = new Uint8Array(samples.buffer)
  let pcm = ''
  for (let i = 0; i < bytes.length; i += 24576)
    pcm += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)))
  p.audio = { name: 'Sync impulses', channels: 1, offset: 0, muted: false, markers, pcm }
  return p
}
