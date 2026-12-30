import { chromium } from '@playwright/test'
import { once } from 'node:events'
import os from 'node:os'
import { mkdir, writeFile } from 'node:fs/promises'
process.env.PORT = '0'
const { server } = await import('./preview.js')
if (!server.listening) await once(server, 'listening')
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-precise-memory-info'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.waitForSelector('body[data-ready=true]')
  await page.click('[data-menu=File]')
  await page.click('#menu [data-action=ravine]')
  const report = await page.evaluate(async () => {
    const times = [],
      input = []
    const field = document.getElementById('frame')
    const tick = () => new Promise(r => requestAnimationFrame(r))
    const data = () => Math.round(((performance.memory?.usedJSHeapSize || 0) / 1048576) * 10) / 10
    const startMiB = data()
    const percentile = (list, q) =>
      Number(list.sort((a, b) => a - b)[Math.floor(q * (list.length - 1))].toFixed(2))
    // Capture frame selection through synchronous paint submission. The next
    // animation callback is tracked separately from handler latency.
    for (let i = 1; i <= 48; i++) {
      await tick()
      const start = performance.now()
      field.value = i
      field.dispatchEvent(new Event('change'))
      input.push(performance.now() - start)
    }
    const button = document.querySelector('#timeBar [data-action=play]')
    button.click()
    let previous = +field.value,
      last = performance.now(),
      peakMiB = data(),
      skipped = 0
    for (let i = 0; i < 72;) {
      await tick()
      const n = +field.value
      if (n === previous) continue
      const elapsed = (48 + n - previous) % 48
      skipped += elapsed - 1
      i += elapsed
      previous = n
      const now = performance.now()
      times.push(now - last)
      last = now
      peakMiB = Math.max(peakMiB, data())
    }
    button.click()
    return {
      scene: 'Across the Ravine',
      fps: 24,
      deviceScaleFactor: devicePixelRatio,
      seekMedianMs: percentile(input, 0.5),
      seekP95Ms: percentile(input, 0.95),
      presentedChanges: times.length,
      skipped,
      intervalMedianMs: percentile(times, 0.5),
      intervalP95Ms: percentile(times, 0.95),
      startMiB,
      peakMiB
    }
  })
  const result = {
    platform: os.platform(),
    release: os.release(),
    cpu: os.cpus()[0].model.trim(),
    ramGiB: Math.round(os.totalmem() / 1073741824),
    chrome: browser.version(),
    ...report
  }
  console.log(result)
  await mkdir('dist', { recursive: true })
  await writeFile('dist/profile.json', JSON.stringify(result, null, 2))
} finally {
  await browser?.close()
  server.close()
}
