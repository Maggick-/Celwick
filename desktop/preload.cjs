const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('celwick', {
  openProject: () => ipcRenderer.invoke('project:open'),
  saveFile: ({ name, data }) => ipcRenderer.invoke('file:save', { name, data })
})
