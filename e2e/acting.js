import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { parseProject, serialize, drawing } from '../src/model.js'
import { expressionDemo } from '../src/rig.js'
import { pivotWorld } from '../src/character.js'

test(
  'blend expressions, follow a target, hand off a grip and generate protected local mouth cues',
  { timeout: 100000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1420, height: 930 } })
    page.setDefaultTimeout(6500)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    const click = s => page.click(s)
    const demo = async s => {
      await click('[data-menu=File]')
      await click('#menu [data-action=' + s + ']')
    }
    const frame = async n => {
      await page.fill('#frame', String(n))
      await page.locator('#frame').press('Enter')
    }
    const pixels = (s = '#canvas') => page.locator(s).evaluate(c => c.toDataURL())
    async function save() {
      const wait = page.waitForEvent('download')
      await click('header .save')
      return parseProject(await readFile(await (await wait).path(), 'utf8'))
    }
    const capture = async name => {
      if (process.env.CELWICK_CAPTURE) {
        await page.mouse.move(0, 0)
        await page
          .locator('#toast')
          .waitFor({ state: 'hidden', timeout: 4000 })
          .catch(() => {})
        await page.screenshot({ path: 'docs/' + name + '.png' })
      }
    }
    await demo('firefly')
    await expect(page.locator('#rigName')).toHaveText('Head')
    await frame(12)
    const original = await pixels()
    await click('#poseController')
    await expect(page.locator('#mixNames select')).toHaveCount(9)
    await click('#mixGrid [aria-label="Show lower right"]')
    assert.notEqual((await pixels('#actingPreview')) === original, true)
    const b = await page.locator('#mixGrid').boundingBox()
    await page.mouse.move(b.x + b.width * 0.45, b.y + b.height * 0.55)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width * 0.78, b.y + b.height * 0.83, { steps: 5 })
    await page.mouse.up()
    await expect(page.locator('#mixX')).toHaveValue('78')
    await capture('pose-mixer')
    const mixed = await pixels('#actingPreview')
    await click('#actingApply')
    assert.ok((await pixels()) === mixed)
    const p = await save()
    assert.equal(p.layers[3].controller.y, 83)
    assert.equal(drawing(p.layers[2], 12).name, 'Reply')
    await click('#poseController')
    await page.selectOption('#mixMode', 'three')
    await expect(page.locator('#mixNames select')).toHaveCount(3)
    await click('#mixKeep')
    assert.ok((await pixels()) === mixed)
    await click('#gazeEditor')
    await page.fill('#aimLag', '5')
    const gaze = await pixels('#actingPreview')
    await click('#aimBake')
    assert.ok((await pixels()) === gaze)
    const baked = await save()
    assert.equal(baked.layers[3].gaze, undefined)
    assert.equal(Object.keys(baked.layers[3].keys).length, 48)
    await demo('doubleStrap')
    await frame(13)
    await click('#contactPanel summary')
    await click('#gripEditor')
    await expect(page.locator('#gripFirst')).toHaveValue('11')
    await expect(page.locator('#gripLast')).toHaveValue('16')
    await page.locator('#actingFrame').press('ArrowLeft')
    await capture('grip-transfer')
    await click('#actingCancel')
    await frame(19)
    await click('#gripEditor')
    await page.selectOption('#gripTarget', { label: 'Strap' })
    await page.fill('#gripLast', '24')
    await click('#actingApply')
    const grip = await save()
    assert.equal(grip.layers[5].chain.contacts.find(c => c.first === 19).handoff.last, 24)
    assert.ok(Math.hypot(...pivotWorld(grip, 0, 24).map((n, i) => n - pivotWorld(grip, 1, 24)[i])) < 0.001)
    await click('#layers button[data-action=addLayer]')
    await click('[data-panel=rigPanel]')
    await click('#passEditor')
    await page.selectOption('#passFrom', { label: 'Glove' })
    await page.selectOption('#passTo', { label: 'Second strap' })
    await click('#actingApply')
    const passed = await save()
    const object = passed.layers.findIndex(r => r.pass)
    assert.ok(object >= 0)
    const receiver = passed.layers.findIndex(r => r.name === 'Second strap')
    assert.ok(
      Math.hypot(...pivotWorld(passed, object, 24).map((x, i) => x - pivotWorld(passed, receiver, 24)[i])) <
        0.001
    )
    const take = expressionDemo()
    const samples = new Int16Array(48000 * 2)
    samples.fill(2700, 2000 * 4, 2000 * 25)
    take.audio = {
      name: 'Calibration.wav',
      channels: 1,
      pcm: Buffer.from(samples.buffer).toString('base64'),
      offset: 0,
      markers: [],
      muted: false
    }
    take.layers[1].cuePins = [18, 19]
    await page.setInputFiles('#openFile', {
      name: 'Speech.celwick',
      mimeType: 'application/json',
      buffer: Buffer.from(serialize(take))
    })
    await expect(page.locator('#title')).toHaveText('Sidelong Glance')
    await page.locator('#rows .layer').nth(1).click()
    await page.setViewportSize({ width: 1024, height: 700 })
    await click('#cueOpen')
    await click('#cueLocal summary')
    await click('#cueAnalyze')
    await expect(page.locator('#cueLevels')).toBeVisible()
    await expect(page.locator('#cueList')).toContainText('Pinned at')
    await click('#cueAll')
    await click('#cueApply')
    const revised = await save()
    assert.equal(drawing(revised.layers[1], 5).name, 'Reply')
    assert.equal(drawing(revised.layers[1], 18).name, 'Rest')
    assert.equal(drawing(revised.layers[1], 20).name, 'Reply')
    assert.equal(drawing(revised.layers[1], 26).name, 'Rest')
    await page.setViewportSize({ width: 1420, height: 930 })
    await demo('harbor')
    await expect(page.locator('#title')).toHaveText('Tidewatch', { timeout: 20000 })
    await click('[data-panel=rigPanel]')
    await click('#cardTracker')
    await page.selectOption('#trackSource', '2')
    await page.fill('#trackV', '28')
    await capture('card-track')
    await click('#actingApply')
    const tracked = await save()
    assert.equal(tracked.layers[0].cardTrack.name, 'Beacon island')
    assert.equal(Object.keys(tracked.layers[0].keys).length, tracked.length)
    await expect(page.locator('#cardTracker')).toHaveText('Refresh card track…')
    await click('#cardTracker')
    await page.fill('#trackU', '70')
    await click('#actingApply')
    const updated = await save()
    assert.equal(updated.layers[0].id, tracked.layers[0].id)
    assert.equal(updated.layers[0].cardTrack.u, 70)
    assert.deepEqual(errors, [])
  }
)
