import { mixWindow, mixChannels, frameSample, sampleRate } from './audio.js'

// Keep the encoder running across the entire shot. Flushing each batch would
// insert a fresh Opus delay between batches and shift the dialogue over time.
export async function encodeOpus(project, signal, progress) {
  const { length, fps } = project
  const samples = frameSample(length + 1, fps)
  const channels = mixChannels(project)
  const config = {
    codec: 'opus',
    sampleRate,
    numberOfChannels: channels,
    bitrate: channels === 1 ? 96000 : 160000,
    opus: { frameDuration: 20000 }
  }
  const unavailable = 'Opus audio encoding is unavailable. Export with sound turned off.'
  if (!globalThis.AudioEncoder || !globalThis.AudioData) throw Error(unavailable)
  const support = await AudioEncoder.isConfigSupported(config).catch(() => null)
  if (!support?.supported) throw Error(unavailable)
  signal?.throwIfAborted()
  let error, header
  const packets = []
  const encoder = new AudioEncoder({
    error(e) {
      error = e
    },
    output(chunk, metadata) {
      try {
        const desc = metadata?.decoderConfig?.description
        if (!header && desc) header = new Uint8Array(desc)
        const bytes = new Uint8Array(chunk.byteLength)
        chunk.copyTo(bytes)
        packets.push({ audio: true, timestamp: chunk.timestamp, bytes })
      } catch (e) {
        error = e
      }
    }
  })
  const stop = () => {
    if (encoder.state !== 'closed') encoder.close()
  }
  signal?.addEventListener('abort', stop)
  try {
    encoder.configure(config)
    const batch = 9600
    for (let i = 0; i < samples; i += batch) {
      signal?.throwIfAborted()
      const count = Math.min(batch, samples - i)
      const frame = new AudioData({
        format: 's16',
        sampleRate,
        numberOfChannels: channels,
        numberOfFrames: count,
        timestamp: Math.round((i * 1e6) / sampleRate),
        data: mixWindow(project, i, count, channels)
      })
      try {
        encoder.encode(frame)
      } finally {
        frame.close()
      }
      if (i % (batch * 20) === 0 || encoder.encodeQueueSize > 8) {
        do {
          await new Promise(resolve => setTimeout(resolve, 0))
          signal?.throwIfAborted()
          if (error) throw error
        } while (encoder.encodeQueueSize > 8)
        progress(i / samples)
      }
    }
    await encoder.flush()
    if (error) throw error
    if (!header || header.length < 19 || new TextDecoder().decode(header.subarray(0, 8)) !== 'OpusHead')
      throw Error('The encoder did not provide an Opus header.')
    const delay = header[10] | (header[11] << 8)
    const padding = packets.length * 960 - delay - samples
    if (padding < 0 || padding >= 960 || packets.some((p, i) => Math.abs(p.timestamp - i * 20000) > 1))
      throw Error('The Opus encoder changed audio timing.')
    packets.at(-1).padding = Math.round((padding * 1e9) / sampleRate)
    return { packets, header, channels, delay: Math.round((delay * 1e9) / sampleRate) }
  } catch (cause) {
    signal?.throwIfAborted()
    throw error ?? cause
  } finally {
    signal?.removeEventListener('abort', stop)
    stop()
  }
}
