import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'
import { pivotWorld } from '../src/character.js'

test(
  'Cable Car controls pin and flip the wrist, match FK, save a pose, group layers and time a camera channel',
  { timeout: 90000 },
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
    page.on('pageerror', e => errors.push(e.message))
    const frame = async n => {
      await page.fill('#frame', String(n))
      await page.locator('#frame').press('Enter')
    }
    const click = selector => page.locator(selector).first().click()
    const shot = () => page.locator('#canvas').evaluate(c => c.toDataURL())
    const save = async () => {
      const result = page.waitForEvent('download')
      await click('header .save')
      return parseProject(await readFile(await (await result).path(), 'utf8'))
    }
    const capture = async name => {
      if (!process.env.CELWICK_CAPTURE) return
      await mkdir('dist', { recursive: true })
      await page.mouse.move(10, 10)
      await page.screenshot({ path: 'dist/' + name + '.png' })
    }
    await page.goto('http://127.0.0.1:' + server.address().port)
    await expect(page.locator('#title')).toHaveText('Windward')
    await click('[data-menu=File]')
    await click('[data-action=cable]')
    await expect(page.locator('#rigName')).toHaveText('Upper arm')
    await frame(13)
    await expect(page.locator('#ikX')).toHaveValue('901.000')
    await page.locator('#ikPanel').evaluate(el => el.scrollIntoView({ block: 'start' }))
    await capture('Cable-Car')
    const guided = await shot()
    await page.uncheck('#ikGuide')
    const before = await shot()
    assert.ok(guided !== before)
    await click('#ikSwitch')
    await expect(page.locator('#ikMode')).toHaveText('FK')
    assert.ok(before === (await shot()), 'FK switch changed the frame')
    await click('#ikSwitch')
    await expect(page.locator('#ikMode')).toHaveText('Pinned')
    await click('#ikFlip')
    assert.ok(before !== (await shot()), 'elbow did not move')
    await click('header [data-action=undo]')
    await frame(19)
    await click('#ikPick')
    const box = await page.locator('#canvas').boundingBox()
    await page.mouse.click(box.x + (810 * box.width) / 1280, box.y + (273 * box.height) / 720)
    await expect(page.locator('#ikStatus')).toContainText('Target key')
    await page.fill('#ikX', '799')
    await page.fill('#ikY', '297')
    await click('#ikSet')
    await page.check('#ikAngle')
    await click('#ikPole')
    await page.mouse.click(box.x + (1000 * box.width) / 1280, box.y + (550 * box.height) / 720)
    await expect(page.locator('#ikStatus')).toContainText('Pole point')
    await click('#posePanel summary')
    await page.fill('#poseName', 'Grab')
    await click('#poseSave')
    await frame(30)
    await click('#poseApply')
    await expect(page.locator('#ikX')).toHaveValue('799.000')
    await click('#groupPanel summary')
    await page.locator('#rigSiblings label').filter({ hasText: 'Helmet' }).locator('input').check()
    await page.fill('#groupName', 'Upper body')
    await click('#groupCreate')
    await expect(page.locator('#rigName')).toHaveText('Upper body')
    const visible = await shot()
    await click('button[aria-label="Hide Upper body"]')
    assert.ok(visible !== (await shot()), 'group remained visible')
    await click('button[aria-label="Show Upper body"]')
    await click('[data-action=camera]')
    await frame(1)
    await page.selectOption('#channel', 'scale')
    await page.selectOption('#ease', 'hold')
    await page.selectOption('#channel', 'x')
    await page.selectOption('#ease', 'curve')
    await page.locator('#curve').press('2')
    await page.locator('#curve').press('ArrowRight')
    await frame(48)
    await page.fill('#x', '240')
    await page.locator('#x').press('Enter')
    const clean = await shot()
    await page.check('#showPath')
    assert.ok(clean !== (await shot()), 'motion path absent')
    await capture('Cable-Path')
    const p = await save()
    assert.equal(p.camera.keys[1].channels.scale.ease, 'hold')
    assert.equal(p.camera.keys[1].channels.x.curve[2], 0.68)
    assert.equal(typeof p.layers.find(r => r.name === 'Upper arm').keys[30].ik.angle, 'number')
    assert.equal(p.layers.find(r => r.name === 'Upper body').isGroup, true)
    assert.equal(p.layers.find(r => r.name === 'Upper arm').poseBook[2].name, 'Grab')
    assert.equal(p.layers.find(r => r.name === 'Upper arm').keys[30].ik.polePoint.length, 2)
    for (const f of [19, 30]) {
      const [x, y] = pivotWorld(p, 0, f)
      assert.ok(Math.hypot(x - 799, y - 297) < 1)
    }
    await page.setViewportSize({ width: 920, height: 680 })
    await click('[data-panel=rigPanel]')
    assert.ok(await page.locator('#rigPanel').evaluate(el => el.scrollWidth <= el.clientWidth))
    assert.deepEqual(errors, [])
  }
)
