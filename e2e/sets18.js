import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { Resvg } from '@resvg/resvg-js'
import { createProject, parseProject, serialize } from '../src/model.js'
import { newStage, newCard } from '../src/cards.js'
import { newBoard, addSource, boardText, parseBoard } from '../src/sequence.js'

test(
  'group, snap and audit a looping set, track a live prop and undo one shared revision',
  { timeout: 120000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    if (!server.listening) await once(server, 'listening')
    t.after(() => server.close())
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1350, height: 820 } })
    page.setDefaultTimeout(9000)
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.stack)
    })
    page.on('console', m => {
      if (m.type() === 'error') console.log(m.text().slice(0, 120))
    })
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    const click = id => page.click('#' + id)
    const download = async selector => {
      const event = page.waitForEvent('download')
      await page.click(selector)
      return (await readFile(await (await event).path())).toString()
    }
    const fill = async (id, value) => {
      await page.fill('#' + id, String(value))
      await page.locator('#' + id).blur()
    }
    const upload = (id, name, text) =>
      page.setInputFiles('#' + id, {
        name,
        mimeType: 'application/octet-stream',
        buffer: Buffer.from(text)
      })
    const png = color =>
      new Resvg(
        '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="' +
          color +
          '"/></svg>'
      )
        .render()
        .asPng()
    const p = createProject('Garden', 320, 180, 8)
    p.stage = {
      ...newStage(),
      images: ['#fbd489', '#435970'].map(c => 'data:image/png;base64,' + png(c).toString('base64')),
      cards: [
        newCard('Lantern', 0, { x: -0.7, y: 1, z: 5 }),
        newCard('Crate', 0, { x: 0.7, y: 1, z: 5 }),
        newCard('Sky', 1, { kind: 'wall', z: 15, w: 28, h: 18, y: -8 })
      ]
    }
    await upload('openFile', 'Garden.celwick', serialize(p))
    await expect(page.locator('#title')).toHaveText('Garden')
    await page.click('nav [data-action=cards]')
    await click('csTabSets')
    await click('s18NewGroup')
    await fill('s18GroupName', 'Props')
    await click('s18Count')
    await page.locator('#s18Members input').nth(1).check()
    await expect(page.locator('#s18Count')).toContainText('2')
    await click('s18Key')
    await page.locator('#csFrame').fill('7')
    await fill('s18yaw', 28)
    await expect(page.locator('#s18Key')).toHaveText('− Key 7')
    await click('s18NewLine')
    await fill('s18Slope', 4)
    await click('s18DropGroup')
    await fill('s18Title', 'Courtyard')
    await click('s18Share')
    await expect(page.locator('#s18Local')).toBeVisible()
    await page.selectOption('#s18Gap', 'blank')
    const source = [
      [1003, '#0ff'],
      [1001, '#ace']
    ].map(([n, c]) => ({ name: 'Cloud_' + n + '.png', mimeType: 'image/png', buffer: png(c) }))
    await page.setInputFiles('#s18Files', source)
    await expect(page.locator('#csStatus')).toContainText('Missing 1002')
    await fill('s18Step', 1)
    await click('s18Retime')
    await expect(page.locator('#s18Timing')).toContainText('0.13 s')
    await page.locator('#csFrame').fill('2')
    await click('s18Still')
    await expect(page.locator('#csStatus')).toContainText('exposure is blank')
    await page.locator('#csFrame').fill('7')
    await click('s18Scan')
    await expect(page.locator('#s18Report')).toContainText('fully covered')
    await page.selectOption('#s18Pass', 'front')
    await click('s18Check')
    await expect(page.locator('#s18Report')).toContainText('No safe crop')
    await click('s18Go')
    await click('csApply')
    await page.click('[data-panel=rigPanel]')
    await click('cardTracker')
    await expect(page.locator('#trackLive')).toBeChecked()
    await click('actingApply')
    const master = parseProject(await download('header .save'))
    assert.equal(master.layers[0].cardTrack.uid, master.stage.cards[0].uid)
    assert.ok(master.layers[0].cardTrack.live)
    assert.equal(master.stage.groups[0].keys[7].yaw, 28)
    assert.equal(master.stage.cards[1].snap, master.stage.contacts[0].id)
    assert.equal(master.stage.cards[3].sequence[1], null)
    const shot = structuredClone(master)
    shot.name = 'Close view'
    shot.stage.eye.z = 1
    shot.stage.cards[1].local = true
    shot.stage.cards[1].name = 'Dented crate'
    master.stage.cards[0].x += 1
    const b = addSource(addSource(newBoard(), master), shot)
    await page.keyboard.press('q')
    await upload('boardFile', 'Review.celboard', boardText(b))
    const cuts = page.locator('#cutStrip button')
    await expect(cuts).toHaveCount(2)
    await click('cutSets')
    await expect(page.locator('#setTargets')).toContainText('1 local')
    const canvases = await page
      .locator('#setTargets canvas')
      .evaluateAll(nodes => nodes.map(c => c.toDataURL()))
    assert.notEqual(canvases[0], canvases[1])
    await click('setApply')
    await expect(cuts.nth(1)).toContainText('Needs review')
    const updated = parseBoard(await download('#boardSave')).sources[1].project
    assert.equal(updated.stage.cards[0].x, master.stage.cards[0].x)
    assert.equal(updated.stage.cards[1].name, 'Dented crate')
    assert.equal(updated.stage.eye.z, 1)
    await click('cutUndo')
    await expect(cuts.nth(1)).toContainText('Draft')
    const restored = parseBoard(await download('#boardSave')).sources[1].project
    assert.equal(restored.stage.cards[0].x, shot.stage.cards[0].x)
    if (process.env.CELWICK_CAPTURE) {
      await click('boardClose')
      await page.setViewportSize({ width: 1510, height: 970 })
      page.once('dialog', dialog => dialog.accept())
      await page.click('[data-menu=File]')
      await page.click('#menu [data-action=harbor]')
      await expect(page.locator('#title')).toHaveText('Tidewatch')
      await page.click('nav [data-action=cards]')
      await page.locator('#csList button').filter({ hasText: 'Freight' }).click()
      await click('csTabSets')
      await click('s18NewGroup')
      await fill('s18GroupName', 'Cargo')
      await click('s18Key')
      await page.locator('#csFrame').fill('36')
      await fill('s18yaw', 20)
      await click('s18NewLine')
      await fill('s18LineName', 'Jetty')
      await page.locator('#csTabs').evaluate(node => {
        node.parentElement.scrollTop = 0
      })
      await page.screenshot({ path: 'docs/sets18.png' })
    }
    assert.deepEqual(errors, [])
  }
)
