import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { createProject, serialize } from '../src/model.js'
import { parseBoard } from '../src/sequence.js'
import { readOtio } from '../src/otio.js'

test(
  'approve, revise linked cuts, print a PDF and exchange real mixed-rate references',
  { timeout: 90000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1450, height: 925 } })
    page.setDefaultTimeout(7500)
    const errors = []
    page.on('pageerror', error => {
      errors.push(error.message)
      console.error(error.message)
    })
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    await mkdir('dist', { recursive: true })
    const click = id => page.click('#' + id)
    const inputFile = (id, name, buffer) =>
      page.setInputFiles('#' + id, { name, mimeType: 'application/octet-stream', buffer })
    const download = async selector => {
      const file = page.waitForEvent('download', { timeout: 45000 })
      await page.click(selector)
      const data = await file
      return readFile(await data.path())
    }
    async function review(state, comment) {
      await click('cutReview')
      await page.selectOption('#reviewState', state)
      await page.fill('#reviewComment', comment)
      await click('reviewSave')
    }
    const card = i => page.locator('#cutStrip button').nth(i)
    await page.keyboard.press('q')
    await click('cutExample')
    await review('approved', 'Good. Keep this opening.')
    await click('cutPending')
    await expect(page.locator('#cutName')).toHaveText('Wind at the Window')
    await review('changes', 'Try a shorter hold before the cut.')
    await card(2).click()
    await review('approved', 'The dust lands on the contact.')
    await click('cutCopy')
    await expect(page.locator('#cutReview')).toContainText('Draft')
    await page.fill('#cutIn', '23')
    await page.locator('#cutIn').blur()
    await expect(page.locator('#cutReview')).toContainText('r2')
    await click('cutUpdate')
    await expect(card(2)).toContainText('Needs review')
    await expect(card(3)).toContainText('r3')
    await expect(card(0)).toContainText('Approved')
    await card(2).click()
    await click('cutReview')
    await expect(page.locator('#reviewPast')).toContainText('dust lands')
    await click('reviewClose')
    await click('cutUndo')
    await expect(card(2)).toContainText('Approved')
    await click('cutRemove')
    await card(2).click()
    await page.locator('#cutScrub').fill('95')
    await click('cutPoster')
    await expect(page.locator('#cutClock')).toHaveText('95 / 120')
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'docs/board12.png' })
    await click('cutCopy')
    const pdf = await download('#boardPDF')
    assert.equal(pdf.subarray(0, 8).toString(), '%PDF-1.4')
    assert.equal(pdf.toString('latin1').split('/Type /Page ').length, 3)
    await writeFile('dist/board-review.pdf', pdf)
    await click('cutRemove')
    const extra = Buffer.from(serialize(createProject('Signal', 320, 180, 15, 30, '#34775e')))
    await click('cutImport')
    await inputFile('cutFile', 'signal.celwick', extra)
    await expect(page.locator('#cutClock')).toContainText('/ 132')
    await click('cutCopy')
    await writeFile('dist/board-review.celboard', await download('#boardSave'))
    await click('boardOtio')
    const timeline = await download('#otioSave')
    const plan = readOtio(timeline.toString())
    assert.equal(plan.cuts[2].saved.poster, 23)
    assert.equal(plan.refs.length, 4)
    assert.equal(plan.cuts.length, 5)
    await writeFile('dist/board-review.otio', timeline)
    const proxy = await download('#otioProxies .sourceChoice:last-child button')
    assert.ok(proxy.includes('V_VP'))
    const bundle = await download('#otioBundle')
    await writeFile('dist/board-review.otioz', bundle)
    assert.equal(bundle.readUInt16LE(bundle.length - 12), 6)
    assert.ok(bundle.includes('media/cw-04-Signal.webm'))
    await click('otioChoose')
    await inputFile('otioInput', 'review.otioz', bundle)
    await expect(page.locator('#otioResult')).toContainText('144 frames')
    await click('otioApply')
    await expect(page.locator('#cutStrip button')).toHaveCount(5)
    await expect(card(0)).toContainText('Approved')
    await page.setViewportSize({ width: 890, height: 660 })
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'dist/board-compact.png' })
    for (const css of ['.cutHead', '.cutControls', '.cutTransport']) {
      const fits = await page.locator(css).evaluate(node => node.scrollWidth <= node.clientWidth)
      assert.ok(fits, css + ' overflows a compact window')
    }
    await click('cutExample')
    await click('boardOtio')
    await inputFile('otioInput', 'review.otio', timeline)
    await expect(page.locator('#otioApply')).toBeDisabled()
    await expect(page.locator('#otioResult')).toContainText('Relink')
    await page.click('#otioSources .sourceChoice:last-child button')
    await inputFile('otioResolve', 'signal.celwick', extra)
    for (let i = 0; i < 3; i++) await page.locator('#otioSources select').nth(i).selectOption(String(i))
    await expect(page.locator('#otioApply')).toBeEnabled()
    await click('otioApply')
    const b = parseBoard((await download('#boardSave')).toString())
    assert.equal(b.cuts[3].id, b.cuts[4].id)
    assert.equal(b.cuts[0].review.state, 'review')
    assert.equal(b.sources[3].project.fps, 30)
    assert.deepEqual(errors, [])
  }
)
