import assert from 'node:assert/strict'
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { _electron as electron, expect } from '@playwright/test'

test('desktop isolation, project round trip, cancellation and close protection', async t => {
  const scratch = await mkdtemp(path.join(tmpdir(), 'celwick-test-'))
  const profile = path.join(scratch, 'profile')
  const file = path.join(scratch, 'Test.celwick')
  let instance
  t.after(async () => {
    if (instance) {
      await instance
        .evaluate(({ dialog }) => {
          dialog.showMessageBoxSync = () => 1
        })
        .catch(() => {})
      await instance.close()
    }
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 })
  })
  const executablePath = process.env.CELWICK_TEST_APP
  const args = ['--user-data-dir=' + profile]
  if (!executablePath) args.push('.')
  instance = await electron.launch({ executablePath, args, timeout: 120_000 })
  const page = await instance.firstWindow({ timeout: 15_000 })
  page.on('pageerror', error => console.error(error.message))
  page.on('console', message => {
    if (message.type() === 'error') console.error(message.text())
  })
  await page.waitForLoadState()
  await page.waitForSelector('body[data-ready=true]')
  const actual = await instance.evaluate(({ app }) => app.getPath('userData'))
  assert.equal(await realpath(actual), await realpath(profile))
  assert.match(page.url(), /^file:.*\/src\/index\.html$/)
  assert.deepEqual(await page.evaluate(() => [typeof require, typeof process]), ['undefined', 'undefined'])
  assert.deepEqual(await page.evaluate(() => Object.keys(window.celwick).sort()), [
    'openProject',
    'saveFile'
  ])
  const text = JSON.stringify({ name: 'Clouds over 雪' })
  const save = name =>
    page.evaluate(
      ({ name, text }) => window.celwick.saveFile({ name, data: new TextEncoder().encode(text) }),
      { name, text }
    )
  const open = () => page.evaluate(() => window.celwick.openProject())

  // Only mock the operating system's file picker. Exercise the real preload,
  // renderer/main process boundary, input checks and disk I/O.
  await instance.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
  }, file)
  await assert.rejects(save('Test.exe'), /Unsupported export format/)
  await assert.rejects(save('Test.png'), /extension/)
  assert.equal(await save('Test.celwick'), true)
  assert.deepEqual(await open(), { name: 'Test.celwick', text })
  const layers = page.locator('#rows .layer')
  await layers.first().waitFor({ timeout: 10_000 })
  const count = await layers.count()
  const saveButton = page.locator('header button[data-action="save"]')
  await saveButton.click()
  await expect
    .poll(async () => JSON.parse(await readFile(file, 'utf8')).layers?.length, { timeout: 10000 })
    .toBe(count)
    .catch(async err => {
      console.error(await page.locator('#toast').textContent(), await page.locator('#title').textContent())
      throw err
    })
  const original = await readFile(file, 'utf8')
  assert.equal((await open()).text, original)

  // Verify that the packaged app can export video and Opus through the same IPC
  // path a native file dialog uses. Only the OS destination picker is replaced.
  const movie = path.join(scratch, 'Sync.webm')
  await instance.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, movie)
  await page.click('nav [data-menu=File]')
  await page.click('#menu [data-action=sync]')
  await expect(page.locator('#audioBar')).toBeVisible()
  await page.click('header [data-action=export]')
  await expect(page.locator('dialog [name=sound]')).toBeChecked()
  await page.click('dialog .primary')
  await expect
    .poll(
      async () =>
        readFile(movie)
          .then(data => data.includes('A_OPUS') && data.includes('V_VP'))
          .catch(() => false),
      { timeout: 90000 }
    )
    .toBe(true)
  await page.click('nav [data-menu=File]')
  await page.click('#menu [data-action=demo]')
  await expect(layers).toHaveCount(count)

  await instance.evaluate(({ dialog }) => {
    dialog.showSaveDialog = dialog.showOpenDialog = async () => ({ canceled: true })
  })
  assert.equal(await save('Test.celwick'), false)
  assert.equal(await open(), null)
  assert.equal(await readFile(file, 'utf8'), original)

  // Make a real edit. Canceling the save dialog must keep the document dirty.
  await page.locator('#layers button[data-action="addLayer"]').click()
  await expect(layers).toHaveCount(count + 1)
  await saveButton.click()
  await instance.evaluate(({ dialog, BrowserWindow }) => {
    dialog.showMessageBoxSync = () => {
      globalThis.closePrompted = true
      return 0
    }
    BrowserWindow.getAllWindows()[0].close()
  })
  await expect.poll(() => instance.evaluate(() => globalThis.closePrompted)).toBe(true)
  assert.equal(page.isClosed(), false)
})
