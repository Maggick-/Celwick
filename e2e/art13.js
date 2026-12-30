import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { blank, createProject, parseProject, serialize, drawing } from '../src/model.js'
import { particleDrawing } from '../src/particles.js'

test(
  'pair an inner point, paint strip influence, bake particles and reopen in Chrome',
  { timeout: 90000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1390, height: 850 } })
    page.setDefaultTimeout(6500)
    const errors = []
    page.on('pageerror', err => {
      errors.push(err.message)
      console.error(err.message)
    })
    const click = s => page.locator(s).first().click()
    const field = async (id, value) => {
      await page.fill('#' + id, '' + value)
      await page.locator('#' + id).press('Tab')
    }
    const point = async (id, x, y) => {
      const rect = await page.locator(id).boundingBox()
      await page.mouse.click(rect.x + rect.width * x, rect.y + rect.height * y)
    }
    const open = async p => {
      await page.locator('#openFile').setInputFiles({
        name: 'demo.celwick',
        mimeType: 'application/json',
        buffer: Buffer.from(serialize(p))
      })
      await expect(page.locator('#title')).toHaveText(p.name)
    }
    const save = async () => {
      const file = page.waitForEvent('download')
      await click('header .save')
      return parseProject(await readFile(await (await file).path(), 'utf8'))
    }
    const capture = async name => {
      if (!process.env.CELWICK_CAPTURE) return
      await mkdir('dist', { recursive: true })
      await page.screenshot({ path: 'dist/' + name + '.png' })
    }
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    await click('nav [data-menu=File]')
    await click('#menu [data-action=petal]')
    await expect(page.locator('#title')).toHaveText('Petal')
    await field('frame', 23)
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'docs/petal.png' })
    await click('#emitParticles')
    await expect(page.locator('#emitKind')).toHaveValue('petal')
    await capture('petal-editor')
    await click('#finishCancel')
    await page.locator('#rows .layer').filter({ hasText: 'Ribbon' }).click()
    await field('frame', 1)
    await click('#toolbar [data-action=points]')
    await click('#bendStrip')
    await expect(page.locator('#bendCount')).toHaveValue('23')
    await field('curlX', -30)
    await click('#bendCopy')
    await click('#bendApply')
    await expect(page.locator('#rows .layer')).toHaveCount(9)
    await expect(page.locator('#rows .current')).toContainText('Ribbon copy')
    await click('header [data-action=undo]')
    await expect(page.locator('#rows .layer')).toHaveCount(8)
    await page.keyboard.press('b')
    const drawingPath = (x, y) => ({
      tool: 'brush',
      size: 16,
      opacity: 100,
      color: '#214968',
      points: x.map(v => [v, y, 1])
    })
    const p = createProject('Cloth rehearsal', 640, 360)
    p.layers[0].cels = {
      1: { ...blank(), strokes: [drawingPath([80, 176, 368, 464, 560], 100)] },
      11: { ...blank(), strokes: [drawingPath([560, 464, 368, 176, 80], 260)] }
    }
    await open(p)
    await click('#toolbar [data-action=points]')
    await point('#canvas', 0.5, 100 / 360)
    await click('#cleanStroke')
    await field('widthPoint', 2)
    await field('widthPct', 30)
    await field('widthSpread', 40)
    await click('#widthApply')
    await click('#cleanApply')
    await click('#breakdown')
    await click('#matchAuto')
    await expect(page.locator('#matchReverse')).toBeChecked()
    await field('sourceMark', 3)
    await field('targetMark', 3)
    await field('matchFrame', 6)
    await field('matchPct', 50)
    await click('#pairAdd')
    await expect(page.locator('#pairList')).toHaveText('3 ↔ 3')
    await capture('art-landmark')
    await click('#matchApply')
    const key = await save()
    assert.ok(key.layers[0].cels[6].strokes[0].points.some(([x, y]) => x === 272 && y === 180))
    await field('frame', 11)
    await click('#bendStrip')
    await field('bendRoot', 20)
    await field('middleY', 60)
    await field('curlY', -40)
    await click('#bendPaint')
    await field('paintRadius', 48)
    await field('paintValue', 0)
    await point('#finishPreview', 0.5 + 0.58 * 0.3, 0.5)
    await expect(page.locator('#paintUndo')).toBeEnabled()
    await click('#paintUndo')
    await expect(page.locator('#paintUndo')).toBeDisabled()
    await point('#finishPreview', 0.5 + 0.58 * 0.3, 0.5)
    await capture('art-paint')
    await click('#bendHandles')
    await click('#bendLoop')
    await click('#bendApply')
    const q = await save()
    const rows = q.layers[0].cels
    assert.equal(rows[11].strip.curlY, -40)
    assert.ok(rows[11].strip.weights.includes(0))
    const pts = rows[17].strokes[0].points
    for (const [x, y] of [
      [80, 260],
      [176, 260],
      [368, 320],
      [464, 260]
    ])
      assert.deepEqual(
        pts.find(point => point[0] === x),
        [x, y, 1]
      )
    assert.deepEqual(rows[23].strokes, rows[11].strokes)
    await field('frame', 35)
    await click('[data-panel=effects]')
    await click('#emitParticles')
    await field('emitseed', 310)
    await field('emitcount', 5)
    await field('emitduration', 12)
    await click('#emitPlay')
    await expect(page.locator('#emitPlay')).toHaveText('Pause')
    await click('#emitPlay')
    await click('#emitApply')
    await field('frame', 39)
    const scene = await save()
    const recipe = scene.layers[0].particles
    assert.equal(recipe.seed, 310)
    assert.equal(scene.layers[0].cels[39].strokes.length, 5)
    const picture = () => page.locator('#canvas').evaluate(c => c.toDataURL())
    const expected = await picture()
    await open({ ...scene, name: 'Reopened pass' })
    for (const frame of [46, 35, 43, 39]) {
      await field('frame', frame)
      assert.deepEqual(
        drawing(scene.layers[0], frame).strokes,
        particleDrawing(recipe, [], frame - 35).strokes
      )
    }
    assert.equal(await picture(), expected)
    await click('nav [data-action=sequence]')
    const batch = page.waitForEvent('download', { timeout: 30000 })
    await click('#cutBatch')
    const archive = await readFile(await (await batch).path())
    const offset = archive.indexOf('shot-01/frame-0039.png')
    assert.ok(offset > 0)
    const actual = archive.subarray(
      offset + 'shot-01/frame-0039.png'.length,
      offset + 'shot-01/frame-0039.png'.length + archive.readUInt32LE(offset - 12)
    )
    assert.ok(
      actual.equals(Buffer.from(expected.split(',')[1], 'base64')),
      'Batch render differs from the reopened preview.'
    )
    await click('#boardClose')
    await click('[data-panel=effects]')
    await click('#emitParticles')
    await expect(page.locator('#emitseed')).toHaveValue('310')
    await click('#emitApply')
    const rebaked = await save()
    assert.equal(rebaked.layers[1].visible, false)
    assert.deepEqual(rebaked.layers[0].cels[39].strokes, scene.layers[0].cels[39].strokes)
    assert.deepEqual(rebaked.layers[2].cels[11].strip, rows[11].strip)
    assert.deepEqual(errors, [])
  }
)
