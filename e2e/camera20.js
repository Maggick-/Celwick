import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { parseProject } from '../src/model.js'

test(
  'lock a moving camera, pull focus, cut to a saved take and check shutter exposures',
  { timeout: 150000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({
      channel: 'chrome',
      args: process.env.CELWICK_CAMERA_SOFTWARE ? ['--disable-webgl'] : []
    })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1450, height: 920 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('http://127.0.0.1:' + server.address().port)
    if (process.env.CELWICK_CAMERA_SOFTWARE)
      assert.equal(
        await page.evaluate(() => document.createElement('canvas').getContext('webgl') === null),
        true
      )
    const pixels = await page.evaluate(async () => {
      const { newStage, newCard, cardPose } = await import('/cards.js')
      const { paint, loadImages } = await import('/render.js')
      const { createProject } = await import('/model.js')
      const source = Object.assign(document.createElement('canvas'), { width: 64, height: 32 })
      const ink = source.getContext('2d')
      ink.fillStyle = '#fff'
      ink.fillRect(0, 0, 32, 32)
      ink.fillStyle = '#0f0'
      ink.fillRect(32, 0, 32, 32)
      const c = newCard('Sliding tile', 0, {
        uid: 'tile',
        w: 0.5,
        h: 0.8,
        y: 1.1,
        z: 4,
        frames: 2,
        step: 1
      })
      c.keys = { 1: cardPose(c, 'linear'), 2: cardPose({ ...c, x: 0.3 }) }
      const p = {
        ...createProject(),
        width: 320,
        height: 180,
        background: null,
        layers: [],
        stage: { ...newStage(), cards: [c], images: [source.toDataURL()] }
      }
      await loadImages(p)
      const g = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }).getContext(
        '2d',
        { willReadFrequently: true }
      )
      function sample(opts, marked, x) {
        p.stage.optics = opts
        c.motionBlur = marked
        paint(g, p, 1)
        return [...g.getImageData(x, 90, 1, 1).data]
      }
      const pixels = {
        held: sample({ shutter: 360 }, false, 190),
        exposed: sample({ shutter: 360 }, true, 190),
        sharp: sample({ blur: 20, focus: 4 }, true, 182),
        soft: sample({ blur: 20, focus: 10 }, true, 182),
        haze: sample({ haze: 100, near: 1, far: 3, mist: '#336699' }, false, 160),
        tint: sample({ grade: 100, tint: '#aa55cc' }, false, 160)
      }
      // The far end of the floor extends behind the wall. Isolating depth
      // layers must keep the wall above the horizon and the floor below it.
      p.stage.cards = [
        newCard('Floor', 0, { kind: 'floor', w: 20, h: 15, z: 7.55, frames: 2 }),
        newCard('Wall', 0, { kind: 'wall', w: 20, h: 10, z: 12, y: -4, frames: 2 })
      ]
      p.stage.optics = { haze: 100, near: 9, far: 12, mist: '#00ff00' }
      paint(g, p, 1)
      pixels.wall = [...g.getImageData(160, 125, 1, 1).data]
      pixels.floor = [...g.getImageData(160, 160, 1, 1).data]
      return pixels
    })
    assert.equal(pixels.held[3], 0)
    assert.ok(pixels.exposed[3] > 80 && pixels.exposed[3] < 220)
    assert.ok(
      pixels.exposed[0] > 240 && pixels.exposed[2] > 240,
      'The next green tile must not bleed into the current white drawing'
    )
    assert.equal(pixels.sharp[3], 0)
    assert.ok(pixels.soft[3] > 20 && pixels.soft[3] < 160)
    assert.deepEqual(pixels.haze, [51, 102, 153, 255])
    assert.deepEqual(pixels.tint, [170, 85, 204, 255])
    assert.deepEqual(pixels.wall, [0, 255, 0, 255])
    assert.deepEqual(pixels.floor, [255, 255, 255, 255])
    await page.waitForSelector('body[data-ready=true]', { timeout: 15000 })
    const click = id => page.click('#c20' + id)
    const seek = n =>
      page.locator('#csFrame').evaluate((slider, n) => {
        slider.value = n
        slider.dispatchEvent(new Event('input'))
      }, n)
    const card = name => page.locator('#csList button').filter({ hasText: name }).click()
    await page.click('[data-menu=File]')
    await page.click('#menu [data-action=harbor]')
    await page.click('nav [data-action=cards]')
    await page.click('#csTabCamera')
    await page.fill('#c20Name', 'Harbor')
    await click('Save')
    await card('Freight')
    await page.click('#csTabEdit')
    await page.fill('#cscamx', '0.28')
    await page.locator('#cscamx').blur()
    await page.click('#csTabCamera')
    await page.click('#c20Grid [aria-label="Lower right"]')
    await page.fill('#c20Lift', '75')
    await click('Lock')
    await expect(page.locator('#c20Target')).toContainText('Freight')
    await click('Pick')
    await click('Sun')
    await click('Half')
    await page.check('#c20Motion')
    await click('Key')
    await seek(20)
    await card('Beacon')
    await click('Pick')
    await click('Moon')
    await click('Shake')
    await seek(26)
    await click('Cut')
    await expect(page.locator('#c20Live')).toHaveText('Harbor')
    await expect(page.locator('#c20Lock')).toBeDisabled()
    await seek(36)
    await click('Return')
    await expect(page.locator('#c20Live')).toHaveText('Working')
    await page.locator('#c20Keys button').last().click()
    await expect(page.locator('#csFrame')).toHaveValue('20')
    await page.click('#csTabEdit')
    await card('Last light')
    await page.click('#csCover')
    await page.click('#csTabCamera')
    await card('Freight')
    if (process.env.CELWICK_CAPTURE) {
      await seek(1)
      await page.locator('#c20Name').scrollIntoViewIfNeeded()
      await page.screenshot({ path: 'docs/camera20.png' })
    }
    await page.click('#csApply')
    const file = page.waitForEvent('download')
    await page.click('header .save')
    const saved = parseProject(await readFile(await (await file).path(), 'utf8'))
    const s = saved.stage
    assert.deepEqual(s.cuts, { 26: s.takes[0].id, 36: '' })
    assert.equal(s.optics.aim.x, 2 / 3)
    assert.equal(s.optics.aim.y, 2 / 3)
    assert.equal(s.optics.aim.uid, s.cards.find(c => c.motionBlur).uid)
    assert.ok(s.optics.keys[20].focus > s.optics.keys[1].focus)
    assert.equal(s.optics.keys[20].grade, 23)
    assert.equal(s.optics.keys[1].shutter, 180)
    assert.equal(s.optics.shakes[20].frames, 6)
    assert.deepEqual(errors, [])
  }
)
