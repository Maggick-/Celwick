import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'

test(
  'Sidelong Glance links, detaches, pivots, changes parent and reuses a whole face',
  { timeout: 60_000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1366, height: 850 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(5000)
    const input = page.locator('#frame')
    async function jump(n) {
      await input.fill(String(n))
      await input.press('Enter')
    }
    async function download(selector) {
      const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)])
      return {
        name: file.suggestedFilename(),
        buffer: await readFile(await file.path()),
        mimeType: 'application/json'
      }
    }
    async function canvasPoint(x, y) {
      const rect = await page.locator('#canvas').boundingBox()
      await page.mouse.click(rect.x + (x * rect.width) / 1280, rect.y + (y * rect.height) / 720)
    }
    const shot = () => page.locator('#canvas').evaluate(c => c.toDataURL())
    const row = n => page.locator('#rows .layer').nth(n)
    await page.goto('http://127.0.0.1:' + server.address().port)
    await expect(page.locator('#title')).toHaveText('Windward')
    await page.click('[data-menu="File"]')
    await page.click('[data-action="expression"]')
    await expect(page.locator('#rigName')).toHaveText('Mouth')
    await expect(page.locator('#rigParent option:checked')).toContainText('Head')
    await jump(14)
    await expect(page.locator('#rigLabel')).toHaveValue('Reply')
    await expect(page.locator('#rigHint')).toContainText('2 linked')
    await jump(43)
    await page.selectOption('#rigList', { index: 1 })
    await page.click('#rigLink')
    await expect(page.locator('#rigHint')).toContainText('3 linked')
    await page.click('#rigDetach')
    await expect(page.locator('#rigLabel')).toHaveValue('')
    await page.fill('#rigLabel', 'Variation')
    await page.click('#rigStore')
    await expect(page.locator('#rigCount')).toHaveText('3 saved')
    await jump(15)
    await canvasPoint(700, 440)
    const file = await download('header .save')
    const project = parseProject(file.buffer.toString('utf8'))
    const { cels } = project.layers[1]
    assert.equal(cels[14], cels[20])
    assert.equal(cels[15], undefined)
    assert.equal(cels[14].strokes.length, cels[43].strokes.length + 1)
    assert.notEqual(cels[14].id, cels[43].id)
    await page.setInputFiles('#openFile', file)
    await expect(input).toHaveValue('1')
    await row(1).click()
    await page.click('[data-panel="rigPanel"]')
    await jump(43)
    await expect(page.locator('#rigLabel')).toHaveValue('Variation')
    await jump(15)
    await expect(page.locator('#rigLabel')).toHaveValue('Reply')
    const before = await shot()
    await page.selectOption('#rigParent', { index: 0 })
    assert.ok(before === (await shot()), 'changing parent moved a visible drawing')
    await page.click('header [data-action="undo"]')
    await expect(page.locator('#rigParent option:checked')).toContainText('Head')
    await row(2).click()
    await expect(page.locator('#rigName')).toHaveText('Head')
    await expect(page.locator('#rigParent option')).toHaveCount(3)
    await page.click('#rigPick')
    await canvasPoint(623, 479)
    await expect(page.locator('#rigPick')).toHaveText('Pick pivot')
    assert.notEqual(await page.inputValue('#rigX'), '614')
    assert.ok(before === (await shot()), 'moving the pivot moved the head')
    const rig = await download('#rigExport')
    assert.match(rig.name, /\.rig\.json$/)
    assert.equal(JSON.parse(rig.buffer.toString('utf8')).layers.length, 3)
    await page.setInputFiles('#openRig', rig)
    await expect(page.locator('#count')).toHaveText('8')
    await expect(page.locator('#rigName')).toHaveText('Head')
    await expect(page.locator('#rigStatus')).toHaveText('2 children')
    await page.click('header [data-action="undo"]')
    await expect(page.locator('#count')).toHaveText('5')
    await page.setViewportSize({ width: 900, height: 650 })
    assert.equal(await page.locator('#rigPanel').evaluate(el => el.scrollWidth <= el.clientWidth), true)
    assert.deepEqual(errors, [])
  }
)
