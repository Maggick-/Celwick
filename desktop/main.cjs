const { app, BrowserWindow, Menu, dialog, ipcMain, screen, session } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const { begin, publishFile } = require('./output.cjs')

const source = path.join(__dirname, '..', 'src')
const entry = path.join(source, 'index.html')
const entryURL = pathToFileURL(entry).href
const mac = process.platform === 'darwin'
const projects = ['celwick', 'json']
const formats = new Map([
  ['otio', 'OpenTimelineIO timeline'],
  ['wav', 'WAV audio stem'],
  ['otioz', 'OpenTimelineIO archive'],
  ['pdf', 'PDF contact sheet'],
  ['celboard', 'Celwick sequence'],
  ['ora', 'OpenRaster frame'],
  ['celwick', 'Celwick project'],
  ['json', 'JSON project'],
  ['png', 'PNG image'],
  ['webm', 'WebM video'],
  ['zip', 'ZIP archive']
])
const extension = file => path.extname(file).slice(1).toLowerCase()
const limit = ext => (projects.includes(ext) ? 32 : 128) * 1024 * 1024

function caller(event) {
  const win = BrowserWindow.fromWebContents(event.sender)
  const frame = event.senderFrame
  if (!win || !frame || frame !== win.webContents.mainFrame || frame.url !== entryURL) {
    throw new Error('Unexpected editor window.')
  }
  return win
}

ipcMain.handle('project:open', async event => {
  const { canceled, filePaths } = await dialog.showOpenDialog(caller(event), {
    title: 'Open project',
    filters: [{ name: 'Celwick project', extensions: projects }],
    properties: ['openFile']
  })
  if (canceled) return null
  const file = filePaths[0]
  if (!projects.includes(extension(file))) throw new Error('Choose a .celwick or .json file.')
  const handle = await fs.open(file, 'r')
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size > limit('celwick')) {
      throw new Error('Choose a project file up to 32 MiB.')
    }
    return { name: path.basename(file), text: await handle.readFile('utf8') }
  } finally {
    await handle.close()
  }
})

// Write beside the destination so a failed write leaves the original intact.
async function replaceFile(file, data) {
  const temp = path.join(path.dirname(file), '.celwick-' + randomUUID() + '.tmp')
  const handle = await fs.open(temp, 'wx', 0o600)
  try {
    try {
      await handle.writeFile(data)
      await handle.sync()
    } finally {
      await handle.close()
    }
    await publishFile(temp, file)
  } catch (error) {
    await fs.unlink(temp).catch(() => {})
    throw error
  }
}

ipcMain.handle('file:save', async (event, { name, data }) => {
  const win = caller(event)
  if (typeof name !== 'string' || !formats.has(extension(name)) || !(data instanceof Uint8Array)) {
    throw new Error('Unsupported export format.')
  }
  const ext = extension(name)
  if (data.byteLength > limit(ext)) throw new Error('File exceeds the size limit for .' + ext)
  const result = await dialog.showSaveDialog(win, {
    title: projects.includes(ext) ? 'Save project' : 'Export',
    defaultPath: name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_'),
    filters: [{ name: formats.get(ext), extensions: [ext] }],
    properties: ['createDirectory', 'showOverwriteConfirmation']
  })
  if (result.canceled) return false
  // Never change the path after the OS has confirmed the overwrite.
  if (extension(result.filePath) !== ext) throw new Error('Save with the extension .' + ext)
  await replaceFile(result.filePath, data)
  return true
})

