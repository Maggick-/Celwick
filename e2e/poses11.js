import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { parseProject } from '../src/model.js'
import { pivotWorld } from '../src/character.js'

test(
  'revise only the cable grip, limit and release contact, shift tagged onion guides and export cleanly',
  { timeout: 90000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1480, height: 960 } })
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    page.setDefaultTimeout(7000)
    const click = s => page.locator(s).first().click()
    const shot = () => page.locator('#canvas').evaluate(c => c.toDataURL())
    const save = async () => {
      const wait = page.waitForEvent('download')
      await click('header .save')
      return readFile(await (await wait).path())
    }
    const capture = async name => {
      if (!process.env.CELWICK_CAPTURE) return
      await mkdir('dist', { recursive: true })
      await page.mouse.move(15, 15)
      await page.locator('#toast').waitFor({ state: 'hidden', timeout: 10000 })
      await page.screenshot({ path: 'dist/' + name + '.png' })
    }
    const set = async (id, n) => {
      await page.fill('#' + id, String(n))
      await page.locator('#' + id).press('Enter')
    }
    const layer = name => page.locator('#rows .name span').filter({ hasText: name }).first().click()
    await page.goto('http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('body[data-ready=true]')
    await click('nav [data-menu=File]')
    await click('#menu [data-action=cable]')
    await set('frame', 13)
    await expect(page.locator('#ikAnchor')).toHaveText('Strap')
    await layer('Strap')
    await page.keyboard.press('v')
    await set('x', 60)
    await set('y', 19)
    await page.check('#showPath')
    const whole = await shot()
    await page.selectOption('#trailRadius', '4')
    assert.notEqual((await shot()) === whole, true)
    await layer('Upper arm')
    await click('[data-panel=rigPanel]')
    await expect(page.locator('#ikX')).toHaveValue('919.000')
    await expect(page.locator('#ikY')).toHaveValue('234.000')
    const p = parseProject((await save()).toString())
    for (let f = 1; f <= 48; f++) {
      const tip = pivotWorld(p, 0, f),
        target = pivotWorld(p, 1, f)
      assert.ok(Math.hypot(tip[0] - target[0], tip[1] - target[1]) < 0.001)
    }
    await click('#contactPanel summary')
    await expect(page.locator('#ikProp')).toHaveValue(p.layers[1].id)
    await page.locator('#contactPanel').evaluate(el => el.scrollIntoView({ block: 'end' }))
    await capture('prop-contact')
    await page.selectOption('#ikProp', '')
    await set('ikFirst', 9)
    await set('ikLast', 17)
    await click('#ikAttach')
    await expect(page.locator('#ikRanges button')).toHaveCount(3)
    await expect(page.locator('.contactMark.tracked')).toHaveCount(2)
    await expect(page.locator('.contactMark.fixed')).toHaveCount(1)
    await set('frame', 15)
    await expect(page.locator('#ikX')).toHaveValue('919.000')
    await expect(page.locator('#ikAnchor')).toHaveText('Scene')
    await click('#ikRelease')
    await expect(page.locator('#ikRanges button')).toHaveCount(2)
    await click('#limitPanel summary')
    await set('ikMax', 12)
    await click('#ikLimits')
    await expect(page.locator('#ikStatus')).toContainText('Out of reach')
    await click('#ikRelax')
    await expect(page.locator('#ikStatus')).not.toContainText('Out of reach')
    await save()
    await click('nav [data-menu=File]')
    await click('#menu [data-action=ravine]')
    await set('frame', 23)
    const clean = await shot()
    await click('nav [data-menu=View]')
    await click('#menu [data-action=onionOptions]')
    await page.selectOption('#onionEditor [name=mode]', 'tag')
    await page.fill('#onionEditor [name=tags]', '11, 35')
    await page.fill('#onionEditor [name=opacity]', '56')
    await expect(page.locator('#oSummary')).toContainText('11, 35')
    const tagged = await shot()
    assert.ok(clean !== tagged)
    await click('#onionEditor summary')
    await page.fill('#onionEditor [name=x1]', '-100')
    await page.fill('#onionEditor [name=x2]', '100')
    const shifted = await shot()
    assert.ok(shifted !== tagged)
    await capture('tagged-poses')
    await click('#onionEditor .primary')
    await expect(page.locator('.onionTagMark')).toHaveCount(2)
    assert.ok((await shot()) === shifted)
    const drawing = await save()
    const settings = parseProject(drawing.toString()).layers[1].onion
    assert.deepEqual(settings.tags, [11, 35])
    assert.deepEqual(settings.shift, [-100, 0, 100, 0])
    const png = page.waitForEvent('download')
    await click('header [data-action=export]')
    await page.selectOption('#dialog [name=format]', 'png')
    await click('#dialog .primary')
    assert.ok((await readFile(await (await png).path())).equals(Buffer.from(clean.split(',')[1], 'base64')))
    await page.keyboard.press('n')
    assert.ok((await shot()) === clean)
    await page.click('#timeBar [data-action=onion]', { button: 'right' })
    await click('#oTag')
    await expect(page.locator('#onionEditor [name=tags]')).toHaveValue('11, 23, 35')
    await click('#oCancel')
    await expect(page.locator('#onionEditor')).toHaveCount(0)
    assert.ok((await shot()) === clean)
    await page.setInputFiles('#openFile', {
      name: 'retake.celwick',
      mimeType: 'application/json',
      buffer: drawing
    })
    await expect(page.locator('#frame')).toHaveValue('1')
    await layer('Fox')
    await set('frame', 23)
    await page.keyboard.press('n')
    assert.ok((await shot()) === shifted)
    assert.deepEqual(errors, [])
  }
)
