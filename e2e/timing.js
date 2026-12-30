import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

test(
  'retime cels and camera keys, undo, nudge, navigate the X-sheet and export the full scene',
  { timeout: 120_000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(10000)
    const scarf = page.locator('[data-row="1"]')
    const frame = page.locator('#frame')
    const jump = async n => {
      await frame.fill(String(n))
      await frame.press('Enter')
    }
    const readStarts = () =>
      scarf.locator('.dot').evaluateAll(items => items.slice(0, 6).map(item => +item.dataset.at))
    await page.goto('http://127.0.0.1:' + server.address().port)
    await expect(page.locator('#holdInfo')).toHaveText('Hold 2f')
    const lane = await scarf.locator('.lane').boundingBox()
    const point = n => [lane.x + ((n - 0.5) * lane.width) / 48, lane.y + lane.height / 2]
    const down = async n => {
      await page.mouse.move(...point(n))
      await page.mouse.down()
    }
    await page.keyboard.down('Shift')
    await down(5)
    await page.mouse.move(...point(9), { steps: 6 })
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await expect(page.locator('#rangeInfo')).toHaveText('Cels 5–9')
    await down(7)
    await page.mouse.move(...point(8), { steps: 5 })
    await expect(scarf.locator('.destination i')).toHaveCount(3)
    assert.deepEqual(await readStarts(), [1, 3, 5, 7, 9, 11])
    await page.mouse.up()
    assert.deepEqual(await readStarts(), [1, 3, 6, 8, 10, 11])
    await page.keyboard.press('Alt+ArrowRight')
    assert.deepEqual(await readStarts(), [1, 3, 6, 8, 10, 11])
    await expect(page.locator('#toast')).toContainText('11')
    await page.keyboard.press('Alt+ArrowLeft')
    assert.deepEqual(await readStarts(), [1, 3, 5, 7, 9, 11])
    await page.locator('header [data-action="undo"]').click()
    assert.deepEqual(await readStarts(), [1, 3, 6, 8, 10, 11])
    await page.locator('header [data-action="undo"]').click()
    assert.deepEqual(await readStarts(), [1, 3, 5, 7, 9, 11])

    await jump(5)
    await page.keyboard.press('Shift+i')
    await jump(12)
    await page.keyboard.press('Shift+o')
    await page.click('#halfSpeed')
    await expect(page.locator('#inPoint')).toHaveText('In 5')
    await expect(page.locator('#outPoint')).toHaveText('Out 12')
    await expect(page.locator('#halfSpeed')).toHaveAttribute('aria-pressed', 'true')
    await page.click('#timeBar [data-action="play"]')
    await expect.poll(async () => Number(await frame.inputValue())).toBeLessThan(12)
    await page.waitForTimeout(800)
    await page.click('#timeBar [data-action="play"]')
    assert.ok(+(await frame.inputValue()) >= 5 && +(await frame.inputValue()) <= 12)
    await page.keyboard.press('Shift+x')
    await expect(page.locator('#reviewSpan')).toBeHidden()
    await page.click('#sheetToggle')
    await page.click('#timingSheet tbody tr:nth-child(9) [data-col="3"]')
    await expect(frame).toHaveValue('9')
    await expect(page.locator('#holdInfo')).toHaveText('Hold 4f')
    await expect(page.locator('#timingSheet tr.current th')).toHaveText('9')
    await page.keyboard.press('Escape')
    await page.click('#stepGroup [data-step="2"]')
    await page.keyboard.press('F6')
    await expect(frame).toHaveValue('11')
    await expect(page.locator('[data-row="3"] .dot[data-at="11"]')).toHaveCount(1)
    await page.keyboard.press('F7')
    await expect(frame).toHaveValue('11')
    await expect(page.locator('#toast')).toContainText('13')

    // Make a small 24-frame scene and put layer and camera keys at the same times.
    await page.click('[data-menu="File"]')
    await page.click('#menu [data-action="new"]')
    await page.click('dialog .primary')
    for (const [name, value] of [
      ['w', '128'],
      ['h', '72'],
      ['length', '24']
    ]) {
      await page.fill('dialog [name="' + name + '"]', value)
    }
    await page.click('dialog .primary')
    await expect(page.locator('#title')).toHaveText('Untitled')
    await expect(page.locator('#stepGroup [data-step="0"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#halfSpeed')).toHaveAttribute('aria-pressed', 'false')
    const keys = i =>
      page
        .locator('[data-row="' + i + '"] .diamond')
        .evaluateAll(items => items.map(item => +item.dataset.at))
    for (const mode of ['move', 'camera']) {
      await page
        .locator('[data-action="' + mode + '"]')
        .first()
        .click()
      for (const n of [3, 5]) {
        await jump(n)
        await page.keyboard.press('k')
      }
    }
    assert.deepEqual(await keys(-1), [1, 3, 5])
    assert.deepEqual(await keys(0), [1, 3, 5])
    await page.keyboard.press('b')
    const cameraLane = await page.locator('.cameraTrack .lane').boundingBox()
    const camPoint = n => [
      cameraLane.x + (cameraLane.width * (n - 0.5)) / 24,
      cameraLane.y + cameraLane.height / 2
    ]
    const dragCam = async (from, to) => {
      await page.mouse.move(...camPoint(from))
      await page.mouse.down()
      await page.mouse.move(...camPoint(to), { steps: 3 })
      await page.mouse.up()
    }
    await page.keyboard.down('Shift')
    await dragCam(3, 5)
    await page.keyboard.up('Shift')
    await expect(page.locator('#rangeInfo')).toHaveText('Keys 3–5')
    await expect(page.locator('#motionTitle')).toHaveText('Camera')
    await dragCam(5, 6)
    assert.deepEqual(await keys(-1), [1, 4, 6])
    assert.deepEqual(await keys(0), [1, 3, 5])

    // Review settings must never trim an exported shot.
    await jump(5)
    await page.click('#inPoint')
    await jump(12)
    await page.click('#outPoint')
    await page.click('#halfSpeed')
    await page.click('header [data-action="export"]')
    await page.selectOption('dialog [name="format"]', 'zip')
    const zip = page.waitForEvent('download')
    await page.click('dialog .primary')
    const bytes = await readFile(await (await zip).path())
    assert.equal(bytes.readUInt16LE(bytes.length - 12), 24)
    for (const width of [1024, 880]) {
      await page.setViewportSize({ width, height: 740 })
      assert.equal(await page.locator('#timingBar').evaluate(b => b.scrollWidth <= b.clientWidth), true)
    }
    assert.deepEqual(errors, [])
  }
)
