import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'

test('OpenRaster reopens with separate paint layers, replaced cels undo, and unsupported XML is refused', async t => {
  process.env.PORT = '0'
  const { server } = await import('../scripts/preview.js')
  t.after(() => server.close())
  if (!server.listening) await once(server, 'listening')
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1450, height: 925 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.waitForSelector('body[data-ready=true]')
  const pixels = () => page.locator('#canvas').evaluate(c => c.toDataURL())
  const sample = await pixels()
  const download = page.waitForEvent('download')
  await page.click('header [data-action=export]')
  await page.selectOption('#dialog [name=format]', 'ora')
  await page.click('#dialog .primary')
  const buffer = await readFile(await (await download).path())
  const load = async dest => {
    await page.setInputFiles('#openOra', { name: 'wind.ora', mimeType: 'image/openraster', buffer })
    await page.selectOption('#oraWhere', dest)
    await page.click('#oraImport .primary')
    await page.waitForSelector('#oraImport', { state: 'detached' })
  }
  await load('new')
  await expect(page.locator('#rows .layer')).toHaveCount(7)
  assert.equal(await pixels(), sample)
  await page.locator('#rows .layer').nth(1).click()
  await load('replace')
  assert.notEqual(await pixels(), sample)
  await page.keyboard.press('Control+z')
  assert.equal(await pixels(), sample)
  await load('add')
  await expect(page.locator('#rows .layer')).toHaveCount(14)
  const result = await page.evaluate(async () => {
    const { readOra } = await import('./ora-reader.js')
    const { writeZip } = await import('./export.js')
    const chunks = []
    const encoder = new TextEncoder()
    await writeZip(
      [
        { name: 'mimetype', data: encoder.encode('image/openraster') },
        { name: 'stack.xml', data: encoder.encode('<!DOCTYPE image><image/>') }
      ],
      chunk => chunks.push(chunk)
    )
    return readOra(new File(chunks, 'sample.ora')).then(
      () => false,
      () => true
    )
  })
  assert.ok(result)
  assert.deepEqual(errors, [])
})
