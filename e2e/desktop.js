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
    'delivery',
    'endZip',
    'openProject',
    'saveFile',
    'startZip',
    'writeZip'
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
  // The native engine must produce an actual card picture at different depths.
  await page.click('nav [data-menu=File]')
  await page.click('#menu [data-action=harbor]')
  await expect(page.locator('#title')).toHaveText('Tidewatch')
  const imageAt = async n => {
    await page.fill('#frame', String(n))
    await page.locator('#frame').press('Enter')
    return page.locator('#canvas').evaluate(c => c.toDataURL())
  }
  const start = await imageAt(1)
  assert.ok(start.length > 30000)
  assert.ok(start !== (await imageAt(60)))
  await page.click('nav [data-action=cards]')
  await expect(page.locator('#csCount')).toContainText('15 cards')
  // Stage packages stream through the native file bridge, even on a proxy preview.
  const stageZip = path.join(scratch, 'Painting.zip')
  await instance.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, stageZip)
  await page.click('#csTabOutput')
  await page.selectOption('#outScale', '4')
  await page.click('#outBlender')
  await expect(page.locator('#csStatus')).toContainText('Saved ', { timeout: 45000 })
  const packageData = await readFile(stageZip)
  for (const part of ['stage.json', 'build_stage.py', 'textures/plate-001.png'])
    assert.ok(packageData.includes(part))
  assert.equal(packageData.readUInt32LE(packageData.length - 22), 0x06054b50)
  await page.click('#csCancel')
  await page.click('nav [data-menu=File]')
  await page.click('#menu [data-action=demo]')
  await expect(layers).toHaveCount(count)

  const archive = path.join(scratch, 'Drawings.zip')
  await instance.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, archive)
  await page.click('header [data-action=export]')
  await page.selectOption('#dialog [name=format]', 'zip')
  await page.click('#dialog .primary')
  await expect(page.locator('#dialog')).toBeHidden({ timeout: 60000 })
  await expect
    .poll(
      async () => {
        // Closing the options dialog starts the render. The final ZIP appears
        // only once every PNG has been written and the native writer commits.
        try {
          const bytes = await readFile(archive)
          assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50)
          return bytes.readUInt16LE(bytes.length - 12)
        } catch (error) {
          if (error.code === 'ENOENT') return 0
          throw error
        }
      },
      { timeout: 90000 }
    )
    .toBe(48)
  const complete = await readFile(archive)
  await page.evaluate(async () => {
    const token = await window.celwick.startZip('Drawings.zip')
    await window.celwick.writeZip(token, Uint8Array.of(1, 2))
    await window.celwick.endZip(token, false)
  })
  assert.deepEqual(await readFile(archive), complete)

  // Carry the board through the packaged PDF and cached ZIP save paths.
  const contact = path.join(scratch, 'Review.pdf')
  await instance.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, contact)
  await page.click('nav [data-action=sequence]')
  await page.click('#cutExample')
  await page.click('#boardPDF')
  await expect
    .poll(
      () =>
        readFile(contact)
          .then(b => b.subarray(0, 5).toString())
          .catch(() => ''),
      { timeout: 20000 }
    )
    .toBe('%PDF-')
  const queued = path.join(scratch, 'Shots.zip')
  await instance.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, queued)
  await page.click('#cutQueue')
  await page.click('#queueStart')
  await expect(page.locator('#jobStatus')).toContainText('Ready · 120 rendered', { timeout: 100000 })
  await page.click('#queueSave')
  await expect(page.locator('#jobStatus')).toContainText('Saved ', { timeout: 30000 })
  const frames = await readFile(queued)
  assert.equal(frames.readUInt16LE(frames.length - 12), 120)
  assert.ok(frames.includes('shot-03/frame-0048.png'))
  await page.click('#queueClose')
  // Give one OS-chosen parent to the native incremental delivery writer.
  await instance.evaluate(({ dialog }, parent) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [parent] })
  }, scratch)
  await page.click('#boardOtio')
  for (const expected of ['3 written · 0 verified', '0 written · 3 verified']) {
    await page.click('#otioFolder')
    await expect(page.locator('#otioResult')).toContainText(expected, { timeout: 90000 })
  }
  const timeline = JSON.parse(await readFile(path.join(scratch, 'Celwick.otiod', 'content.otio'), 'utf8'))
  assert.equal(timeline.tracks.children[0].children.length, 3)
  assert.equal(timeline.metadata.celwick.delivery, '1.7')
  await page.click('#otioClose')
  await page.click('#boardClose')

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
  // Crash only this test's renderer and verify recovery from disk on reload.
  await page.waitForTimeout(900)
  await instance.evaluate(async ({ BrowserWindow }) => {
    const wc = BrowserWindow.getAllWindows()[0].webContents
    const recovered = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Automatic recovery timed out')), 20000)
      wc.once('did-finish-load', () => {
        clearTimeout(timer)
        resolve()
      })
    })
    wc.forcefullyCrashRenderer()
    await recovered
  })
  // Playwright closes its Page on a crash. Read the restarted window from Electron.
  await expect
    .poll(
      () =>
        instance.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(
            "[document.body.dataset.ready,document.querySelectorAll('#rows .layer').length,document.title.includes('*')]"
          )
        ),
      { timeout: 15000 }
    )
    .toEqual(['true', count + 1, true])
})
