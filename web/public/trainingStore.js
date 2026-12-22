let pending
function open() {
  return (pending ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('tempo-training', 1)
    req.onupgradeneeded = () => {
      for (const name of ['games', 'attempts', 'preferences']) {
        req.result
          .createObjectStore(name, { keyPath: ['user', 'id'] })
          .createIndex('account', 'user')
      }
    }
    req.onblocked = () => reject(Error('Storage unavailable'))
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  }))
}
async function access(name, mode, run) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode)
    const request = run(tx.objectStore(name))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}
export const save = (name, user, record) =>
  access(name, 'readwrite', (s) => s.put({ ...record, user }))
export const read = (name, user, id) => access(name, 'readonly', (s) => s.get([user, id]))
export const records = (name, user) =>
  access(name, 'readonly', (s) => s.index('account').getAll(user))
