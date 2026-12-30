import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
test(
  'legacy pictures, keyboard navigation, pen events and high DPI layout',
  { timeout: 90000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1024, height: 700 }, deviceScaleFactor: 2 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(8500)
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    const key = s => page.keyboard.press(s)
    await key('Tab')
    await expect(page.locator('nav [data-menu=File]')).toBeFocused()
    await key('Enter')
    await expect(page.locator('#menu [data-action=new]')).toBeFocused()
    await key('ArrowDown')
    await expect(page.locator('#menu [data-action=open]')).toBeFocused()
    await key('Escape')
    for (const [name, example, frame] of [
      ['windward-v1', 'demo', 25],
      ['glance-v2', 'expression', 20]
    ]) {
      const file = await readFile('test/fixtures/' + name + '.json', 'utf8')
      const same = await page.evaluate(
        async ({ file, frame, example }) => {
          const model = await import('./model.js')
          const { expressionDemo } = await import('./rig.js')
          const { paint } = await import('./render.js')
          const expected = example === 'demo' ? model.demo() : expressionDemo()
          const p = model.parseProject(file)
          const canvas = document.createElement('canvas')
          canvas.width = p.width
          canvas.height = p.height
          const ctx = canvas.getContext('2d')
          const picture = (project, n) => {
            paint(ctx, project, n)
            return canvas.toDataURL()
          }
          const reloaded = model.parseProject(model.serialize(p))
          return [1, frame, p.length].every(n => picture(expected, n) === picture(reloaded, n))
        },
        { file, frame, example }
      )
      assert.ok(same, name + ' changed on migration')
    }
    const layout = await page.evaluate(() => {
      const rect = s => document.querySelector(s).getBoundingClientRect()
      return {
        scale: devicePixelRatio,
        nav: rect('nav').right,
        title: rect('#project').left,
        height: rect('#canvas').height,
        overflow: document.body.scrollWidth > innerWidth
      }
    })
    assert.equal(layout.scale, 2)
    assert.ok(layout.nav <= layout.title && layout.height > 120 && !layout.overflow, JSON.stringify(layout))
    await key('b')
    await page.evaluate(() => {
      const c = document.getElementById('canvas'),
        r = c.getBoundingClientRect()
      // A synthetic pen cannot be captured by the OS. Keep dispatch on the same element.
      const v = document.getElementById('viewport')
      const old = v.setPointerCapture
      v.setPointerCapture = () => {}
      try {
        for (let i = 0; i < 7; i++)
          c.dispatchEvent(
            new PointerEvent(i === 0 ? 'pointerdown' : i === 6 ? 'pointerup' : 'pointermove', {
              bubbles: true,
              pointerType: 'pen',
              pointerId: 27,
              pressure: (i + 1) / 8,
              clientX: r.left + 40 + 20 * i,
              clientY: r.top + 24
            })
          )
      } finally {
        v.setPointerCapture = old
      }
    })
    const save = page.waitForEvent('download')
    await key('Control+s')
    const data = JSON.parse(await readFile(await (await save).path(), 'utf8'))
    const points = data.layers[1].cels[1].strokes.at(-1).points
    assert.ok(points[0][2] < points.at(-1)[2])
    const layered = page.waitForEvent('download')
    await page.click('header [data-action=export]')
    await page.selectOption('#dialog [name=format]', 'ora')
    await page.click('#dialog .primary')
    const bytes = await readFile(await (await layered).path())
    const entries = new Map()
    let offset = 0
    while (bytes.readUInt32LE(offset) === 0x04034b50) {
      const size = bytes.readUInt32LE(offset + 18)
      const start = offset + 30 + bytes.readUInt16LE(offset + 26)
      entries.set(bytes.toString('utf8', offset + 30, start), bytes.subarray(start, start + size))
      offset = start + size
    }
    assert.equal([...entries.keys()][0], 'mimetype')
    assert.equal(entries.get('mimetype').toString(), 'image/openraster')
    assert.equal(entries.get('Thumbnails/thumbnail.png').readUInt32BE(16), 256)
    assert.ok(
      entries
        .get('mergedimage.png')
        .equals(
          Buffer.from(await page.locator('#canvas').evaluate(c => c.toDataURL().split(',')[1]), 'base64')
        )
    )
    assert.equal(entries.size, 11)
    const list = entries.get('stack.xml').toString()
    assert.match(list, /name="Scarf"/)
    assert.ok(list.indexOf('name="Scarf"') < list.indexOf('name="Birds"'))
    for (const [, src] of list.matchAll(/src="([^"]+)"/g)) assert.ok(entries.has(src))
    assert.deepEqual(errors, [])
  }
)
