// Cross-assemble experimental Mac archives on a Windows build machine.
// Use the normal native package command on macOS for release candidates.
import { downloadArtifact } from '@electron/get'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile, access } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'
import checksums from 'electron/checksums.json' with { type: 'json' }
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const out = path.join(root, 'dist', pkg.version)
await access(path.join(out, 'Celwick-win32-x64/resources/app.asar'))
const mark = await readFile(path.join(root, 'src/mark.svg'))
for (const width of [16, 32, 64, 128, 256, 512, 1024]) {
  const png = new Resvg(mark, { fitTo: { mode: 'width', value: width } }).render().asPng()
  await writeFile(path.join(out, 'icon' + width + '.png'), png)
}
const archives = await Promise.all(
  ['arm64', 'x64'].map(arch =>
    downloadArtifact({
      platform: 'darwin',
      version: pkg.devDependencies.electron,
      arch,
      artifactName: 'electron',
      checksums
    })
  )
)
execFileSync(process.env.PYTHON || 'python3', [path.join(root, 'scripts/bundle-macos.py'), ...archives], {
  cwd: root,
  stdio: 'inherit'
})
