// Stable order and timestamps for a repeatable archive of a given app tree.
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
const root = path.join(import.meta.dirname, '..')
const { version } = JSON.parse(await readFile(path.join(root, 'package.json')))
execFileSync(
  process.env.PYTHON || 'python',
  [
    '-c',
    `
from pathlib import Path
import hashlib, shutil, zipfile, sys
app=Path('Celwick-win32-x64')
assert (app/'Celwick.exe').is_file() and (app/'resources/app.asar').is_file()
files=sorted(x for x in app.rglob('*') if x.is_file())
out=Path('Celwick-'+sys.argv[1]+'-win32-x64.zip')
with zipfile.ZipFile(out,'w') as archive:
    for file in files:
        assert not file.is_symlink()
        info=zipfile.ZipInfo(file.as_posix(),(2000,1,1,0,0,0))
        info.create_system=0
        info.compress_type=zipfile.ZIP_DEFLATED
        with file.open('rb') as source, archive.open(info,'w') as target:
            shutil.copyfileobj(source,target)
with zipfile.ZipFile(out) as archive:
    assert archive.testzip() is None and len(files)==len(archive.namelist())
    assert archive.read((app/'resources/app.asar').as_posix())==(app/'resources/app.asar').read_bytes()
print(out,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())
`,
    version
  ],
  { cwd: path.join(root, 'dist', version), stdio: 'inherit', windowsHide: true }
)
