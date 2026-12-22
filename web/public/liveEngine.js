import { candidates, parseInfo } from './engine.js'
import { openEngine } from './engineLoader.js'
import { analysisEngine, analysisLines, analysisTime } from './settings.js'

// One long-lived worker streams the analysis board's top lines, deepening as it thinks.
// A new position stops the running search; UCI needs its bestmove before the next go.
const cache = new Map()
// Early depths are noisy one-move guesses; keep the stored lines until the search is past them.
const shallowest = 12
// An idle engine still holds its whole network in memory, so let it go when nobody needs it.
const idle = 60000
let engine

// A stopped search can leave a lower rank with only its first move.
// Borrow the continuation the same move had at the deepest earlier depth.
function complete(batch, lines) {
  const depths = [...batch.values()].reverse()
  return lines.map((line) => {
    if (line.pv.length > 1) return line
    const earlier = depths.flat().find((other) => other?.pv[0] === line.pv[0] && other.pv.length > 1)
    return earlier ? { ...line, pv: earlier.pv } : line
  })
}

class Live {
  ready = false
  job = null
  queued = null
  constructor(url) {
    this.url = url
    this.worker = openEngine(url)
    this.worker.onmessage = ({ data }) => this.receive(data)
    this.worker.onerror = () => this.close()
    this.worker.postMessage('uci')
  }
  close() {
    clearTimeout(this.timer)
    this.worker.terminate()
    if (engine === this) engine = null
  }
  run(job) {
    clearTimeout(this.timer)
    if (this.job?.key === job.key && !this.job.stale) return this.adopt(job)
    if (this.job && !this.job.stale) {
      this.job.stale = true
      this.worker.postMessage('stop')
    }
    this.queued = job
    if (!this.job && this.ready) this.start()
  }
  // The same position asked again keeps searching and repaints what it already has.
  adopt(job) {
    this.job.update = job.update
    this.queued = null
    if (this.job.last) job.update(this.job.last, false)
  }
  halt() {
    this.queued = null
    if (this.job && !this.job.stale) {
      this.job.stale = true
      this.worker.postMessage('stop')
    }
  }
  start() {
    const job = (this.job = this.queued)
    this.queued = null
    job.batch = new Map()
    this.worker.postMessage('setoption name MultiPV value ' + job.count)
    this.worker.postMessage(job.position)
    this.worker.postMessage(job.time ? 'go movetime ' + job.time : 'go infinite')
  }
  receive(data) {
    if (data === 'uciok') return this.worker.postMessage('isready')
    if (data === 'readyok') {
      this.ready = true
      if (this.queued) this.start()
      else this.rest()
      return
    }
    const job = this.job
    if (!job) return
    if (data.startsWith('bestmove')) return this.finish(job)
    const line = parseInfo(data, job.sign)
    if (!line || job.stale) return
    if (!job.batch.has(line.depth)) job.batch.set(line.depth, [])
    const set = job.batch.get(line.depth)
    set[line.rank - 1] = line
    if (Object.keys(set).length === job.count && line.depth >= shallowest) this.emit(job)
  }
  emit(job) {
    const now = performance.now()
    if (now - (job.shown || 0) < 180) return
    job.shown = now
    job.last = complete(job.batch, candidates(job.batch, job.count))
    if (job.last.length) job.update(job.last, false)
  }
  finish(job) {
    this.job = null
    const lines = complete(job.batch, candidates(job.batch, job.count))
    if (!job.stale && lines.length) {
      cache.set(job.key, lines)
      if (cache.size > 400) cache.delete(cache.keys().next().value)
      job.update(lines, true)
    }
    if (this.queued) this.start()
    else this.rest()
  }
  rest() {
    this.timer = setTimeout(() => this.close(), idle)
  }
}

// request: { position, sign, count } where count is the number of legal moves available.
export function analyzeLive(request, update) {
  const { url } = analysisEngine()
  const time = analysisTime()
  const count = Math.min(request.count, analysisLines())
  if (!count) return stopLive()
  const key = [url, time, count, request.position].join('|')
  if (cache.has(key)) {
    stopLive()
    return update(cache.get(key), true)
  }
  if (engine?.url !== url) {
    engine?.close()
    engine = new Live(url)
  }
  engine.run({ key, time, count, position: request.position, sign: request.sign, update })
}
export function stopLive() {
  engine?.halt()
}
export function liveBusy() {
  return !!(engine?.queued || (engine?.job && !engine.job.stale))
}
