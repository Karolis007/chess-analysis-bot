// Chess.com games saved on this device, one record per month, so opening Tempo shows them
// straight away and only asks Chess.com for what is new.
let pending
function open() {
  return (pending ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('tempo-archive', 1)
    request.onupgradeneeded = () =>
      request.result
        .createObjectStore('months', { keyPath: ['user', 'month'] })
        .createIndex('account', 'user')
    request.onsuccess = () => resolve(request.result)
    request.onerror = request.onblocked = () => reject(request.error)
  }))
}
async function access(mode, run) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('months', mode)
    const request = run(tx.objectStore('months'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

/** Saved months for an account, newest first. Empty when storage is unavailable. */
export async function savedMonths(user) {
  const months = await access('readonly', (s) => s.index('account').getAll(user)).catch(() => [])
  return months.sort((a, b) => b.month.localeCompare(a.month))
}
export function saveMonth(user, month, games) {
  return access('readwrite', (s) => s.put({ user, month, games, saved: Date.now() })).catch(() =>
    console.warn('Tempo could not save these games on this device.'),
  )
}
/** A month can still gain games until it is over everywhere, so allow a day past its end. */
export function settled({ month, saved }) {
  const [year, number] = month.split('/').map(Number)
  return saved > Date.UTC(year, number, 2)
}
