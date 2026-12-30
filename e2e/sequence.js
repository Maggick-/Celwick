import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { parseBoard } from '../src/sequence.js'

test(
  'assemble, retime, save, relink, render and recover a sequence in Chrome',
  { timeout: 120000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1450, height: 925 }, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    page.setDefaultTimeout(8500)
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    const click = selector => page.click(selector)
    const field = async (id, text) => {
      await page.fill(id, text)
      await page.locator(id).blur()
    }
    const download = async selector => {
      const get = page.waitForEvent('download', { timeout: 80000 })
      await click(selector)
      const file = await get
      return { data: await readFile(await file.path()), file }
    }
    await page.keyboard.press('q')
    await click('#cutExample')
    await expect(page.locator('#cutStrip button')).toHaveCount(3)
    await click('#cutPlay')
    await expect.poll(() => page.locator('#cutScrub').inputValue().then(Number)).toBeGreaterThan(3)
    await click('#cutPlay')
    await page.locator('#cutScrub').fill('95')
    await mkdir('dist', { recursive: true })
    await page.screenshot({ path: process.env.CELWICK_CAPTURE ? 'docs/sequence.png' : 'dist/sequence.png' })
    const demo = await download('#cutWeb')
    assert.ok(demo.data.includes('V_VP'))
    if (process.env.CELWICK_CAPTURE) await demo.file.saveAs('dist/Over-the-pass.webm')
    await field('#cutIn', '10')
    await field('#cutNote', 'Match turn')
    await click('#cutLeft')
    await click('#cutCopy')
    await expect(page.locator('#cutSource')).toContainText('2 linked')
    await click('#cutUndo')
    await expect(page.locator('#cutClock')).toContainText('/ 111')
    const portable = await download('#boardSave')
    const b = parseBoard(portable.data.toString())
    assert.equal(b.cuts[1].note, 'Match turn')
    assert.equal(b.cuts[1].first, 10)
    await click('#cutRemove')
    await page.setInputFiles('#boardFile', {
      name: 'test.celboard',
      mimeType: 'application/octet-stream',
      buffer: portable.data
    })
    await expect(page.locator('#cutStrip button')).toHaveCount(3)
    await click('#cutLink')
    await page.setInputFiles('#cutFile', 'test/fixtures/windward-v1.json')
    await expect(page.locator('#cutSource')).toContainText('windward-v1.json')
    await field('#cutOut', '3')
    await click('#cutRight')
    await click('#cutRemove')
    await click('#cutRemove')
    await field('#cutIn', '1')
    await field('#cutOut', '4')
    const zip = await download('#cutBatch')
    assert.ok(zip.data.includes('shot-01/frame-0004.png'))
    assert.equal(zip.data.readUInt16LE(zip.data.length - 12), 4)
    await click('#boardClose')
    await click('[data-panel=effects]')
    await click('#fxOpen')
    await click('#fxAdd')
    await click('#addFilter')
    await click('#fxApply')
    await expect(page.locator('#fxOpen')).toContainText('Effect group')
    await click('[data-menu=Help]')
    await click('#menu [data-action=customKeys]')
    await page.selectOption('#customKeys [name=sequence]', 'z')
    await click('#customKeys .primary')
    await page.waitForTimeout(650)
    await page.reload()
    await page.waitForSelector('body[data-ready=true]')
    await page.keyboard.press('z')
    await expect(page.locator('#cutClock')).toHaveText('1 / 4')
    await click('#boardClose')
    await expect(page.locator('#fxOpen')).toContainText('Effect group')
    await click('[data-menu=File]')
    await click('#menu [data-action=demo]')
    await click('#dialog .primary')
    await page.waitForTimeout(650)
    await click('[data-menu=File]')
    await click('#menu [data-action=recovery]')
    await expect(page.locator('#recentDrafts span')).toHaveCount(2)
    await page.locator('#recentDrafts span').nth(1).click()
    await expect(page.locator('#fxOpen')).toContainText('Effect group')
    assert.deepEqual(errors, [])
  }
)
