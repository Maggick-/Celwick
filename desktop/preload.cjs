const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('celwick', {
  startZip: name => ipcRenderer.invoke('zip:start', name),
  writeZip: (token, bytes) => ipcRenderer.invoke('zip:write', token, bytes),
  endZip: (token, save) => ipcRenderer.invoke('zip:end', token, save),
  openProject: () => ipcRenderer.invoke('project:open'),
  saveFile: ({ name, data }) => ipcRenderer.invoke('file:save', { name, data })
})
