import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'

async function studio(t) {
  process.env.PORT = '0'
  const { server } = await import('../scripts/preview.js')
  if (!server.listening) await once(server, 'listening')
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  return { browser, url: 'http://127.0.0.1:' + server.address().port }
}
test.after(async () => {
  const { server } = await import('../scripts/preview.js')
  server.close()
})

test(
  'character planes, explicit holdout, projected mesh, IDs, camera crop and masked light pool',
  { timeout: 60000 },
  async t => {
    const { browser, url } = await studio(t)
    const page = await browser.newPage()
    await page.goto(url + '/cards.js')
    const renderScene = async () => {
      const { newCard, newStage, stageFaces, eyeAt, focal } = await import('/cards.js')
      const { paint, loadImages, images, renderDataPass } = await import('/render.js')
      const { software } = await import('/card-render.js')
      const { createProject } = await import('/model.js')
      const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
      function square(color) {
        const c = canvas(64, 64)
        const g = c.getContext('2d')
        g.fillStyle = color
        g.fillRect(0, 0, 64, 64)
        return c.toDataURL()
      }
      const blue = square('#0000ff'),
        red = square('#ff0000'),
        grey = square('#202020')
      const w = 320,
        h = 180,
        g = canvas(w, h).getContext('2d', { willReadFrequently: true })
      const p = createProject('Door', w, h, 9, 24, null)
      const s = (p.stage = newStage())
      p.layers[0].cels[1].image = blue
      s.images = [red, grey]
      const c = newCard('Door', 0, { uid: 'door', z: 6, kind: 'wall', w: 1, h: 2, y: 0.5 })
      s.cards = [c]
      await loadImages(p)
      const sample = (x = 160, y = 90) => [...g.getImageData(x, y, 1, 1).data]
      function pixels(f = 1) {
        paint(g, p, f)
        return sample()
      }
      const b = { layer: p.layers[0].id, z: 5, keys: { 1: 4, 9: 8 } }
      s.branches = [b]
      const near = pixels(),
        far = pixels(9),
        edge = sample(12, 90)
      b.holdout = 'door'
      const explicit = pixels()
      c.matteOnly = true
      const hidden = pixels()
      const matteData = renderDataPass(p, 1).ids[w * 90 + 160]
      c.matteOnly = false
      delete s.branches
      p.layers[0].visible = false
      c.relief = { amount: 0.5, values: Array(289).fill(255) }
      c.projector = { eye: eyeAt(s, 1), aspect: w / h }
      const raised = pixels()
      const cpu = software(
        stageFaces(s, eyeAt(s, 1), 1, false),
        [images.get(red), images.get(grey)],
        w,
        h,
        focal(w)
      )
      const sw = [...cpu.getContext('2d').getImageData(160, 90, 1, 1).data]
      const data = renderDataPass(p, 1)
      const depth = data.depth[w * 90 + 160],
        id = data.ids[w * 90 + 160]
      p.camera.keys[1] = { x: 80, y: 0, scale: 100, angle: 0, ease: 'hold' }
      const crop = renderDataPass(p, 1)
      const moved = [crop.ids[w * 90 + 80], crop.ids[w * 90 + 160]]
      p.camera.keys = {}
      c.projector = { eye: { ...s.eye, x: 20 }, aspect: w / h }
      const outside = pixels()
      const deck = newCard('Floor', 1, { kind: 'floor', z: 6, w: 10, h: 8 })
      const lamp = newCard('Lamp', 1, { x: 0, y: 2.5, w: 0.2, h: 0.3, z: 6 })
      s.cards = [deck, lamp]
      pixels()
      const floorY = Math.floor(h / 2 + (focal(w) * 1.5) / 6)
      const floor = sample(160, floorY)
      lamp.spill = { color: '#ff8000', power: 65, radius: 2, floor: 0 }
      pixels()
      const lit = sample(160, floorY)
      s.cards.push(newCard('Block', 1, { z: 4, w: 1, h: 1 }))
      pixels()
      const blocked = sample(160, floorY)
      return {
        near,
        far,
        edge,
        explicit,
        hidden,
        matteData,
        raised,
        sw,
        depth,
        id,
        moved,
        outside,
        floor,
        lit,
        blocked
      }
    }
    const result = await page.evaluate(renderScene)
    const blue = [0, 0, 255, 255],
      red = [255, 0, 0, 255]
    assert.deepEqual(result.near, blue)
    assert.deepEqual(result.far, red)
    assert.deepEqual(result.edge, blue)
    assert.deepEqual(result.explicit, red)
    assert.deepEqual(result.hidden, [0, 0, 0, 0])
    assert.equal(result.matteData, 0)
    assert.deepEqual(result.raised, red)
    assert.deepEqual(result.sw, red)
    assert.equal(result.depth, 5.5)
    assert.equal(result.id, 1)
    assert.deepEqual(result.moved, [1, 0])
    assert.deepEqual(result.outside, [0, 0, 0, 0])
    assert.ok(result.lit[0] > result.floor[0] + 100)
    assert.deepEqual(result.blocked, result.floor)
    // Repeat the same artwork with the WebGL context unavailable. All samples
    // are well inside surfaces, so only additive color rounding can differ.
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl' ? null : get.call(this, type, ...args)
      }
    })
    await page.reload()
    const fallback = await page.evaluate(renderScene)
    for (const key of Object.keys(result)) {
      if (key === 'lit') result.lit.forEach((v, i) => assert.ok(Math.abs(v - fallback.lit[i]) <= 1))
      else assert.deepEqual(result[key], fallback[key], key)
    }
  }
)