// The renderer only receives a session token. An OS file picker is required
// for every new destination and only the owning editor can write to it.
const writers = new Map()
const deliveries = new Map()
const folders = require('./delivery.cjs')
ipcMain.handle('folder:delivery', async (event, message) => {
  const win = caller(event),
    id = win.id
  if (message.op === 'choose') {
    const result = await dialog.showOpenDialog(win, {
      title: 'Create or update Celwick.otiod in this folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled) return null
    const folder = await folders.begin(result.filePaths[0])
    if (win.isDestroyed()) return null
    deliveries.set(id, folder)
    return { token: folder.token, entries: folder.entries }
  }
  const folder = deliveries.get(id)
  if (!folder || folder.token !== message.token) throw Error('Unknown delivery session.')
  if (message.op === 'close') {
    deliveries.delete(id)
    return
  }
  return folders.deliver(folder, message, replaceFile)
})
function discard(id) {
  deliveries.delete(id)
  const writer = writers.get(id)
  writers.delete(id)
  return writer?.output?.cancel().catch(err => console.error('Export cleanup failed', err.message))
}
ipcMain.handle('zip:start', async (event, name) => {
  const win = caller(event),
    id = win.id
  if (typeof name !== 'string' || extension(name) !== 'zip' || writers.has(id))
    throw Error('Invalid or busy archive export.')
  const writer = { token: randomUUID() }
  writers.set(id, writer)
  try {
    const result = await dialog.showSaveDialog(win, {
      title: 'Export PNG sequence',
      defaultPath: path.basename(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_'),
      filters: [{ name: 'PNG sequence', extensions: ['zip'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation']
    })
    if (result.canceled) {
      writers.delete(id)
      return null
    }
    if (extension(result.filePath) !== 'zip') throw Error('Save with the extension .zip')
    writer.output = await begin(result.filePath)
    if (writers.get(id) !== writer) {
      await writer.output.cancel()
      return null
    }
    return writer.token
  } catch (err) {
    writers.delete(id)
    throw err
  }
})
ipcMain.handle('zip:write', async (event, token, chunk) => {
  const writer = writers.get(caller(event).id)
  if (!writer?.output || writer.token !== token) throw Error('Unknown archive.')
  return writer.output.append(chunk)
})
ipcMain.handle('zip:end', async (event, token, save) => {
  const id = caller(event).id,
    writer = writers.get(id)
  if (!writer?.output || writer.token !== token) throw Error('Unknown archive.')
  writers.delete(id)
  if (save === true) await writer.output.commit()
  else await writer.output.cancel()
})

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    width: Math.min(width, 1500),
    height: Math.min(height, 960),
    minWidth: Math.min(width, 1024),
    minHeight: Math.min(height, 700),
    title: 'Celwick',
    backgroundColor: '#191a1e',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false
    }
  })
  const windowId = win.id
  win.on('closed', () => discard(windowId))
  let lastRestart = 0
  win.webContents.on('render-process-gone', (_event, details) => {
    discard(windowId)
    if (win.isDestroyed() || details.reason === 'clean-exit') return
    if (Date.now() - lastRestart < 30000) {
      dialog.showErrorBox('Editor stopped twice', 'Relaunch Celwick to recover the last local snapshot.')
      return
    }
    lastRestart = Date.now()
    win.loadFile(entry).catch(() => {})
  })
  win.webContents.on('did-start-navigation', (_e, _url, inPlace, main) => {
    if (main && !inPlace) discard(windowId)
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-frame-navigate', event => event.preventDefault())
  win.webContents.on('will-prevent-unload', event => {
    const discard = dialog.showMessageBoxSync(win, {
      type: 'warning',
      message: 'Close without saving your changes?',
      buttons: ['Keep editing', 'Discard changes'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
    // This cancels the renderer's veto, allowing the close.
    if (discard === 1) event.preventDefault()
  })
  win.once('ready-to-show', () => win.show())
  win.loadFile(entry)
}

app.whenReady().then(() => {
  const localFiles = pathToFileURL(source + path.sep).href
  const current = session.defaultSession
  current.setPermissionRequestHandler((_sender, _permission, respond) => respond(false))
  current.setPermissionCheckHandler(() => false)
  current.webRequest.onBeforeRequest(({ url }, respond) => {
    const allowed = url.startsWith(localFiles) || url.startsWith('data:') || url.startsWith('blob:')
    respond({ cancel: !allowed })
  })
  Menu.setApplicationMenu(
    mac ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null
  )
  createWindow()
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (!mac) app.quit()
})
