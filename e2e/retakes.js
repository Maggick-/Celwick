import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'
import { createProject, blank, serialize } from '../src/model.js'
test(
  'mark, filter, swing, stretch, shift multiple strokes and print the X-sheet',
  { timeout: 100000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1380, height: 890 } })
    page.setDefaultTimeout(8500)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    const click = s => page.click(s)
    const val = (s, n) => page.fill(s, String(n))
    const get = async s => {
      const wait = page.waitForEvent('download', { timeout: 25000 })
      await click(s)
      return readFile(await (await wait).path())
    }
    const save = async () => parseProject((await get('header .save')).toString())

    const p = createProject('Kite motion', 640, 360, 96)
    p.layers[0].name = 'Inks'
    p.layers[0].cels = {}
    for (const n of [1, 4, 7, 10, 12]) {
      const x = 128 + 32 * n,
        y = 100 + 14 * Math.cos(n)
      p.layers[0].cels[n] = {
        ...blank(),
        strokes: [
          {
            tool: 'polygon',
            size: 2,
            opacity: 100,
            color: '#da8432',
            points: [
              [x, y, 1],
              [x + 59, y + 62, 1],
              [x, y + 145, 1],
              [x - 59, y + 62, 1]
            ]
          },
          {
            tool: 'polygon',
            size: 2,
            opacity: 100,
            color: '#1e3050',
            points: [
              [x, y, 1],
              [x + 59, y + 62, 1],
              [x, y + 145, 1]
            ]
          },
          {
            tool: 'line',
            size: 3,
            opacity: 100,
            color: '#1e3050',
            points: [
              [x, y + 143, 1],
              [x - 72, y + 218, 1]
            ]
          }
        ]
      }
    }
    await page.setInputFiles('#openFile', {
      name: 'Kite.celwick',
      mimeType: 'application/json',
      buffer: Buffer.from(serialize(p))
    })
    await expect(page.locator('#title')).toHaveText('Kite motion')
    const open = async tab => {
      await click('#retakeOpen')
      await click('#retake [data-tab=' + tab + ']')
    }
    await open('mark')
    await page.selectOption('#rtRole', 'contact')
    await val('#rtNote', 'Release on gust')
    await click('#rtApply')
    await expect(page.locator('.poseFlag')).toHaveText('C')
    await open('mark')
    await page.selectOption('#rtFilter', 'contact')
    await expect(page.locator('#rtFrames')).toContainText('Release on gust')
    await click('#retake [data-tab=cycle]')
    await page.selectOption('#rtMode', 'swing')
    await val('#rtDest', 7)
    await expect(page.locator('#rtApply')).toBeDisabled()
    await val('#rtDest', 40)
    await click('#rtApply')
    let shot = await save()
    assert.equal(shot.layers[0].cels[40], shot.layers[0].cels[1])
    assert.equal(shot.layers[0].marks[40].role, 'contact')
    await open('stretch')
    await val('#rtFrom', 1)
    await val('#rtTo', 12)
    await val('#rtDuration', 18)
    await click('#rtApply')
    shot = await save()
    assert.ok(shot.layers[0].cels[18])
    await open('correct')
    await val('#rtFrom', 1)
    await val('#rtTo', 18)
    await val('#rtFocus', 10)
    await val('#rtX', 40)
    await expect(page.locator('#rtStatus')).toContainText('shared')
    await page.check('#rtDetach')
    await page.locator('#rtPlay').evaluate(el => {
      el.value = 10
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click('#rtApply')
    shot = await save()
    assert.equal(shot.layers[0].cels[10].strokes[0].points[0][0], 392)
    await open('sheet')
    const pdf = await get('#rtApply')
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
    assert.ok(pdf.includes('/Count 4'))
    if (process.env.CELWICK_CAPTURE) {
      await mkdir('dist', { recursive: true })
      await writeFile('dist/kite-timing.pdf', pdf)
    }
    await click('nav [data-menu=File]')
    await click('#menu [data-action=ravine]')
    await expect(page.locator('#title')).toContainText('Ravine')
    await page.locator('#rows .layer').nth(1).click()
    await val('#frame', 23)
    await page.locator('#frame').press('Enter')
    await open('correct')
    await val('#rtFrom', 15)
    await val('#rtTo', 31)
    await val('#rtY', -16)
    await expect(page.locator('#rtApply')).toBeEnabled()
    if (process.env.CELWICK_CAPTURE) {
      await expect(page.locator('#toast')).toBeHidden()
      await page.screenshot({ path: 'docs/retakes.png' })
    }
    await click('#rtCancel')
    await click('nav [data-menu=Edit]')
    await click('#menu [data-action=inkSetup]')
    await click('#inkPanel [data-tab=overrides]')
    await page.selectOption('#inkSwatch', 'sw7')
    await page.locator('#inkColor').evaluate(el => {
      el.value = '#82eff0'
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await expect(page.locator('#inkApply')).toBeEnabled()
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'docs/ink.png' })
    await click('#inkApply')
    assert.deepEqual(errors, [])
  }
)