test(
  'Space controls persist a rig plane, imported depth map, projector, animated lid and light',
  { timeout: 90000 },
  async t => {
    const { browser, url } = await studio(t)
    const page = await browser.newPage({ viewport: { width: 1540, height: 990 } })
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.stack)
    })
    await page.goto(url)
    await page.waitForSelector('body[data-ready=true]')
    await page.click('[data-menu=File]')
    await page.click('#menu [data-action=harbor]')
    await expect(page.locator('#title')).toHaveText('Tidewatch')
    await page.click('nav [data-action=cards]')
    await page.locator('#csList button').filter({ hasText: 'Freight' }).click()
    await page.click('#csTabSpace')
    const edit = async (id, n) => {
      await page.fill(id, String(n))
      await page.locator(id).blur()
    }
    await edit('#spZ', 5.25)
    await page.click('#spZKey')
    await page.selectOption('#spMask', { index: 1 })
    await page.click('#spHinge')
    await page.click('#spKey')
    await page.locator('#csFrame').evaluate(i => {
      i.value = 40
      i.dispatchEvent(new Event('input'))
    })
    await edit('#spAngle', 82)
    await expect(page.locator('#spKey')).toContainText('− Lid key 40')
    await page.click('#spGlow')
    await edit('#spPower', 75)
    if (process.env.CELWICK_CAPTURE) {
      await page.locator('#spFloor').scrollIntoViewIfNeeded()
      await page.screenshot({ path: 'docs/space19.png' })
    }
    const bytes = await page.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = c.height = 30
      const g = c.getContext('2d')
      g.fillStyle = 'white'
      g.fillRect(8, 8, 14, 14)
      return c.toDataURL().split(',')[1]
    })
    await page.setInputFiles('#spFile', {
      name: 'height.png',
      mimeType: 'image/png',
      buffer: Buffer.from(bytes, 'base64')
    })
    await expect(page.locator('#spDepth')).toBeEnabled()
    await edit('#spDepth', 0.12)
    await page.click('#spProject')
    await page.check('#spWarn')
    await page.click('#csApply')
    const download = page.waitForEvent('download')
    await page.click('header .save')
    const p = parseProject(await readFile(await (await download).path(), 'utf8'))
    const c = p.stage.cards.find(a => a.name.includes('Freight'))
    assert.equal(c.hinge.keys[40], 82)
    assert.equal(c.spill.power, 75)
    assert.equal(c.relief.values[144], 255)
    assert.equal(c.relief.amount, 0.12)
    assert.equal(c.projector.aspect, p.width / p.height)
    assert.equal(p.stage.branches[0].z, 5.25)
    assert.equal(p.stage.branches[0].holdout, p.stage.cards[0].uid)
    assert.deepEqual(errors, [])
  }
)
