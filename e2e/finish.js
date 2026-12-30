import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { createProject, blank, layer, serialize, parseProject } from '../src/model.js'

const ink = (xy, extra = {}) => ({
  tool: 'brush',
  size: 10,
  opacity: 100,
  color: '#122238',
  swatch: 'sw0',
  points: xy.map(([x, y]) => [x, y, 1]),
  ...extra
})
function sample() {
  const p = createProject('Silk practice', 640, 360, 48)
  p.layers[0].name = 'Scarf'
  p.layers[0].cels[1].strokes = [
    ink([
      [95, 100],
      [130, 100],
      [150, 100],
      [370, 100],
      [520, 100]
    ])
  ]
  p.layers[0].cels[11] = {
    ...blank(),
    strokes: [
      ink([
        [520, 260],
        [280, 260],
        [95, 260]
      ])
    ]
  }
  const edge = layer('Outline')
  edge.cels[1].strokes = [
    ink([
      [224, 160],
      [150, 160],
      [150, 220],
      [320, 220],
      [320, 160],
      [240, 160]
    ])
  ]
  p.layers.push(edge)
  return p
}
test(
  'seal a gap, change lighting, clean and match a stroke, preview and bake a scarf cycle',
  { timeout: 90000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1320, height: 810 } })
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    page.setDefaultTimeout(6000)
    const click = s => page.locator(s).first().click()
    const tool = key => click('[data-action="' + key + '"]:visible')
    const input = async (id, n) => {
      await page.fill(id, String(n))
      await page.locator(id).press('Tab')
    }
    const canvasClick = async (x, y) => {
      const rect = await page.locator('#canvas').boundingBox()
      await page.mouse.click(rect.x + (x / 640) * rect.width, rect.y + (y / 360) * rect.height)
    }
    const pixel = (x, y) =>
      page
        .locator('#canvas')
        .evaluate((canvas, [u, v]) => [...canvas.getContext('2d').getImageData(u, v, 1, 1).data], [x, y])
    const save = async () => {
      const file = page.waitForEvent('download')
      await tool('save')
      return parseProject(await readFile(await (await file).path(), 'utf8'))
    }
    const open = async p => {
      await page.locator('#openFile').setInputFiles({
        name: 'Silk.celwick',
        mimeType: 'application/json',
        buffer: Buffer.from(serialize(p))
      })
      await expect(page.locator('#title')).toHaveText('Silk practice')
    }
    await page.goto('http://127.0.0.1:' + server.address().port)
    await expect(page.locator('body')).toHaveAttribute('data-ready', 'true')
    await open(sample())
    await click('.layer:nth-child(2)')
    await tool('fill')
    await click('[data-plane=paint]')
    await click('[data-swatch=sw7]')
    await page.locator('#gap').evaluate(el => {
      el.value = 9
      el.dispatchEvent(new Event('input'))
    })
    await canvasClick(180, 180)
    assert.deepEqual(await pixel(180, 180), [221, 85, 68, 255])
    assert.deepEqual(await pixel(220, 50), [255, 255, 255, 255])
    await click('#palettes')
    await page.fill('#variantName', 'Sunrise')
    await click('#saveVariant')
    await tool('palette')
    await page.fill('#dialog [name=shade]', '#362141')
    await click('#dialog .primary')
    // The project is committed by the native dialog close event on the next turn.
    await expect.poll(() => pixel(180, 180)).toEqual([54, 33, 65, 255])
    await click('#palettes')
    await click('#useVariant')
    assert.deepEqual(await pixel(180, 180), [221, 85, 68, 255])
    await click('.layer:nth-child(1)')
    await tool('points')
    await canvasClick(260, 100)
    await click('#cleanStroke')
    await input('#widthPoint', 3)
    await input('#widthPct', 33)
    await click('#widthApply')
    await click('#cleanApply')
    await click('#breakdown')
    await input('#matchFrame', 5)
    await input('#matchPct', 40)
    await click('#matchReverse')
    await click('#finishCancel')
    await expect(page.locator('#frame')).toHaveValue('1')
    await click('#breakdown')
    await input('#matchFrame', 5)
    await input('#matchPct', 40)
    await click('#matchReverse')
    await click('#matchApply')
    await expect(page.locator('#frame')).toHaveValue('5')
    await input('#frame', 11)
    await click('#bendStrip')
    await input('#tipY', -60)
    await input('#middleY', -32)
    await input('#bendCount', 6)
    await click('#bendLoop')
    await click('#bendApply')
    await expect(page.locator('#frame')).toHaveValue('13')
    await tool('undo')
    const before = await save()
    assert.equal(before.layers[0].cels[13], undefined)
    assert.equal(before.layers[0].cels[11].strip, undefined)
    await tool('redo')
    const p = await save()
    assert.equal(p.layers[1].cels[1].strokes[1].gap, 9)
    assert.equal(p.variants[0].name, 'Sunrise')
    const cels = p.layers[0].cels
    assert.equal(cels[1].strokes[0].points[2][2], 0.33)
    assert.deepEqual(cels[5].strokes[0].points[0], [95, 164, 1])
    assert.equal(cels[11].strip.tipY, -60)
    assert.equal(cels[17].strokes[0].points[0][1], 200)
    assert.equal(cels[17].strokes[0].points.at(-1)[1], 260)
    assert.deepEqual(cels[11].strokes, cels[23].strokes)
    await open(p)
    await input('#frame', 11)
    await tool('points')
    await click('#bendStrip')
    await expect(page.locator('#tipY')).toHaveValue('-60')
    await click('#bendApply')
    await expect(page.locator('#finishError')).toContainText('overwrite')
    await click('#finishCancel')
    assert.deepEqual(errors, [])
  }
)
