import { positionCommand } from './engine.js'

// Bump when the result format changes. Ratings and other metadata are
// applied separately when the studio rebuilds grades from the engine lines.
export function reviewKey(positions, settings) {
  return [
    'v1',
    settings,
    positionCommand(positions, positions.length - 1),
    positions.at(-1).terminal,
  ].join('|')
}

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('tempo-reviews', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('reviews')
    request.onsuccess = () => resolve(request.result)
    request.onerror = request.onblocked = reject
  })
}

async function access(key, data) {
  const db = await database()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('reviews', data ? 'readwrite' : 'readonly')
      const store = tx.objectStore('reviews')
      const request = data ? store.put(data, key) : store.get(key)
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

let latest
export async function loadReview(key, positions) {
  if (latest?.key === key) return latest.data
  const data = await access(key).catch(() => null)
  if (!Array.isArray(data) || data.length !== positions.length) return
  const valid = positions.every(({ count }, i) => {
    const lines = data[i]
    return (
      Array.isArray(lines) &&
      lines.length &&
      lines.every(
        (line) =>
          Number.isFinite(line?.cp) &&
          (count ? Array.isArray(line.pv) && line.pv.length : line.terminal),
      )
    )
  })
  if (valid) return data
}

export function saveReview(key, data) {
  latest = { key, data }
  access(key, data).catch(() =>
    console.warn('Tempo could not save this review in browser storage.'),
  )
}

// Accuracy per finished review, keyed by game URL, for the games list.
// v2: earlier entries held chess.com's archived scores rather than Tempo's own.
// v3: accuracy now leaves out book moves and uses the neutral win-chance curve.
// v4: moves in decided games are also charged for the evaluation they give away.
// v5: one disastrous move no longer sinks the whole score, and ordinary errors cost slightly more.
const ACCURACY_KEY = 'tempo.accuracy.v5'
export function accuracyStore() {
  try {
    return JSON.parse(localStorage.getItem(ACCURACY_KEY)) || {}
  } catch {
    return {}
  }
}
export function savedAccuracy(url) {
  const value = url && accuracyStore()[url]
  return Array.isArray(value) && value.length === 2 ? value : null
}
export function saveAccuracy(url, texts) {
  if (!url || texts.some((t) => !/\d/.test(t))) return
  const store = accuracyStore()
  store[url] = texts
  try {
    localStorage.setItem(ACCURACY_KEY, JSON.stringify(store))
  } catch {}
}
