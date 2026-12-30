import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'
import { transformPoint, worldMatrix } from '../src/rig.js'

test(
  'Across the Ravine keeps planted contacts, shot colors and pixel-exact PNG framing',
  { timeout: 120000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1480, height: 960 } })
    page.setDefaultTimeout(10000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('http://127.0.0.1:' + server.address().port)
    const click = s => page.locator(s).first().click()
    const go = key => click('[data-action="' + key + '"]:visible')
    const frame = async n => {
      await page.fill('#frame', String(n))
      await page.locator('#frame').press('Enter')
    }
    const shot = async name => {
      if (process.env.CELWICK_CAPTURE) {
        await mkdir('dist', { recursive: true })
        await page.mouse.move(8, 8)
        await page.screenshot({ path: 'dist/' + name + '.png' })
      }
    }
    const getFile = async fn => {
      const wait = page.waitForEvent('download', { timeout: 60000 })
      await fn()
      return wait
    }
    const bitmap = () => page.locator('#canvas').evaluate(c => c.toDataURL().split(',')[1])
    await expect(page.locator('.layer')).toHaveCount(6)
    await shot('Windward-editor')
    await click('[data-menu=File]')
    await go('expression')
    await frame(15)
    await shot('Sidelong-Glance')
    await page.keyboard.press('1')
    await expect(page.locator('#rigLabel')).toHaveValue('Rest')
    await go('undo')
    await click('[data-menu=File]')
    await go('ravine')
    await expect(page.locator('#title')).toHaveText('Across the Ravine')
    await frame(23)
    await shot('Ravine-editor')
    const before = await bitmap()
    if (process.env.CELWICK_CAPTURE) {
      await go('export')
      const movie = await getFile(() => click('dialog .primary'))
      await movie.saveAs('dist/Across-the-Ravine.webm')
    }
    for (const n of [11, 23, 35, 36, 48]) {
      await frame(n)
      const preview = await bitmap()
      await go('export')
      await page.selectOption('[name=format]', 'png')
      const still = await getFile(() => click('dialog .primary'))
      const png = await readFile(await still.path())
      const match = await page.evaluate(
        async ([image, reference]) => {
          const decode = async data => {
            const im = new Image()
            im.src = 'data:image/png;base64,' + data
            await im.decode()
            const c = document.createElement('canvas')
            c.width = im.width
            c.height = im.height
            const ctx = c.getContext('2d')
            ctx.drawImage(im, 0, 0)
            return ctx.getImageData(0, 0, im.width, im.height).data
          }
          const a = await decode(image),
            b = await decode(reference)
          return a.length === b.length && a.every((value, i) => value === b[i])
        },
        [png.toString('base64'), preview]
      )
      assert.equal(match, true, 'preview differs on frame ' + n)
    }
    await frame(23)
    await click('[data-swatch=sw7]')
    await go('palette')
    await page.fill('[name=shade]', '#3173ae')
    await click('dialog .primary')
    await expect(page.locator('#title')).toContainText('*')
    assert.notEqual(await bitmap(), before)
    await go('move')
    await frame(11)
    await page.fill('#bend', '-190')
    await page.locator('#bend').press('Enter')
    const file = await getFile(() => go('save'))
    const p = parseProject(await readFile(await file.path(), 'utf8'))
    const i = p.layers.findIndex(r => r.name === 'Fox')
    assert.equal(p.layers[i].keys[11].bend, -190)
    assert.ok(p.layers[i].cels[35] && p.layers[i].cels[36])
    assert.equal(p.palette[7].color, '#3173ae')
    const contact = f => transformPoint(worldMatrix(p, i, f), [640, 492])
    for (let f = 1; f <= 11; f++) assert.deepEqual(contact(f), [330, 500])
    for (let f = 35; f <= 48; f++) assert.deepEqual(contact(f), [1130, 470])
    assert.deepEqual(errors, [])
  }
)
