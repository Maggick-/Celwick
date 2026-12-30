import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'

test(
  'Petal movie, editor-only perspective guides and version 3 project upgrade',
  { timeout: 100000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    await page.click('nav [data-menu=File]')
    await page.click('#menu [data-action=petal]')
    const pixels = () => page.locator('#canvas').evaluate(c => c.toDataURL())
    const before = await pixels()
    await page.click('nav [data-menu=View]')
    await page.click('#menu [data-action=guidePrefs]')
    await page.check('#guidePrefs [name=perspective]')
    await page.fill('#guidePrefs [name=left]', '-35')
    await page.click('#guidePrefs .primary')
    await expect(page.locator('#guides svg')).toBeVisible()
    assert.ok((await page.locator('#guides path').count()) > 12)
    assert.ok((await pixels()) === before)
    await page.keyboard.press('g')
    await expect(page.locator('#guides')).toBeHidden()
    await page.keyboard.press('g')
    const pending = page.waitForEvent('download', { timeout: 60000 })
    await page.click('header [data-action=export]')
    await page.click('#dialog .primary')
    const movie = await pending
    assert.match(movie.suggestedFilename(), /Petal.*\.webm$/i)
    assert.ok((await readFile(await movie.path())).includes('V_VP'))
    if (process.env.CELWICK_CAPTURE) {
      await mkdir('dist', { recursive: true })
      await movie.saveAs('dist/Petal.webm')
    }
    await page.setInputFiles('#openFile', 'docs/Silk.json')
    await expect(page.locator('#title')).toContainText('Silk')
    const oldPicture = await pixels()
    const saved = page.waitForEvent('download')
    await page.click('header .save')
    const file = await readFile(await (await saved).path())
    assert.equal(JSON.parse(file).version, 4)
    await page.fill('#frame', '3')
    await page.locator('#frame').press('Enter')
    await page.setInputFiles('#openFile', {
      name: 'Upgraded.celwick',
      mimeType: 'application/json',
      buffer: file
    })
    await expect(page.locator('#frame')).toHaveValue('1')
    assert.ok(oldPicture === (await pixels()))
    await page.click('#layers [data-action=addLayer]')
    await page.keyboard.press('g')
    await expect(page.locator('#guides')).toBeVisible()
    await page.keyboard.press('u')
    const b = await page.locator('#canvas').boundingBox()
    for (const free of [false, true]) {
      if (free) await page.keyboard.down('Shift')
      await page.mouse.move(b.x + b.width * 0.45, b.y + b.height * 0.8)
      await page.mouse.down()
      await page.mouse.move(b.x + b.width * 0.48, b.y + b.height * 0.22, { steps: 5 })
      await page.mouse.up()
      if (free) await page.keyboard.up('Shift')
    }
    const drawn = page.waitForEvent('download')
    await page.click('header .save')
    const project = JSON.parse(await readFile(await (await drawn).path()))
    const lines = project.layers[0].cels[1].strokes
    assert.equal(lines.length, 2)
    // Pointer and canvas coordinates round at different device scales.
    assert.ok(Math.abs(lines[0].points[0][0] - lines[0].points[1][0]) < 0.001)
    assert.ok(lines[1].points[1][0] - lines[1].points[0][0] > 20)
    assert.deepEqual(errors, [])
  }
)
