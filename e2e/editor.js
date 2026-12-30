import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { once } from 'node:events'
import { parseProject } from '../src/model.js'

test('draw, retime, transform, recover, save and render in Chrome', { timeout: 120000 }, async t => {
  process.env.PORT = '0'
  const { server } = await import('../scripts/preview.js')
  t.after(() => server.close())
  if (!server.listening) await once(server, 'listening')
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1480, height: 940 } })
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.setDefaultTimeout(7000)
  const go = key =>
    page
      .locator('[data-action="' + key + '"]:visible')
      .first()
      .click()
  const menu = async (name, key) => {
    await page.click('[data-menu="' + name + '"]')
    await page.click('#menu [data-action="' + key + '"]')
  }
  const submit = () => page.click('dialog .primary')
  const frame = page.locator('#frame')
  const changeFrame = async n => {
    await frame.fill(String(n))
    await frame.press('Enter')
  }
  const draw = async (from, to) => {
    await page.mouse.move(...from)
    await page.mouse.down()
    await page.mouse.move(...to, { steps: 10 })
    await page.mouse.up()
  }
  const capture = async action => {
    const wait = page.waitForEvent('download', { timeout: 45000 })
    await action()
    const result = await wait
    assert.equal(await result.failure(), null)
    return result
  }
  const render = async format => {
    await go('export')
    await page.selectOption('[name="format"]', format)
    return capture(submit)
  }
  await page.goto('http://127.0.0.1:' + server.address().port)
  await expect(page.locator('.layer')).toHaveCount(6)
  await expect(page.locator('#title')).toHaveText('Windward')
  if (process.env.CELWICK_CAPTURE) {
    await mkdir('dist', { recursive: true })
    await page.screenshot({ path: 'dist/editor.png' })
  }
  const lane = await page.locator('[data-row="1"] .lane').boundingBox()
  const start = await page.locator('[data-row="1"] [data-at="3"]').boundingBox()
  const a = start.x + start.width / 2,
    b = start.y + start.height / 2
  await draw([a, b], [a + lane.width / 48, b])
  await expect(page.locator('[data-row="1"] [data-at="4"]')).toHaveCount(1)
  await go('undo')
  await expect(page.locator('[data-row="1"] [data-at="3"]')).toHaveCount(1)
  await go('first')
  await go('play')
  await expect.poll(async () => Number(await frame.inputValue())).toBeGreaterThan(2)
  await go('play')
  await go('first')
  await go('onion')
  const video = await render('webm')
  assert.match(video.suggestedFilename(), /\.webm$/)
  if (process.env.CELWICK_CAPTURE) await video.saveAs('dist/Windward.webm')
  const zip = await render('zip')
  const bytes = await readFile(await zip.path())
  assert.equal(bytes.readUInt16LE(bytes.length - 12), 48)
  await menu('File', 'new')
  await page.fill('dialog [name="name"]', 'In flight')
  await page.fill('dialog [name="length"]', '24')
  await submit()
  await expect(page.locator('#title')).toHaveText('In flight')
  await expect(page.locator('.layer')).toHaveCount(1)
  const rect = await page.locator('#canvas').boundingBox()
  const pt = (x, y) => [rect.x + rect.width * x, rect.y + rect.height * y]
  const pixel = () =>
    page.locator('#canvas').evaluate(c => Array.from(c.getContext('2d').getImageData(640, 360, 1, 1).data))
  await draw(pt(0.4, 0.5), pt(0.6, 0.5))
  assert.deepEqual(await pixel(), [32, 36, 49, 255])
  await changeFrame(3)
  await go('blank')
  assert.deepEqual(await pixel(), [255, 255, 255, 255])
  await go('onion')
  assert.notDeepEqual(await pixel(), [255, 255, 255, 255])
  await go('onion')
  await go('undo')
  assert.deepEqual(await pixel(), [32, 36, 49, 255])
  await go('move')
  await draw(pt(0.5, 0.5), pt(0.5, 0.65))
  await expect(page.locator('.diamond')).toHaveCount(2)
  assert.deepEqual(await pixel(), [255, 255, 255, 255])
  await go('first')
  assert.deepEqual(await pixel(), [32, 36, 49, 255])
  await page.waitForTimeout(750)
  await page.reload()
  await expect(page.locator('#title')).toHaveText('In flight *')
  const file = await capture(() => go('save'))
  const path = await file.path()
  const project = parseProject(await readFile(path, 'utf8'))
  assert.equal(project.length, 24)
  assert.equal(project.layers[0].cels[1].strokes.length, 1)
  assert.ok(Math.abs(project.layers[0].keys[3].y - 108) < 3)
  await menu('File', 'demo')
  await page.setInputFiles('#openFile', path)
  await expect(page.locator('#title')).toHaveText('In flight')
  await go('first')
  const png = await render('png')
  assert.match(png.suggestedFilename(), /\.png$/)
  await page.setInputFiles('#openImage', {
    name: 'Tile.png',
    mimeType: 'image/png',
    buffer: await readFile(await png.path())
  })
  await expect(page.locator('.layer')).toHaveCount(2)
  await page.locator('#rows .layer').first().dblclick()
  await page.fill('dialog [name="name"]', 'Ink')
  await submit()
  await expect(page.locator('#rows .name').first()).toHaveText('Ink')
  assert.deepEqual(errors, [])
})
