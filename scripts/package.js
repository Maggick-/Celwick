import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { packager } from '@electron/packager'
import { Resvg } from '@resvg/resvg-js'
import checksums from 'electron/checksums.json' with { type: 'json' }

const dir = path.resolve(import.meta.dirname, '..')
const version = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8')).version
const out = path.join(dir, 'dist', version)
const arch = process.argv[2] || process.arch
if (!['x64', 'arm64'].includes(arch)) throw new Error('Choose x64 or arm64.')
await mkdir(out, { recursive: true })

const mark = await readFile(path.join(dir, 'src', 'mark.svg'))
const png = width => new Resvg(mark, { fitTo: { mode: 'width', value: width } }).render().asPng()

async function macIcon() {
  const iconset = path.join(out, 'Celwick.iconset')
  const icon = path.join(out, 'Celwick.icns')
  await mkdir(iconset, { recursive: true })
  for (const size of [16, 32, 128, 256, 512]) {
    const base = path.join(iconset, 'icon_' + size + 'x' + size)
    await writeFile(base + '.png', png(size))
    await writeFile(base + '@2x.png', png(size * 2))
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', icon])
  return icon
}

async function windowsIcon() {
  // ICO directory followed by the PNG payload of each size.
  const sizes = [16, 24, 32, 48, 64, 128, 256]
  const images = sizes.map(png)
  const directory = Buffer.alloc(6 + 16 * sizes.length)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(sizes.length, 4)
  let offset = directory.length
  sizes.forEach((size, i) => {
    const entry = 6 + i * 16
    directory[entry] = directory[entry + 1] = size === 256 ? 0 : size
    directory.writeUInt16LE(1, entry + 4)
    directory.writeUInt16LE(32, entry + 6)
    directory.writeUInt32LE(images[i].length, entry + 8)
    directory.writeUInt32LE(offset, entry + 12)
    offset += images[i].length
  })
  const icon = path.join(out, 'Celwick.ico')
  await writeFile(icon, Buffer.concat([directory, ...images]))
  return icon
}

const paths = await packager({
  name: 'Celwick',
  appVersion: version.split('-')[0],
  buildVersion: version.split('-')[0],
  dir,
  out,
  arch,
  platform: process.platform,
  download: { checksums },
  icon:
    process.platform === 'darwin'
      ? await macIcon()
      : process.platform === 'win32'
        ? await windowsIcon()
        : undefined,
  appBundleId: 'org.celwick.editor',
  appCategoryType: 'public.app-category.graphics-design',
  asar: true,
  overwrite: true,
  // The editor has no runtime npm dependencies. Ship just its files.
  prune: false,
  ignore: /^\/(?!(?:src|desktop)(?:\/|$)|package\.json$|LICENSE$)/
})
if (paths.length !== 1) throw new Error('No desktop build was produced.')
console.log(paths[0])
