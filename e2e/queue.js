import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'

test(
  'pause on frame 96, reopen the board, reuse verified frames and deliver an ordered ZIP',
  { timeout: 120000 },
  async t => {
    process.env.PORT = '0'
    const { server } = await import('../scripts/preview.js')
    t.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1450, height: 925 } })
    const errors = []
    page.on('pageerror', e => {
      errors.push(e.message)
      console.error(e.message)
    })
    page.setDefaultTimeout(10000)
    const ready = async () => {
      await page.waitForSelector('body[data-ready=true]')
      await page.keyboard.press('q')
    }
    const queue = async () => {
      await page.click('#cutQueue')
      await expect(page.locator('#queueStart')).toBeVisible()
    }
    await page.goto('http://127.0.0.1:' + server.address().port)
    await ready()
    await page.click('#cutExample')
    await queue()
    await page.evaluate(() => {
      const status = document.getElementById('jobStatus')
      const observer = new MutationObserver(() => {
        if (status.textContent.includes('Frame 96 ·')) {
          observer.disconnect()
          document.getElementById('queuePause').click()
        }
      })
      observer.observe(status, { childList: true })
    })
    await page.click('#queueStart')
    await expect(page.locator('#jobStatus')).toContainText('Paused.', { timeout: 70000 })
    await expect(page.locator('#queueSpace')).toContainText('96 / 120')
    if (process.env.CELWICK_CAPTURE) await page.screenshot({ path: 'docs/queue.png' })
    await page.reload()
    await ready()
    await queue()
    await expect(page.locator('#queueSpace')).toContainText('96 / 120')
    await page.click('#queueStart')
    await expect(page.locator('#jobStatus')).toHaveText('Ready · 24 rendered · 96 verified and reused', {
      timeout: 30000
    })
    const download = page.waitForEvent('download')
    await page.click('#queueSave')
    const data = await readFile(await (await download).path())
    assert.equal(data.readUInt16LE(data.length - 12), 120)
    assert.ok(data.includes('shot-03/frame-0048.png'))
    assert.deepEqual(errors, [])
  }
)
