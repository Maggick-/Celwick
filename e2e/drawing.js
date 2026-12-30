import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'

test(
  'edit ink and paint, key the camera, mask a layer, and verify a full-size pan',
  { timeout: 90000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1430, height: 910 } })
    page.setDefaultTimeout(6500)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('http://127.0.0.1:' + server.address().port)
    const click = s => page.locator(s).first().click()
    const go = action => click('[data-action="' + action + '"]:visible')
    const menu = async key => {
      await click('nav [data-menu=File]')
      await click('#menu [data-action="' + key + '"]')
    }
    const submit = () => click('dialog .primary')
    const input = async (s, val) => {
      await page.fill(s, String(val))
      await page.locator(s).press('Enter')
    }
    const getDownload = async cb => {
      const wait = page.waitForEvent('download')
      await cb()
      const download = await wait
      return readFile(await download.path())
    }
    const shot = async () => parseProject((await getDownload(() => go('save'))).toString())
    const pixel = (x, y) =>
      page
        .locator('#canvas')
        .evaluate(
          (canvas, [x, y]) => Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data),
          [x, y]
        )
    const drag = async (x, y, x2, y2, selector = '#canvas') => {
      const r = await page.locator(selector).boundingBox()
      await page.mouse.move(r.x + x * r.width, r.y + y * r.height)
      await page.mouse.down()
      await page.mouse.move(r.x + x2 * r.width, r.y + y2 * r.height, { steps: 12 })
      await page.mouse.up()
    }
    await expect(page.locator('.layer')).toHaveCount(6)
    await menu('new')
    await page.fill('[name=w]', '600')
    await page.fill('[name=h]', '360')
    await submit()
    await expect(page.locator('#title')).toHaveText('Untitled')
    await go('rect')
    await drag(0.2, 0.2, 0.8, 0.8)
    await go('fill')
    await click('[data-plane=paint]')
    await click('[data-swatch=sw7]')
    await page.locator('#canvas').click()
    assert.deepEqual(await pixel(300, 180), [221, 85, 68, 255])
    assert.deepEqual(await pixel(30, 180), [255, 255, 255, 255])
    assert.deepEqual(await pixel(120, 180), [32, 36, 49, 255])
    await go('palette')
    await page.fill('dialog [name=shade]', '#154575')
    await submit()
    await expect.poll(() => pixel(300, 180)).toEqual([21, 69, 117, 255])
    await go('undo')
    assert.deepEqual(await pixel(300, 180), [221, 85, 68, 255])
    await go('redo')
    await go('points')
    await drag(0.2, 0.5, 0.2, 0.5)
    await drag(0.2, 0.2, 0.1, 0.1)
    await go('brush')
    assert.deepEqual(await pixel(90, 45), [21, 69, 117, 255])
    await go('camera')
    await input('#x', 50)
    await page.selectOption('#ease', 'curve')
    await drag(0.33, 0.88, 0.13, 0.43, '#curve')
    await input('#bend', -20)
    await input('#frame', 9)
    await input('#x', 100)
    await expect(page.locator('[data-row="-1"] .diamond')).toHaveCount(2)
    const p = await shot()
    assert.equal(p.camera.keys[1].bend, -20)
    assert.ok(p.camera.keys[1].curve[0] < 0.2)
    assert.ok(Math.abs(p.layers[0].cels[1].strokes[0].points[0][0] - 60) < 2)
    assert.equal(p.layers[0].cels[1].strokes[1].plane, 'paint')
    assert.equal(p.layers[0].cels[1].strokes[1].swatch, 'sw7')
    await go('first')
    await go('brush')
    await click('#layers [data-action=addLayer]')
    await go('fill')
    await click('[data-plane=ink]')
    await click('[data-swatch=sw9]')
    await page.locator('#canvas').click()
    await click('[data-panel=effects]')
    await page.selectOption('#mask', { index: 1 })
    await click('[aria-label="Hide Drawing 1"]')
    assert.deepEqual(await pixel(280, 180), [255, 193, 94, 255])
    assert.deepEqual(await pixel(560, 180), [255, 255, 255, 255])
    await click('#invert')
    assert.deepEqual(await pixel(280, 180), [255, 255, 255, 255])
    await page.selectOption('#blend', 'multiply')
    assert.equal((await shot()).layers[0].blend, 'multiply')
    // Create a source wider than the shot so the test catches pre-cropped imports.
    const img = await page.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 1200
      c.height = 360
      const g = c.getContext('2d')
      g.fillStyle = '#fe0000'
      g.fillRect(0, 0, 900, 360)
      g.fillStyle = '#00fe00'
      g.fillRect(900, 0, 300, 360)
      return c.toDataURL().split(',')[1]
    })
    const wait = page.waitForEvent('filechooser')
    await go('backdrop')
    await (
      await wait
    ).setFiles({ name: 'Wide.png', mimeType: 'image/png', buffer: Buffer.from(img, 'base64') })
    await expect(page.locator('.layer')).toHaveCount(3)
    await go('camera')
    await input('#x', 300)
    assert.deepEqual(await pixel(590, 180), [0, 254, 0, 255])
    await click('[data-panel=effects]')
    await input('#depth', 0)
    assert.deepEqual(await pixel(590, 180), [254, 0, 0, 255])
    const saved = await shot()
    assert.equal(saved.layers[0].cels[1].width, 1200)
    assert.equal(saved.layers[0].depth, 0)
    assert.deepEqual(errors, [])
  }
)
