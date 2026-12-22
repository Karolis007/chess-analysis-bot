import { NativeEngine, nativeEngine } from './nativeEngine.js'

// Starts engines one at a time from a shared memory copy. The copy is passed between
// workers, never duplicated, and dropped once no engine is waiting for it.
let queue = Promise.resolve()
let waiting = 0
let copy
let plain = false

const spawn = () => new Worker('/engineWorker.js#/fish.wasm')

function reply(worker, message, transfer = []) {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = ({ data }) => {
      port1.close()
      resolve(data)
    }
    worker.addEventListener('error', reject)
    worker.postMessage({ ...message, port: port2 }, [port2, ...transfer])
  })
}
async function prepare() {
  const worker = spawn()
  try {
    const made = await reply(worker, { prepare: true })
    if (!made) throw Error('Could not copy the engine memory')
    return made
  } finally {
    worker.terminate()
  }
}
// Shrinking the buffer frees its memory now; dropping it would wait for garbage collection.
function release() {
  copy?.buffer.transfer?.(0)
  copy = null
}
async function boot(worker, state) {
  if (state.closed) return
  try {
    if (!plain) copy ??= await prepare()
  } catch {
    plain = true
  }
  // Without a copy the engine loads the ordinary way, just with more memory.
  if (plain) return worker.postMessage({ plain })
  if (state.closed) return
  const sent = copy
  copy = null
  copy = await Promise.race([reply(worker, { copy: sent }, [sent.buffer]), state.gone])
}
function slim() {
  const worker = spawn()
  const state = { closed: false }
  state.gone = new Promise((resolve) => (state.close = resolve))
  const terminate = worker.terminate.bind(worker)
  worker.terminate = () => {
    state.closed = true
    state.close()
    terminate()
  }
  waiting++
  queue = queue
    .then(() => boot(worker, state))
    .catch(() => {})
    .then(() => {
      if (!--waiting) release()
    })
  return worker
}

export function openEngine(url) {
  if (url !== '/fish.js') return new Worker(url)
  return nativeEngine() ? new NativeEngine() : slim()
}
