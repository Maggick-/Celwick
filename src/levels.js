import { audioWindow, frameSample } from './audio.js'

// Analyze dry, offset-aligned PCM. Squaring each channel independently avoids
// false silence on a stereo recording with opposite polarity. This estimates
// mouth opening by energy. It makes no attempt to infer phonemes or words.
export function voiceLevels(project, lane = 'audio') {
  const track = project[lane]
  if (!track || !['audio', 'audio2'].includes(lane))
    throw Error('Import a dialogue WAV on this track first.')
  const nBytes =
    (track.pcm.length / 4) * 3 - (track.pcm.endsWith('==') ? 2 : track.pcm.endsWith('=') ? 1 : 0)
  const end = track.offset + nBytes / (2 * track.channels)
  const result = []
  for (let f = 1; f <= project.length; f++) {
    const first = Math.max(track.offset, frameSample(f, project.fps))
    const last = Math.min(end, frameSample(f + 1, project.fps))
    if (first >= last) continue
    const samples = audioWindow(track, first, last - first)
    let square = 0
    for (const sample of samples) square += sample * sample
    result.push({ frame: f, db: Math.max(-96, 10 * Math.log10(square / samples.length / (32768 * 32768))) })
  }
  if (!result.length) throw Error('This track falls outside the shot. Check the audio offset.')
  return result
}

export function levelCues(project, row, { lane = 'audio', gate = -38, wide = -18, hold = 2 } = {}) {
  if (!(
    Number.isFinite(gate) &&
    gate >= -90 &&
    gate <= -1 &&
    (wide === null || (Number.isFinite(wide) && wide > gate && wide <= 0)) &&
    Number.isInteger(hold) &&
    hold >= 1 &&
    hold <= 8
  ))
    throw Error('Set rest below wide, within −90 to 0 dB. Minimum hold is 1–8 frames.')
  const levels = voiceLevels(project, lane)
  if (!levels.some(l => l.db >= gate))
    throw Error('No level reached the rest threshold. Lower it or check this track.')
  const pins = new Set(row.cuePins ?? [])
  let previous = null
  const runs = []
  for (const { frame, db } of levels) {
    const resting = db < gate - (previous && previous.label !== 'Rest' ? 3 : 0)
    const wideOpen = wide !== null && db >= wide - (previous?.label === 'Wide' ? 3 : 0)
    const label = resting ? 'Rest' : wideOpen ? 'Wide' : 'Open'
    const pinned = pins.has(frame)
    if (
      !previous ||
      previous.pinned !== pinned ||
      (previous.label !== label && previous.duration >= hold)
    ) {
      previous = { start: frame, duration: 1, label, pinned }
      runs.push(previous)
    } else previous.duration++
  }
  return {
    cues: runs.map(({ start, duration, label }) => ({ start, duration, label })),
    fps: project.fps,
    levels
  }
}
