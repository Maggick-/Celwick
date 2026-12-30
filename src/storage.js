const db = new Promise((resolve, reject) => {
  const req = indexedDB.open('celwick-drafts', 1)
  req.onupgradeneeded = () => req.result.createObjectStore('recovery')
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})

export async function draft(text) {
  const conn = await db
  return new Promise((resolve, reject) => {
    const tx = conn.transaction('recovery', text === undefined ? 'readonly' : 'readwrite')
    const store = tx.objectStore('recovery')
    const request = text === undefined ? store.get('scene') : store.put(text, 'scene')
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

export async function saveFile({ name, data }) {
  if (window.celwick) return window.celwick.saveFile({ name, data })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data]))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  return true
}
