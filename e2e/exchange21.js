import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { oraArchive } from '../src/ora-reader.js'
import { readOtio } from '../src/otio.js'
import { parseProject } from '../src/model.js'
test(
  'compare a moving revision, mark an offset, render passes and send a plate sequence from a quarter-size preview',
  { timeout: 180000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1536, height: 960 } })
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.stack)
    })
    const click = s => page.click(s)
    const capture = process.env.CELWICK_CAPTURE
    if (capture) await mkdir('dist', { recursive: true })
    const get = async (s, path) => {
      const d = page.waitForEvent('download', { timeout: 90000 })
      await click(s)
      const bytes = await readFile(await (await d).path())
      if (capture) await writeFile('dist/' + path, bytes)
      return bytes
    }
    const seek = f =>
      page.locator('#csFrame').evaluate((e, n) => {
        e.value = n
        e.dispatchEvent(new Event('input'))
      }, f)
    const picture = () => page.locator('#csShot').evaluate(c => c.toDataURL())
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    await click('[data-menu=File]')
    await click('#menu [data-action=signal]')
    await expect(page.locator('#title')).toHaveText('The Signal')
    await click('nav [data-action=cards]')
    await page.locator('#csList button').filter({ hasText: 'Freight' }).click()
    await seek(44)
    await click('#csTabCamera')
    if (capture) await page.screenshot({ path: 'docs/signal.png' })
    await click('#csTabOutput')
    const original = await picture()
    await click('#outFreeze')
    await page.fill('#outOffset', '-1')
    await page.fill('#outNote', 'Check the hinge')
    await click('#outMark')
    await seek(56)
    await page.selectOption('#outMarks', '44')
    await expect(page.locator('#outOffset')).toHaveValue('-1')
    await expect(page.locator('#outCompareRead')).toContainText('frame 43')
    await expect(page.locator('#csFrame')).toHaveValue('44')
    await page.uncheck('#outShow')
    await page.selectOption('#outScale', '4')
    const proxy = await picture()
    assert.ok(proxy !== original)
    await expect(page.locator('#outStats')).toContainText('MiB')
    const read = oraArchive(await get('#outPass', 'Signal-passes.zip'))
    const json = async (read, name) => JSON.parse(new TextDecoder().decode(await read(name, 12e6)))
    const info = await json(read, 'passes.json')
    assert.equal(info.samples, 4)
    assert.match(info.cards[info.selected - 1].name, /Freight/)
    const full = await read('beauty.png', 10e6)
    assert.ok(!Buffer.from(full).equals(Buffer.from(proxy.split(',')[1], 'base64')))
    const error = await page.evaluate(
      async urls => {
        const [a, b] = await Promise.all(
          urls.map(async src => {
            const img = new Image()
            img.src = src
            await img.decode()
            const g = Object.assign(document.createElement('canvas'), {
              width: img.width,
              height: img.height
            }).getContext('2d')
            g.drawImage(img, 0, 0)
            return g.getImageData(0, 0, img.width, img.height).data
          })
        )
        let max = 0
        for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]))
        return max
      },
      [original, 'data:image/png;base64,' + Buffer.from(full).toString('base64')]
    )
    assert.ok(error <= 1, 'Full size comparison failed ' + error)
    const z = await read('depth.pfm', 16e6)
    assert.equal(new TextDecoder().decode(z.slice(0, 3)), 'Pf\n')
    const selection = await read('selection.png', 10e6)
    assert.ok(selection.length > 1000)
    const handoff = oraArchive(await get('#outBlender', 'Signal-blender.zip'))
    const scene = await json(handoff, 'stage.json')
    assert.equal(scene.camera.length, 72)
    assert.ok(scene.items.some(item => item.mode === 'top'))
    await page.fill('#outIn', '44')
    await page.fill('#outOut', '45')
    await page.fill('#outHandles', '1')
    const frames = oraArchive(await get('#outSequence', 'Signal-sequence.zip'))
    assert.ok((await frames('frames/shot-1043.png', 10e6)).length > 2000)
    await assert.rejects(async () => frames('frames/shot-1047.png', 10e6))
    const plan = readOtio(new TextDecoder().decode(await frames('edit.otio', 1e6)))
    assert.equal(Math.round(plan.cuts[0].offset * 24), 43)
    await click('#csApply')
    const project = parseProject((await get('header .save', 'Signal.celwick')).toString())
    assert.ok(project.stage.marks.some(m => m.frame === 44 && m.note === 'Check the hinge'))
    assert.ok(project.stage.images.every(s => s.startsWith('data:image/png;')))
    if (capture) {
      await click('header [data-action=export]')
      await page.selectOption('#dialog [name=format]', 'webm')
      await get('#dialog .primary', 'The-Signal.webm')
    }
    assert.deepEqual(errors, [])
  }
)
