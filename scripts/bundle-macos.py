"""Assemble unsigned previews without extracting macOS symlinks on Windows."""
import copy
import hashlib
import json
import plistlib
import stat
import struct
import sys
import zipfile
from pathlib import Path

VERSION = json.loads(Path('package.json').read_text())['version']
OUT = Path('dist') / VERSION
SUMS = json.loads(Path('node_modules/electron/checksums.json').read_text())
PAYLOAD = (OUT / 'Celwick-win32-x64/resources/app.asar').read_bytes()


def block(name, content):
    return name.encode('ascii') + struct.pack('>I', len(content) + 8) + content


def app_icon():
    entries = [
        ('icp4', 16), ('icp5', 32), ('icp6', 64), ('ic07', 128), ('ic08', 256),
        ('ic09', 512), ('ic10', 1024), ('ic11', 32), ('ic12', 64), ('ic13', 256), ('ic14', 512)
    ]
    return block('icns', b''.join(block(code, (OUT / f'icon{size}.png').read_bytes())
                                  for code, size in entries))


def metadata(data):
    info = plistlib.loads(data)
    app = info['CFBundleName'].replace('Electron', 'Celwick')
    identifier = 'org.celwick.editor'
    if app != 'Celwick':
        identifier += '.helper'
    else:
        info.update(CFBundleIconFile='Celwick.icns',
                    LSApplicationCategoryType='public.app-category.graphics-design')
    info.update(CFBundleDisplayName=app, CFBundleName=app, CFBundleExecutable=app,
                CFBundleShortVersionString=VERSION.split('-')[0], CFBundleVersion=VERSION.split('-')[0],
                CFBundleIdentifier=identifier)
    return plistlib.dumps(info)


def check_archive(archive, arch, link_count):
    if archive.testzip() or len(set(archive.namelist())) != len(archive.namelist()):
        raise ValueError('Archive corruption or duplicate file')
    if sum(stat.S_ISLNK(i.external_attr >> 16) for i in archive.infolist()) != link_count or not link_count:
        raise ValueError('Framework symlinks missing')
    if archive.read('Celwick.app/Contents/Resources/app.asar') != PAYLOAD:
        raise ValueError('Application bundle mismatch')
    plists = [name for name in archive.namelist() if name.endswith('.app/Contents/Info.plist')]
    if len(plists) != 5:
        raise ValueError('Unexpected app and helper count')
    for name in plists:
        info = plistlib.loads(archive.read(name))
        exe = name.rsplit('/', 1)[0] + '/MacOS/' + info['CFBundleExecutable']
        cpu = struct.unpack('<I', archive.read(exe)[4:8])[0]
        if not (archive.getinfo(exe).external_attr >> 16) & 0o111:
            raise ValueError('Executable permission missing')
        if cpu != {'arm64': 0x100000c, 'x64': 0x1000007}[arch]:
            raise ValueError('Wrong architecture')


def package(arch, source):
    if SUMS[source.name] != hashlib.sha256(source.read_bytes()).hexdigest():
        raise ValueError('Electron distribution failed verification')
    out = OUT / f'Celwick-{VERSION}-darwin-{arch}.zip'
    links = 0
    with zipfile.ZipFile(source) as src, zipfile.ZipFile(out, 'w') as archive:
        for item in src.infolist():
            entry = copy.copy(item)
            links += stat.S_ISLNK(entry.external_attr >> 16)
            name = item.filename.replace('Electron.app/', 'Celwick.app/')
            name = name.replace('/MacOS/Electron', '/MacOS/Celwick').replace('Electron Helper', 'Celwick Helper')
            data = src.read(item)
            if name.endswith('.app/Contents/Info.plist'):
                data = metadata(data)
            elif name.endswith('/Resources/default_app.asar'):
                name = name.replace('default_app.asar', 'app.asar')
                data = PAYLOAD
            elif name.endswith('/Resources/electron.icns'):
                name = name.replace('electron.icns', 'Celwick.icns')
                data = app_icon()
            entry.filename = name
            archive.writestr(entry, data, compresslevel=3)
    with zipfile.ZipFile(out) as archive:
        check_archive(archive, arch, links)
    print(out, out.stat().st_size, hashlib.sha256(out.read_bytes()).hexdigest())


if __name__ == '__main__':
    package('arm64', Path(sys.argv[1]))
    package('x64', Path(sys.argv[2]))
