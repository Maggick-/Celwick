import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { createProject, serialize, demo } from '../src/model.js'
import { ravineDemo } from '../src/ravine.js'
import { addSource, newBoard, boardText, parseBoard, compile, soundtrack } from '../src/sequence.js'
import { waveBytes } from '../src/cuts.js'
import { petalDemo } from '../src/petal.js'
import { readOtio } from '../src/otio.js'

test(
  'animate opacity, compare approved frames, dissolve with a WAV, refresh a folder and reopen OTIOZ',
  { timeout: 140000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 } })
    page.setDefaultTimeout(9000)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    const click = id => page.click('#' + id)
    const image = sel => page.locator(sel).evaluate(c => c.toDataURL())
    const input = (id, name, buffer) =>
      page.setInputFiles('#' + id, { name, mimeType: 'application/octet-stream', buffer })
    const download = async sel => {
      const pending = page.waitForEvent('download', { timeout: 45000 })
      await page.click(sel)
      return readFile(await (await pending).path())
    }
    await mkdir('dist', { recursive: true })
    const mist = createProject('Mist', 320, 180, 36, 24, null)
    mist.layers[0].cels[1].strokes = [
      {
        tool: 'polygon',
        size: 1,
        opacity: 100,
        color: '#34bbbb',
        points: [
          [0, 0, 1],
          [0, 180, 1],
          [320, 180, 1],
          [320, 0, 1]
        ]
      }
    ]
    await input('openFile', 'Mist.celwick', Buffer.from(serialize(mist)))
    await expect(page.locator('#title')).toContainText('Mist')
    for (const [at, v] of [
      [1, 0],
      [17, 100]
    ]) {
      await click('opacityKeys')
      await page.fill('#opacityFrame', String(at))
      await page.fill('#opacityValue', String(v))
      await page.click('#opacityPanel .primary')
    }
    for (const n of [1, 9, 17]) {
      await page.fill('#frame', String(n))
      await page.locator('#frame').press('Enter')
      const alpha = await page
        .locator('#canvas')
        .evaluate(c => c.getContext('2d').getImageData(150, 90, 1, 1).data[3])
      assert.ok(Math.abs(alpha - ((n - 1) * 255) / 16) < 1, 'Alpha at ' + n + ' = ' + alpha)
      const live = await image('#canvas')
      await page.click('header [data-action=export]')
      await page.selectOption('#dialog [name=format]', 'png')
      assert.ok((await download('#dialog .primary')).equals(Buffer.from(live.split(',')[1], 'base64')))
    }
    await download('header .save')
    const a = demo(),
      b = ravineDemo()
    b.fps = 30
    let board = addSource(addSource(newBoard(), a), b)
    board.cuts[0].last = 24
    board.cuts[1].first = 9
    board.cuts[1].last = 38
    await page.keyboard.press('q')
    await input('boardFile', 'Rushes.celboard', Buffer.from(boardText(board)))
    await expect(page.locator('#cutClock')).toHaveText('1 / 48')
    await click('cutReview')
    await page.selectOption('#reviewState', 'approved')
    await click('reviewSave')
    await click('cutLink')
    await input('cutFile', 'Petal.celwick', Buffer.from(serialize(petalDemo())))
    await expect(page.locator('#cutName')).toHaveText('Petal')
    await click('cutCompare')
    await expect(page.locator('#revisionView p')).toContainText('1 revised')
    await page.locator('#revisionView img').evaluate(img => img.decode())
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'docs/revisions17.png' })
    await click('compareWipe')
    await page.locator('#wipePosition').fill('32')
    assert.ok(
      (await page.locator('#revisionView canvas').evaluate(c => getComputedStyle(c).clipPath)).includes(
        '32%'
      )
    )
    await click('compareWipe')
    await click('compareSelect')
    await click('cutToolsOpen')
    await page.fill('#crossIn', '12')
    await page.fill('#crossOut', '6')
    await click('toolsApply')
    await expect(page.locator('#crossWarning')).toContainText('handles')
    await page.fill('#crossIn', '6')
    const impulse = new Int16Array(32000)
    impulse[0] = 15678
    const wav = waveBytes({ pcm: Buffer.from(impulse.buffer).toString('base64'), channels: 1 })
    await input('stemInput', 'Click.wav', Buffer.from(wav))
    await expect(page.locator('#stemStatus')).toContainText('Click')
    await page.fill('#stemStart', '13')
    await page.fill('#stemShift', '37')
    await click('toolsApply')
    await expect(page.locator('#cutToolsOpen')).toContainText('Dissolve 12f')
    await page.locator('#cutScrub').fill('23')
    const picture = await image('#cutStage')
    await page.locator('#cutScrub').fill('24')
    await page.locator('#cutScrub').fill('23')
    assert.ok(picture === (await image('#cutStage')))
    await click('cutToolsOpen')
    await expect(page.locator('#cacheStats')).toContainText(/[1-9]\d* hits/)
    await click('toolsClose')
    const saved = await download('#boardSave')
    const opened = parseBoard(saved.toString())
    assert.equal(soundtrack(compile(opened)).findIndex(Boolean), 24037 * 2)
    await writeFile('dist/cross.celboard', saved)
    await click('boardOtio')
    const raw = await download('#otioSave')
    const parsed = readOtio(raw.toString())
    assert.equal(parsed.audio.start, 24037)
    assert.deepEqual(parsed.cuts[0].dissolve, { before: 6, after: 6 })
    await writeFile('dist/cross.otio', raw)
    assert.ok((await download('#otioSaveStem')).equals(Buffer.from(wav)))
    // Replace the destination picker only. Use Chrome's real origin-private filesystem.
    await page.evaluate(() => {
      window.showDirectoryPicker = () => navigator.storage.getDirectory()
    })
    for (const counts of ['3 written · 0 verified', '0 written · 3 verified']) {
      await click('otioFolder')
      await expect(page.locator('#otioResult')).toContainText(counts, { timeout: 40000 })
    }
    const bundle = await download('#otioBundle')
    await writeFile('dist/cross.otioz', bundle)
    assert.ok(bundle.includes('media/cw-dialogue.wav'))
    await input('otioInput', 'cross.otioz', bundle)
    await expect(page.locator('#otioResult')).toContainText('48 frames')
    await click('otioApply')
    const returned = parseBoard((await download('#boardSave')).toString())
    assert.ok(returned.cuts[0].approval.image === opened.cuts[0].approval.image)
    assert.ok(returned.stem.track.pcm === opened.stem.track.pcm)
    assert.equal(returned.stem.track.name, opened.stem.track.name)
    assert.equal(soundtrack(compile(returned)).findIndex(Boolean), 24037 * 2)
    assert.deepEqual(returned.cuts[0].dissolve, opened.cuts[0].dissolve)
    await page.locator('#cutScrub').fill('23')
    assert.ok(picture === (await image('#cutStage')))
    await click('cutToolsOpen')
    await page.selectOption('#cacheSize', '32')
    await page.selectOption('#cacheScale', '0.25')
    await click('toolsClose')
    await page.locator('#cutStrip button').last().click()
    for (let i = 0; i < 3; i++) await click('cutCopy')
    await expect(page.locator('#cutStrip button')).toHaveCount(5)
    const pass = async () => {
      await page.evaluate(() => {
        const range = document.getElementById('cutScrub')
        for (let i = 1; i <= Number(range.max); i++) {
          range.value = i
          range.dispatchEvent(new Event('input'))
        }
      })
      await click('cutToolsOpen')
      const stats = await page.locator('#cacheStats').textContent()
      await click('toolsClose')
      return stats
    }
    const first = await pass(),
      second = await pass()
    const misses = s => +s.match(/(\d+) misses/)[1]
    assert.ok(misses(first) > 0)
    assert.equal(misses(first), misses(second))
    await page.locator('#cutStrip button').first().click()
    await click('cutLink')
    await input('cutFile', 'New.celwick', Buffer.from(serialize(demo())))
    await expect(page.locator('#cutName')).toHaveText('Windward')
    const revised = await pass()
    assert.ok(misses(revised) > misses(second))
    t.diagnostic(JSON.stringify({ first, second, revised }))
    assert.deepEqual(errors, [])
  }
)
