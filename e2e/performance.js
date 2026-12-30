import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { createProject, blank, parseProject, layer, defaultPose } from '../src/model.js'

// A four-second shot with six extra frames at the end for a retake.
function take() {
  const p = createProject('Retake', 128, 96, 102, 24)
  const mouth = layer('Mouth'),
    eyes = layer('Eyes')
  const rest = { ...blank(), name: 'Rest' }
  const reply = {
    ...blank(),
    name: 'Reply',
    strokes: [
      {
        tool: 'line',
        color: '#000000',
        points: [
          [40, 60, 1],
          [80, 60, 1]
        ],
        size: 6,
        opacity: 100
      }
    ]
  }
  mouth.library = [rest, reply]
  mouth.cels = { 1: rest, 10: reply, 12: rest, 15: reply, 17: rest, 23: reply, 25: rest }
  eyes.cels[23] = blank()
  for (const row of [mouth, eyes]) row.keys[24] = { ...defaultPose, x: 4 }
  p.layers = [mouth, eyes]
  return Buffer.from(JSON.stringify(p))
}

function clickAt(name, n) {
  const samples = new Int16Array(48000 * 4)
  for (let i = 0; i < 40; i++) samples[n + i] = (40 - i) * 800
  const b = Buffer.alloc(44)
  b.write('RIFF')
  b.writeUInt32LE(samples.byteLength + 36, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(48000, 24)
  b.writeUInt32LE(96000, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(samples.byteLength, 40)
  return { name, mimeType: 'audio/wav', buffer: Buffer.concat([b, Buffer.from(samples.buffer)]) }
}

test(
  'retake workflow protects closures, nudges drawings and keys, then exports a two-lane mix',
  { timeout: 120_000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1380, height: 900 } })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const open = buffer =>
      page.setInputFiles('#openFile', { name: 'Retake.celwick', mimeType: 'application/json', buffer })
    const save = async selector => {
      const download = page.waitForEvent('download', { timeout: 60000 })
      await page.click(selector)
      return readFile(await (await download).path())
    }
    const jump = async n => {
      await page.fill('#frame', String(n))
      await page.press('#frame', 'Enter')
    }
    await page.goto('http://127.0.0.1:' + server.address().port)
    await expect(page.locator('#title')).toHaveText('Windward')
    await open(take())
    await expect(page.locator('#title')).toHaveText('Retake')
    for (const n of [10, 15]) {
      await jump(n)
      await page.click('#cuePin')
      await expect(page.locator('#cuePin')).toHaveText('Unpin')
    }
    await expect(page.locator('.cuePinMark')).toHaveCount(4)
    await page.click('#cueOpen')
    await page.setInputFiles('#cueFile', {
      name: 'line.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('start,duration,label\n6,2,O\n10,2,Rest\n12,2,Reply\n14,2,Rest\n18,2,O')
    })
    await expect(page.locator('#cueMap select')).toHaveCount(3)
    await page.locator('#cueMap select').first().selectOption({ label: 'Reply' })
    const box = n => page.getByLabel('Use cue ' + n, { exact: true })
    await expect(box(1)).toBeChecked()
    await expect(box(2)).toBeDisabled()
    await expect(box(3)).not.toBeChecked()
    await expect(box(4)).toBeDisabled()
    await page.click('#cueClear')
    await expect(page.locator('#cueApply')).toBeDisabled()
    await page.click('#cueAll')
    await expect(box(2)).not.toBeChecked()
    await expect(box(3)).toBeChecked()
    await box(3).uncheck()
    await box(3).check()
    await box(5).uncheck()
    await expect(page.locator('#cueStatus')).toHaveText('2 of 5 selected')
    await page.click('#cueApply')
    await expect(page.locator('#cueEditor')).toHaveCount(0)
    const dot = n => page.locator('[data-row="0"] .dot[data-at="' + n + '"]')
    await expect(dot(6)).toHaveCount(1)
    await expect(dot(18)).toHaveCount(0)
    await page.click('header [data-action="undo"]')
    await expect(dot(6)).toHaveCount(0)
    await page.click('header [data-action="redo"]')
    await expect(dot(6)).toHaveCount(1)

    const lane = async i => page.locator('[data-row="' + i + '"] .lane').boundingBox()
    const point = (rect, n) => [rect.x + (rect.width * (n - 0.5)) / 102, rect.y + 5]
    const top = await lane(0),
      bottom = await lane(1)
    await page.mouse.move(...point(top, 23))
    await page.keyboard.down('Shift')
    await page.mouse.down()
    await page.mouse.move(...point(bottom, 25), { steps: 5 })
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await expect(page.locator('#rangeInfo')).toHaveText('Cels 23–25 × 2')
    await page.locator('[data-row="1"] .trackName').click({ modifiers: ['ControlOrMeta'] })
    await expect(page.locator('#rangeInfo')).toHaveText('Cels 23–25')
    await page.locator('[data-row="1"] .trackName').click({ modifiers: ['ControlOrMeta'] })
    await expect(page.locator('#rangeInfo')).toHaveText('Cels 23–25 × 2')
    await page.click('#rangeMotion')
    for (let i = 0; i < 6; i++) await page.keyboard.press('Alt+ArrowRight')
    await expect(page.locator('.dot[data-at="29"]')).toHaveCount(2)
    await expect(page.locator('.diamond[data-at="30"]')).toHaveCount(2)
    await page.click('header [data-action="undo"]')
    await expect(page.locator('.diamond[data-at="29"]')).toHaveCount(2)
    await page.click('header [data-action="redo"]')

    await page.setInputFiles('#openAudio', clickAt('first.wav', 24000))
    await expect(page.locator('#audioAdd')).toBeVisible()
    const picker = page.waitForEvent('filechooser')
    await page.click('#audioAdd')
    await (await picker).setFiles(clickAt('second.wav', 156000))
    await expect(page.locator('.audioName')).toHaveText('second.wav')
    await expect(page.locator('.audioLane')).toHaveCount(2)
    await page.fill('#audioOffset', '12000')
    await page.press('#audioOffset', 'Enter')
    await page.fill('#audioGain', '50')
    await page.press('#audioGain', 'Enter')
    await page.setInputFiles('#openAudio', clickAt('new take.wav', 156000))
    await expect(page.locator('.audioName')).toHaveText('new take.wav')
    await expect(page.locator('#audioOffset')).toHaveValue('12000')
    await page.click('[data-sound="audio"] .audioInfo')
    await expect(page.locator('#audioGain')).toHaveValue('100')
    await page.click('#audioMute')
    await page.click('header [data-action="export"]')
    await expect(page.locator('[name="sound"]')).toBeChecked()
    await page.keyboard.press('Escape')
    await page.click('#audioMute')
    for (const width of [880, 1024, 1380]) {
      await page.setViewportSize({ width, height: 900 })
      for (const selector of ['#audioBar', '#timingBar']) {
        assert.equal(
          await page.locator(selector).evaluate(el => el.scrollWidth <= el.clientWidth),
          true,
          selector + ' overflow at ' + width
        )
      }
    }
    const saved = await save('header [data-action="save"]')
    const {
      layers: [mouth, eyes],
      audio,
      audio2
    } = parseProject(saved.toString())
    assert.deepEqual(mouth.cuePins, [10, 11, 15, 16])
    assert.equal(mouth.cels[6], mouth.library[1])
    assert.equal(mouth.cels[12], mouth.library[1])
    assert.equal(mouth.cels[10], mouth.library[1])
    assert.equal(mouth.cels[15], mouth.library[1])
    assert.equal(eyes.keys[30].x, 4)
    assert.equal(audio.muted, false)
    assert.equal(audio2.offset, 12000)
    assert.equal(audio2.gain, 0.5)
    await page.click('#audioRemove')
    await expect(page.locator('.audioName')).toHaveText('new take.wav')
    await open(saved)
    await expect(page.locator('.audioLane')).toHaveCount(2)
    await expect(page.locator('.cuePinMark')).toHaveCount(4)
    await page.click('header [data-action="export"]')
    const movie = await save('dialog .primary')
    const decoded = await page.evaluate(async encoded => {
      const data = Uint8Array.fromBase64(encoded)
      const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(data.buffer)
      const pcm = buffer.getChannelData(0)
      const clicks = []
      for (let i = 0; i < pcm.length; i++) {
        if (Math.abs(pcm[i]) < 0.18) continue
        const peak = Math.max(...pcm.slice(i, i + 100))
        clicks.push([i, peak])
        i += 2000
      }
      return { clicks, duration: buffer.duration }
    }, movie.toString('base64'))
    assert.equal(decoded.clicks.length, 2)
    t.diagnostic('Decoded 48 kHz pulse samples and peaks ' + JSON.stringify(decoded))
    assert.ok(Math.abs(decoded.duration - 102 / 24) < 1 / 24)
    assert.ok(Math.abs(decoded.clicks[0][0] - 24000) < 20, JSON.stringify(decoded))
    assert.ok(Math.abs(decoded.clicks[1][0] - 168000) < 20, JSON.stringify(decoded))
    const ratio = decoded.clicks[1][1] / decoded.clicks[0][1]
    assert.ok(ratio > 0.38 && ratio < 0.62)
    assert.deepEqual(errors, [])
  }
)
