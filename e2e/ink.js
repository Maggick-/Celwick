import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'

test(
  'derive a fence, apply a directional texture, change one palette and register two scans',
  { timeout: 100000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1380, height: 890 } })
    page.setDefaultTimeout(8500)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    const click = s => page.click(s)
    const val = (s, n) => page.fill(s, String(n))
    const get = async s => {
      const wait = page.waitForEvent('download', { timeout: 25000 })
      await click(s)
      return readFile(await (await wait).path())
    }
    const save = async () => parseProject((await get('header .save')).toString())

    const menu = async action => {
      await click('nav [data-menu=File]')
      await click('#menu [data-action=' + action + ']')
    }
    const pixels = () => page.locator('#canvas').evaluate(c => c.toDataURL())
    const pixel = (x, y) =>
      page
        .locator('#canvas')
        .evaluate((c, pt) => Array.from(c.getContext('2d').getImageData(...pt, 1, 1).data), [x, y])
    await menu('new')
    await val('[name=w]', 600)
    await val('[name=h]', 360)
    await click('#dialog .primary')
    const drag = async (x, y, u, v) => {
      const b = await page.locator('#canvas').boundingBox()
      await page.mouse.move(b.x + x * b.width, b.y + y * b.height)
      await page.mouse.down()
      await page.mouse.move(b.x + u * b.width, b.y + v * b.height, { steps: 12 })
      await page.mouse.up()
    }
    await click('[data-action=rect]')
    await drag(0.2, 0.2, 0.8, 0.8)
    await click('#inkSetup')
    await page.selectOption('#inkFence', 'derive')
    await page.check('#inkHide')
    await click('#inkApply')
    await click('[data-plane=paint]')
    await page.keyboard.press('f')
    await click('[data-swatch=sw7]')
    await page.locator('#canvas').click()
    assert.deepEqual(await pixel(300, 180), [221, 85, 68, 255])
    assert.deepEqual(await pixel(50, 20), [255, 255, 255, 255])
    await click('#inkSetup')
    await click('#inkPanel [data-tab=overrides]')
    await page.selectOption('#inkSwatch', 'sw7')
    await page.locator('#inkColor').evaluate(el => {
      el.value = '#6344bb'
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click('#inkApply')
    assert.deepEqual(await pixel(300, 180), [99, 68, 187, 255])
    await click('[data-plane=underlay]')
    await page.keyboard.press('u')
    await click('[data-swatch=sw0]')
    await drag(0.05, 0.5, 0.95, 0.5)
    assert.deepEqual(await pixel(90, 180), [32, 36, 49, 255])
    assert.deepEqual(await pixel(300, 180), [99, 68, 187, 255])
    await page.keyboard.press('e')
    await drag(0.15, 0.35, 0.15, 0.65)
    assert.deepEqual(await pixel(90, 180), [255, 255, 255, 255])
    assert.deepEqual(await pixel(300, 180), [99, 68, 187, 255])
    await click('[data-plane=overlay]')
    await page.keyboard.press('u')
    await click('[data-swatch=sw9]')
    await click('#inkSetup')
    await click('#inkPanel [data-tab=pencil]')
    await page.selectOption('#inkGrain', 'bristle')
    await click('#inkApply')
    await drag(0.1, 0.1, 0.9, 0.9)
    const before = await pixels()
    const exportPng = async () => {
      await click('header [data-action=export]')
      await page.selectOption('#dialog [name=format]', 'png')
      return get('#dialog .primary')
    }
    assert.ok((await exportPng()).equals(Buffer.from(before.split(',')[1], 'base64')))
    const file = await get('header .save')
    const shot = parseProject(file.toString())
    assert.equal(shot.layers[0].cels[1].strokes.at(-1).grain.tile, 'bristle')
    await page.setInputFiles('#openFile', {
      name: 'Ink.celwick',
      mimeType: 'application/json',
      buffer: file
    })
    await expect(page.locator('[data-plane=ink]')).toHaveClass(/current/)
    assert.ok((await pixels()) === before)
    const scan = async n =>
      Buffer.from(
        await page.evaluate(n => {
          const c = Object.assign(document.createElement('canvas'), { width: 600, height: 360 })
          const g = c.getContext('2d')
          g.fillStyle = '#ffffff'
          g.fillRect(0, 0, 600, 360)
          g.fillStyle = '#000000'
          g.fillRect(200 + n, 170, 48, 10)
          g.fillRect(120 + n, 72, 6, 6)
          g.fillRect(480 + n, 72, 6, 6)
          return c.toDataURL().split(',')[1]
        }, n),
        'base64'
      )
    await menu('scans')
    await page.setInputFiles('#scanInput', [
      { name: 'Ink2.png', mimeType: 'image/png', buffer: await scan(15) },
      { name: 'Ink1.png', mimeType: 'image/png', buffer: await scan(0) }
    ])
    await expect(page.locator('#scanFiles button')).toHaveCount(2)
    const b = await page.locator('.scanPreview canvas').boundingBox()
    for (const i of [0, 1]) {
      await page.locator('#scanFiles button').nth(i).click()
      for (const x of [120, 480])
        await page.mouse.click(b.x + ((x + 15 * i) * b.width) / 600, b.y + b.height * 0.2)
    }
    await page.selectOption('#scanMode', 'trace')
    await expect(page.locator('#scanApply')).toBeEnabled()
    await click('#scanApply')
    await expect(page.locator('#scans')).toHaveCount(0)
    const next = await save()
    assert.equal(next.layers[0].name, 'Registered ink')
    assert.equal(next.layers[1].visible, false)
    assert.ok(next.layers[1].locked)
    assert.ok(next.layers[0].cels[3].image)
    const registered = await page.evaluate(
      async urls => {
        const c = Object.assign(document.createElement('canvas'), { width: 600, height: 360 })
        const ctx = c.getContext('2d', { willReadFrequently: true })
        const starts = []
        for (const url of urls) {
          const b = new Image()
          b.src = url
          await b.decode()
          ctx.clearRect(0, 0, c.width, c.height)
          ctx.drawImage(b, 0, 0)
          const row = ctx.getImageData(0, 172, 600, 1).data
          starts.push(
            Array.from(row)
              .filter((_, i) => i % 4 === 3)
              .findIndex(a => a > 127)
          )
        }
        return starts
      },
      [next.layers[0].cels[1].image, next.layers[0].cels[3].image]
    )
    assert.equal(registered[0], 200)
    assert.ok(Math.abs(registered[0] - registered[1]) <= 2)
    assert.notEqual(next.layers[1].cels[1].image, next.layers[1].cels[3].image)
    assert.deepEqual(errors, [])
  }
)
