// The Windows desktop app runs the real Stockfish program instead of the browser build.
// This gives it the parts of a Worker that Tempo uses, so the rest of the code can't tell.
let engines = 0

export const nativeEngine = () => !!window.__TAURI__ && navigator.userAgent.includes('Windows')

export class NativeEngine {
  id = ++engines
  constructor() {
    const { Channel } = window.__TAURI__.core
    const lines = new Channel()
    lines.onmessage = (line) => {
      if (this.closed) return
      if (line === null) this.fail(Error('Stockfish closed'))
      else this.onmessage?.({ data: line })
    }
    this.queue = this.call('engine_start', { lines })
  }
  call(name, options) {
    return window.__TAURI__.core.invoke(name, { id: this.id, ...options })
  }
  fail(error) {
    if (this.closed) return
    this.terminate()
    this.onerror?.(error)
  }
  // Commands travel separately and could overtake each other, so wait for each one.
  postMessage(command) {
    this.queue = this.queue.then(() => !this.closed && this.call('engine_send', { command }))
    this.queue.catch((error) => this.fail(error))
  }
  terminate() {
    this.closed = true
    const stop = () => this.call('engine_stop')
    this.queue.then(stop, stop)
  }
}
