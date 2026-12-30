import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'

test(
  'lighting preview, explicit matte, editable preset, export and re-open agree',
  { timeout: 80000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1480, height: 960 } })
    page.setDefaultTimeout(7000)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    const click = s => page.click(s)
    const pixels = (selector = '#canvas') => page.locator(selector).evaluate(c => c.toDataURL())
    const download = async selector => {
      const wait = page.waitForEvent('download')
      await click(selector)
      return readFile(await (await wait).path())
    }
    await click('nav [data-menu=File]')
    await click('#menu [data-action=ravine]')
    const seek = async n => {
      await page.fill('#frame', String(n))
      await page.locator('#frame').press('Enter')
    }
    await seek(23)
    const before = await pixels()
    await click('[data-panel=effects]')
    await click('#lightOpen')
    await page.selectOption('#lightPreset', 'night')
    await page.selectOption('#lightMatte', { label: 'Fox' })
    await click('#lightDiagram [data-node="1"]')
    await page.fill('#light-value', '80')
    await page.locator('#light-value').blur()
    const after = await pixels('#lightPreview')
    assert.ok(before !== after)
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'docs/lighting.png' })
    await click('#lightCompare')
    assert.ok(before === (await pixels('#lightPreview')))
    await click('#lightCompare')
    const preset = await download('#saveLight')
    assert.equal(JSON.parse(preset).graph.nodes[1].value, 80)
    await click('#lightAdd')
    await click('#lightRemove')
    await page.setInputFiles('#lightFile', {
      name: 'test.light.json',
      mimeType: 'application/json',
      buffer: preset
    })
    await click('#lightApply')
    assert.ok(after === (await pixels()))
    const project = await download('header .save')
    const opened = JSON.parse(project)
    assert.equal(opened.fxStacks[0].matte, opened.layers[1].id)
    await page.setInputFiles('#openFile', {
      name: 'test.celwick',
      mimeType: 'application/json',
      buffer: project
    })
    await expect(page.locator('#frame')).toHaveValue('1')
    for (const n of [11, 23, 36]) {
      await seek(n)
      const live = await pixels()
      if (n === 23) assert.ok(live === after)
      await click('header [data-action=export]')
      await page.selectOption('#dialog [name=format]', 'png')
      const bytes = await download('#dialog .primary')
      assert.ok(bytes.equals(Buffer.from(live.split(',')[1], 'base64')), 'PNG changed at ' + n)
    }
    await page.setViewportSize({ width: 1024, height: 700 })
    await page.locator('#rows .layer').nth(1).click()
    await click('[data-panel=effects]')
    await click('#lightOpen')
    await click('#lightOff')
    await seek(23)
    assert.ok(before === (await pixels()))
    assert.deepEqual(errors, [])
  }
)
