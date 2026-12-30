import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'

test(
  'stage an original shot, move the camera, reuse a set, check three renders and deliver a movie',
  { timeout: 180000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1540, height: 960 } })
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.stack)
    })
    page.on('console', m => {
      if (m.type() === 'warning' || m.type() === 'error') console.log(m.text().slice(0, 170))
    })
    const click = s => page.click(s)
    const download = async (s, path) => {
      const d = page.waitForEvent('download', { timeout: 100000 })
      await click(s)
      const file = await d
      if (path && process.env.CELWICK_CAPTURE) {
        await mkdir('dist', { recursive: true })
        await file.saveAs(path)
      }
      return readFile(await file.path())
    }
    const shot = (s = '#canvas') => page.locator(s).evaluate(c => c.toDataURL())
    const seek = async n => {
      await page.fill('#frame', String(n))
      await page.locator('#frame').press('Enter')
    }
    const cards = () => click('nav [data-action=cards]')
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    await click('[data-menu=File]')
    await click('#menu [data-action=harbor]')
    await expect(page.locator('#title')).toHaveText('Tidewatch')
    await seek(36)
    const before = await shot()
    assert.ok(before.length > 10000, 'blank card image')
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'docs/tidewatch.png' })
    await cards()
    await page.locator('#csList button').filter({ hasText: 'Freight' }).click()
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'docs/cards.png' })
    assert.ok(before === (await shot('#csShot')))
    await page.check('#csKeep')
    const resize = async (s, v) => {
      await page.fill(s, String(v))
      await page.locator(s).blur()
    }
    await resize('#csobjz', 5.25)
    assert.ok(Number(await page.inputValue('#csobjw')) > 1)
    await click('#csUndo')
    await click('#csObjKey')
    await page.locator('#csFrame').evaluate(i => {
      i.value = 65
      i.dispatchEvent(new Event('input'))
    })
    const r = await page.locator('#csShot').boundingBox()
    await page.mouse.move(r.x + r.width * 0.75, r.y + r.height * 0.71)
    await page.mouse.down()
    await page.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.67, { steps: 4 })
    await page.mouse.up()
    await expect(page.locator('#csObjKey')).toContainText('− Card key 65')
    assert.ok(Number(await page.inputValue('#csobjx')) < 1.5)
    await page.locator('#csFrame').evaluate(i => {
      i.value = 36
      i.dispatchEvent(new Event('input'))
    })
    await click('#csCopy')
    await click('#csHide')
    await click('#csDelete')
    await page.selectOption('#csPreset', 'push')
    await resize('#cscamx', 0.25)
    await expect(page.locator('#csKey')).toContainText('− Key')
    const template = await download('#csSave')
    assert.equal(JSON.parse(template).stage.keys['36'].x, 0.25)
    await click('#csClear')
    await expect(page.locator('#csHelp')).toBeVisible()
    await page.setInputFiles('#csSet', {
      name: 'Beach.set.json',
      mimeType: 'application/json',
      buffer: template
    })
    await expect(page.locator('#csHelp')).toBeHidden()
    const audit = await download('#csAudit')
    assert.equal(audit.readUInt32BE(16), 1280)
    await click('#csApply')
    assert.ok(before !== (await shot()))
    const saved = await download('header .save')
    assert.equal(parseProject(saved.toString()).stage.keys[36].x, 0.25)
    await page.setInputFiles('#openFile', {
      name: 'Beach.celwick',
      mimeType: 'application/json',
      buffer: saved
    })
    await expect(page.locator('#frame')).toHaveValue('1')
    const poses = new Set()
    for (const n of [1, 36, 72]) {
      await seek(n)
      const pixels = await shot()
      poses.add(pixels)
      await click('header [data-action=export]')
      await page.selectOption('#dialog [name=format]', 'png')
      const bytes = await download('#dialog .primary')
      if (!bytes.equals(Buffer.from(pixels.split(',')[1], 'base64'))) {
        const delta = await page.evaluate(
          async urls => {
            const [a, b] = await Promise.all(
              urls.map(async url => {
                const img = new Image()
                img.src = url
                await img.decode()
                const g = Object.assign(document.createElement('canvas'), {
                  width: img.width,
                  height: img.height
                }).getContext('2d')
                g.drawImage(img, 0, 0)
                return g.getImageData(0, 0, img.width, img.height).data
              })
            )
            let count = 0,
              max = 0,
              first = null
            for (let i = 0; i < a.length; i++)
              if (a[i] !== b[i]) {
                first ??= [i, a[i], b[i]]
                max = Math.max(max, Math.abs(a[i] - b[i]))
                count++
              }
            return { max, count, first }
          },
          [pixels, 'data:image/png;base64,' + bytes.toString('base64')]
        )
        t.diagnostic('Frame ' + n + ' decoded difference ' + JSON.stringify(delta))
        // A WebGL overlay blended into two independent 2D surfaces can
        // round at a color boundary. A displaced edge must still fail.
        assert.ok(delta.max <= 1 && delta.count <= 8, 'PNG mismatch at ' + n)
      }
    }
    assert.equal(poses.size, 3)
    await page.setViewportSize({ width: 1024, height: 700 })
    await cards()
    await expect(page.locator('#csApply')).toBeInViewport()
    await click('#csCancel')
    await click('[data-menu=File]')
    await click('#menu [data-action=harbor]')
    await expect(page.locator('#frame')).toHaveValue('1')
    await click('header [data-action=export]')
    const video = await download('#dialog .primary', 'dist/Tidewatch.webm')
    assert.ok(video.includes('V_VP'))
    await cards()
    const face = Buffer.from(JSON.parse(template).stage.images[5].split(',')[1], 'base64')
    await page.setInputFiles(
      '#csFiles',
      ['front', 'side', 'top'].map(name => ({
        name: 'case_' + name + '.png',
        mimeType: 'image/png',
        buffer: face
      }))
    )
    await expect(page.locator('#csKind')).toHaveValue('box')
    await expect(page.locator('#csName')).toHaveValue('case')
    await click('#csCover')
    await expect(page.locator('#csKind')).toHaveValue('wall')
    await expect(page.locator('#csStatus')).toContainText('72 stage camera frames')
    await click('#csApply')
    assert.deepEqual(errors, [])
  }
)
