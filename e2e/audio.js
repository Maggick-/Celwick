// Run with node --test e2e/audio.js and a local Google Chrome installation.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { createProject, blank, parseProject } from '../src/model.js'

function testRecording() {
  // Generate local test impulses at 44.1 kHz to exercise sample-rate conversion.
  const rate = 44100
  const samples = new Int16Array(4 * rate)
  for (const start of [rate / 2, (7 * rate) / 2]) {
    for (let i = 0; i < 40; i++) samples[start + i] = (40 - i) * 800
  }
  const header = Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(samples.byteLength + 36, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(samples.byteLength, 40)
  return Buffer.concat([header, Buffer.from(samples.buffer)])
}

test(
  'import a WAV, time markers, save, then export and decode both tracks in Chrome',
  { timeout: 150000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1340, height: 832 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const project = createProject('Sync', 96, 64, 96, 24, '#000000')
    const row = project.layers[0]
    for (const frame of [13, 85]) {
      row.cels[frame] = {
        ...blank(),
        strokes: [{ tool: 'fill', points: [[5, 5, 1]], size: 1, opacity: 100, color: '#ffffff' }]
      }
      row.cels[frame + 1] = blank()
    }
    const getFile = async action => {
      const download = page.waitForEvent('download', { timeout: 60000 })
      await action()
      return readFile(await (await download).path())
    }
    const load = buffer =>
      page.setInputFiles('#openFile', { name: 'Sync.celwick', mimeType: 'application/json', buffer })
    const seek = async n => {
      await page.fill('#frame', String(n))
      await page.press('#frame', 'Enter')
    }
    await page.goto('http://127.0.0.1:' + server.address().port)
    await expect(page.locator('#title')).toHaveText('Windward')
    await load(Buffer.from(JSON.stringify(project)))
    await expect(page.locator('#title')).toHaveText('Sync')
    const picker = page.waitForEvent('filechooser')
    await page.click('[data-action=audio]')
    await (await picker).setFiles({ name: 'sync.wav', mimeType: 'audio/wav', buffer: testRecording() })
    await expect(page.locator('.audioName')).toHaveText('sync.wav')
    await expect(page.locator('.audioInfo')).toContainText('4.00 s')
    await page.click('#audioLater')
    await expect(page.locator('#audioOffset')).toHaveValue('2000')
    await page.click('#audioEarlier')
    await expect(page.locator('#audioOffset')).toHaveValue('0')
    await page.click('#audioMute')
    await expect(page.locator('#audioMute')).toHaveText('Unmute')
    await page.click('#audioMute')
    await page.locator('.audioLane').click({ position: { x: 3, y: 8 } })
    await expect(page.locator('#frame')).toHaveValue('1')
    for (const frame of [13, 85]) {
      await seek(frame)
      await page.click('#audioMark')
    }
    await page.click('#audioPrev')
    await expect(page.locator('#frame')).toHaveValue('13')
    await page.click('#audioNext')
    await expect(page.locator('#frame')).toHaveValue('85')
    await page.click('#audioRemove')
    await expect(page.locator('#audioBar')).toBeHidden()
    await page.click('[data-action=undo]')
    await expect(page.locator('#audioBar')).toBeVisible()
    const saved = await getFile(() => page.click('[data-action=save]'))
    assert.deepEqual(parseProject(saved.toString()).audio.markers, [13, 85])
    await load(saved)
    await expect(page.locator('#frame')).toHaveValue('1')
    await page.click('#halfSpeed')
    await page.click('[data-action=play]')
    await expect.poll(async () => Number(await page.inputValue('#frame'))).toBeGreaterThan(1)
    await page.click('[data-action=play]')
    await page.click('[data-action=export]')
    await expect(page.locator('[name=sound]')).toBeChecked()
    const movie = await getFile(() => page.click('dialog .primary'))
    assert.deepEqual(errors, [])
    // Decode the resulting file in a separate viewer with no editor state.
    const viewer = await browser.newPage()
    const result = await viewer.evaluate(async base64 => {
      const data = Uint8Array.fromBase64(base64)
      const decoded = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(data.slice().buffer)
      const pcm = decoded.getChannelData(0)
      const clicks = []
      for (let i = 0; i < pcm.length; i++) {
        if (Math.abs(pcm[i]) > 0.2) {
          clicks.push(1 + (i * 24) / decoded.sampleRate)
          i += 2000
        }
      }
      const video = document.createElement('video')
      const url = URL.createObjectURL(new Blob([data], { type: 'video/webm' }))
      const flashes = []
      try {
        video.muted = true
        await new Promise((resolve, reject) => {
          video.onloadeddata = resolve
          video.onerror = () => reject(Error(video.error.message))
          video.src = url
        })
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
        for (const n of [12, 13, 14, 84, 85, 86]) {
          await new Promise(resolve => {
            video.onseeked = resolve
            video.currentTime = (n - 0.5) / 24
          })
          ctx.drawImage(video, 0, 0)
          if (ctx.getImageData(2, 2, 1, 1).data[0] > 128) flashes.push(n)
        }
      } finally {
        URL.revokeObjectURL(url)
      }
      return { clicks, flashes, duration: decoded.duration }
    }, movie.toString('base64'))
    assert.ok(Math.abs(result.duration - 4) < 1 / 24)
    assert.deepEqual(result.flashes, [13, 85])
    assert.equal(result.clicks.length, 2)
    for (const [i, frame] of result.flashes.entries()) {
      assert.ok(Math.abs(result.clicks[i] - frame) < 1, 'Click out of sync at frame ' + frame)
    }
  }
)
