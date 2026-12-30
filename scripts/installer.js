// Build from the previously packaged native desktop directory. The command
// never installs anything or looks for private certificates automatically.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { access, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(import.meta.dirname, '..')

function requireOption(ok, message) {
  if (!ok) throw Error(message)
}
function inno(version, source, base, sign) {
  return [
    '[Setup]',
    'AppId=org.celwick.editor',
    'AppName=Celwick',
    'AppVersion=' + version,
    'AppPublisher=Celwick contributors',
    'AppPublisherURL=https://github.com/Maggick-/Celwick',
    'DefaultDirName={localappdata}\\Programs\\Celwick',
    'PrivilegesRequired=lowest',
    'ArchitecturesAllowed=x64compatible',
    'ArchitecturesInstallIn64BitMode=x64compatible',
    'DisableProgramGroupPage=yes',
    'UninstallDisplayIcon={app}\\Celwick.exe',
    'WizardStyle=modern',
    'Compression=lzma2/fast',
    'SolidCompression=yes',
    'SetupIconFile=Celwick.ico',
    'OutputDir=.',
    'OutputBaseFilename=' + base,
    ...(sign ? ['SignTool=CelwickSign', 'SignedUninstaller=yes'] : []),
    '',
    '[Files]',
    'Source: "' + source + '\\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs',
    'Source: "..\\..\\LICENSE"; DestDir: "{app}"; DestName: "Celwick-LICENSE.txt"; Flags: ignoreversion',
    '',
    '[Icons]',
    'Name: "{userprograms}\\Celwick"; Filename: "{app}\\Celwick.exe"; WorkingDir: "{app}"',
    ''
  ].join('\r\n')
}

export function installerPlan({ platform, arch, version, sign = false, notarize = false, env = {} }) {
  requireOption(
    /^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?$/.test(version),
    'Invalid package version.'
  )
  requireOption(!notarize || (sign && platform === 'darwin'), 'Notarization requires --sign on macOS.')
  const source = 'Celwick-' + platform + '-' + arch
  const base = 'Celwick-' + version + '-' + platform + '-' + arch + '-Setup'
  if (platform === 'win32') {
    requireOption(arch === 'x64', 'The Windows installer targets x64.')
    const spec = base + '.iss'
    const output = base + '.exe'
    const app = source + '\\Celwick.exe'
    const inputs = [app, source + '\\resources\\app.asar', 'Celwick.ico']
    const verify = file => ['signtool.exe', 'verify', '/pa', '/all', file]
    const args = []
    if (sign) {
      const id = env.CELWICK_WINDOWS_THUMBPRINT
      requireOption(
        /^[0-9a-f]{40}$/i.test(id),
        'Set CELWICK_WINDOWS_THUMBPRINT to a certificate in the current-user store.'
      )
      // Use an explicit publisher and timestamp authority. No certificate
      // files, passwords, or signing configuration in the generated source.
      const tsa = env.CELWICK_TIMESTAMP_URL
      requireOption(
        /^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9_./-]*)?$/i.test(tsa),
        'Set CELWICK_TIMESTAMP_URL to an HTTPS timestamp endpoint.'
      )
      args.push('/SCelwickSign=signtool.exe sign /sha1 ' + id + ' /fd SHA256 /tr ' + tsa + ' /td SHA256 $f')
    }
    return {
      inputs,
      output,
      spec,
      script: inno(version, source, base, sign),
      commands: [
        ...(sign ? [verify(app)] : []),
        [env.ISCC || 'ISCC.exe', ...args, spec],
        ...(sign ? [verify(output)] : [])
      ]
    }
  }
  requireOption(
    platform === 'darwin' && ['arm64', 'x64'].includes(arch),
    'Use Windows x64 or a Mac build host.'
  )
  const app = source + '/Celwick.app'
  const output = base + '.pkg'
  const inputs = [app + '/Contents/MacOS/Celwick', app + '/Contents/Resources/app.asar']
  const commands = [['/usr/bin/lipo', inputs[0], '-verify_arch', arch === 'x64' ? 'x86_64' : 'arm64']]
  const args = [
    '/usr/bin/pkgbuild',
    '--component',
    app,
    '--install-location',
    '/Applications',
    '--identifier',
    'org.celwick.editor',
    '--version',
    version
  ]
  if (sign) {
    const identity = env.CELWICK_MAC_INSTALLER
    requireOption(
      identity?.startsWith('Developer ID Installer: '),
      'Set CELWICK_MAC_INSTALLER to a Developer ID Installer identity.'
    )
    commands.push([
      '/usr/bin/codesign',
      '--verify',
      '--deep',
      '--strict',
      '-R=anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists and certificate leaf[field.1.2.840.113635.100.6.1.13] exists',
      app
    ])
    args.push('--sign', identity, '--timestamp')
  }
  commands.push([...args, output])
  if (sign) commands.push(['/usr/sbin/pkgutil', '--check-signature', output])
  if (notarize) {
    const profile = env.CELWICK_NOTARY_PROFILE
    requireOption(
      typeof profile === 'string' && !!profile.trim(),
      'Set CELWICK_NOTARY_PROFILE to a notarytool keychain profile.'
    )
    commands.push(
      ['/usr/bin/xcrun', 'notarytool', 'submit', output, '--keychain-profile', profile, '--wait'],
      ['/usr/bin/xcrun', 'stapler', 'staple', output],
      ['/usr/bin/xcrun', 'stapler', 'validate', output]
    )
  }
  return { inputs, output, commands }
}

async function run(args) {
  const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  const out = path.join(root, 'dist', version)
  const arch = args.find(a => !a.startsWith('--')) || process.arch
  requireOption(
    args.every(a => [arch, '--sign', '--plan', '--notarize'].includes(a)),
    'Usage: node scripts/installer.js [x64|arm64] [--plan] [--sign] [--notarize]'
  )
  const plan = installerPlan({
    platform: process.platform,
    arch,
    version,
    sign: args.includes('--sign'),
    notarize: args.includes('--notarize'),
    env: process.env
  })
  for (const input of plan.inputs) {
    await access(path.join(out, input)).catch(() => {
      throw Error('Missing ' + input + '. Run npm run package -- ' + arch + ' first.')
    })
  }
  if (plan.spec) await writeFile(path.join(out, plan.spec), plan.script)
  if (args.includes('--plan')) {
    console.log(
      'Packaged files found. Planned tools: ' + plan.commands.map(c => path.basename(c[0])).join(', ')
    )
    console.log('Target: ' + plan.output)
    if (plan.spec) console.log(path.join(out, plan.spec))
    return
  }
  for (const [command, ...argv] of plan.commands) {
    let executable = command
    if (command === 'ISCC.exe' && !process.env.ISCC) {
      const location = path.join(
        process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
        'Inno Setup 6',
        'ISCC.exe'
      )
      if (existsSync(location)) executable = location
    }
    try {
      execFileSync(executable, argv, { cwd: out, stdio: 'inherit', windowsHide: true })
    } catch (e) {
      if (e.code === 'ENOENT' && command === 'ISCC.exe')
        throw Error('Install Inno Setup 6.3 or later, or set ISCC to its compiler path.')
      throw e
    }
  }
  const output = path.join(out, plan.output)
  const hash = createHash('sha256')
    .update(await readFile(output))
    .digest('hex')
  await writeFile(output + '.sha256', hash + '  ' + plan.output + '\n')
  console.log(output)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
