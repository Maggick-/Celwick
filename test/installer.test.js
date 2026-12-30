import { test } from 'node:test'
import assert from 'node:assert/strict'
import { installerPlan } from '../scripts/installer.js'

const win = { platform: 'win32', arch: 'x64', version: '1.0.0-rc.1' }
const mac = { platform: 'darwin', arch: 'arm64', version: '1.0.0-rc.1' }
test('installer plans isolate per-user Windows files and default to unsigned offline packaging', () => {
  const a = installerPlan(win)
  assert.deepEqual(a, installerPlan({ ...win, env: { CELWICK_WINDOWS_THUMBPRINT: 'unused' } }))
  assert.deepEqual(a.commands, [['ISCC.exe', 'Celwick-1.0.0-rc.1-win32-x64-Setup.iss']])
  assert.match(a.script, /PrivilegesRequired=lowest/)
  assert.match(a.script, /Celwick-win32-x64\\\*/)
  assert.doesNotMatch(a.script, /SignTool|\[Run\]|\[UninstallDelete\]/)
  assert.equal(a.output, 'Celwick-1.0.0-rc.1-win32-x64-Setup.exe')
  assert.throws(() => installerPlan({ ...win, version: '../other' }))
  assert.throws(() => installerPlan({ ...win, arch: 'arm64' }))
})
test('Windows signing requires a selected certificate and timestamp server, checks the input and output', () => {
  assert.throws(() => installerPlan({ ...win, sign: true }), /THUMBPRINT/)
  const env = {
    CELWICK_WINDOWS_THUMBPRINT: 'a'.repeat(40),
    CELWICK_TIMESTAMP_URL: 'https://example.org/timestamp'
  }
  const plan = installerPlan({ ...win, sign: true, env })
  assert.equal(plan.commands[0][1], 'verify')
  assert.match(plan.commands[1][1], /\/fd SHA256 .*\/td SHA256 \$f$/)
  assert.equal(plan.commands[2].at(-1), plan.output)
  assert.match(plan.script, /SignedUninstaller=yes/)
  assert.throws(() =>
    installerPlan({
      ...win,
      sign: true,
      env: { ...env, CELWICK_TIMESTAMP_URL: 'https://example.org/ Bad' }
    })
  )
})
test('native Mac plans distinguish architectures, signing and explicit notarization', () => {
  for (const [arch, cpu] of [
    ['arm64', 'arm64'],
    ['x64', 'x86_64']
  ]) {
    const a = installerPlan({ ...mac, arch })
    assert.equal(a.commands[0].at(-1), cpu)
    assert.equal(a.commands.length, 2)
    assert.equal(a.commands[1][0], '/usr/bin/pkgbuild')
    assert.ok(a.commands[1].includes('/Applications'))
    assert.equal(a.commands[1].at(-1), a.output)
  }
  const env = { CELWICK_MAC_INSTALLER: 'Developer ID Installer: Test', CELWICK_NOTARY_PROFILE: 'Test' }
  assert.throws(() => installerPlan({ ...mac, notarize: true, env }))
  assert.throws(() => installerPlan({ ...mac, sign: true }), /CELWICK_MAC_INSTALLER/)
  const check = installerPlan({ ...mac, sign: true, env })
  assert.equal(check.commands[1][0], '/usr/bin/codesign')
  assert.equal(check.commands.at(-1)[1], '--check-signature')
  const submit = installerPlan({ ...mac, sign: true, env, notarize: true })
  assert.deepEqual(
    submit.commands.slice(-3).map(a => a[2]),
    ['submit', 'staple', 'validate']
  )
})
