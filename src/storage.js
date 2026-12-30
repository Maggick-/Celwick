const db = new Promise((resolve, reject) => {
  const req = indexedDB.open('celwick-drafts', 1)
  req.onupgradeneeded = () => req.result.createObjectStore('recovery')
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})

export async function draft(text, key = 'scene') {
  const conn = await db
  return new Promise((resolve, reject) => {
    const tx = conn.transaction('recovery', text === undefined ? 'readonly' : 'readwrite')
    const store = tx.objectStore('recovery')
    const request = text === undefined ? store.get(key) : store.put(text, key)
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

// Keep one recoverable draft per editing session and cap history across shots.
// Older editors can still find the most recent record under the scene key.
export async function snapshot(record) {
  const conn = await db
  return new Promise((resolve, reject) => {
    const tx = conn.transaction('recovery', 'readwrite')
    const store = tx.objectStore('recovery')
    store.put(record, 'scene')
    const req = store.get('recent')
    req.onsuccess = () => {
      const next = [
        { id: record.id, name: record.name, when: Date.now(), frame: record.frame },
        ...(req.result || []).filter(r => r.id !== record.id)
      ]
      store.put(record, 'shot:' + record.id)
      for (const old of next.splice(10)) store.delete('shot:' + old.id)
      store.put(next, 'recent')
    }
    tx.oncomplete = () => resolve()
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
