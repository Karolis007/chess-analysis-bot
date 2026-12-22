import { Search, positionCommand, reconcile } from './engine.js'
import { assessment } from './stats.js'
import { reviewEngine, reviewLimit, reviewProfile } from './settings.js'

const quick = 'go depth 9 nodes 12000'
// Cache key for a finished review. The defaults keep the key earlier reviews were saved under.
export const reviewSettings = () => reviewEngine().name + ' MultiPV 3 ' + reviewProfile()

// Prioritize both sides of a swing so a move and its reply are checked together.
export function criticalOrder(positions, results, indices) {
  const weights = positions.map(() => 0)
  for (let i = 1; i < positions.length; i++) {
    const grade = assessment(positions, results, i)
    const tactical = positions[i].features?.sacrifice || results[i][0].mate != null
    const weight = 100 - grade.accuracy + (grade.key ? 30 : 0) + (tactical ? 20 : 0)
    weights[i] = Math.max(weights[i], weight)
    weights[i - 1] = Math.max(weights[i - 1], weight)
  }
  return [...indices].sort((a, b) => weights[b] - weights[a])
}
// Each worker is a single-threaded engine, so spread the review across the spare cores.
// Every copy holds its own network, about 230 MB, so stop at three.
function workerCount() {
  const cores = navigator.hardwareConcurrency || 2
  const memory = navigator.deviceMemory || 4
  if (memory < 4 || cores < 4) return 1
  return Math.min(cores - 2, 3)
}
export function terminalLine(pos) {
  return pos.terminal === 'checkmate'
    ? { cp: -pos.sign * 100000, mate: 0, terminal: true }
    : { cp: 0, mate: null, terminal: true }
}
export function run(positions, events) {
  return new Review(positions, events)
}
class Review {
  workers = []
  raw = []
  preview = true
  constructor(positions, events) {
    this.positions = positions
    this.events = events
    this.focus = events.focus
    this.indices = []
    this.url = reviewEngine().url
    positions.forEach((pos, i) => {
      if (pos.count) this.indices.push(i)
      else this.raw[i] = [terminalLine(pos)]
    })
    this.limit = Math.min(workerCount(), this.indices.length)
    this.full = reviewLimit()
    this.begin(this.indices)
  }
  prioritize(i) {
    this.focus = i
  }
  stop() {
    this.stopped = true
    this.workers.forEach((worker) => worker.stop())
  }
  begin(order) {
    this.pending = new Set(order)
    this.left = order.length
    // Start every engine for the quick pass, so they share one memory copy while loading.
    while (this.workers.length < this.limit) {
      const worker = new Search(() => this.fail(), 3, this.url)
      this.workers.push(worker)
    }
    for (const worker of this.workers) this.next(worker)
  }
  fail() {
    if (this.stopped) return
    this.stop()
    this.events.error()
  }
  next(worker) {
    if (this.stopped || !this.pending.size) return
    const { focus, pending, positions } = this
    const i = [focus - 1, focus].find((i) => pending.has(i)) ?? pending.values().next().value
    pending.delete(i)
    const { count, sign } = positions[i]
    const request = {
      count,
      sign,
      position: positionCommand(positions, i),
      limit: this.preview ? quick : this.full,
    }
    worker.search(request, (lines) => this.finish(worker, i, lines))
  }
  finish(worker, i, lines) {
    if (this.stopped) return
    this.raw[i] = lines
    // Rebuild mate propagation from raw lines. Never carry a provisional mate into the final pass.
    const results = this.raw.slice()
    for (let j = results.length - 1; j > 0; j--) reconcile(this.positions, results, j)
    let first = i
    while (first > 0 && results[first - 1] !== this.previous?.[first - 1]) first--
    this.previous = results
    this.left--
    const phase = this.preview ? 'quick' : 'deep'
    this.events.update(results, i, first, { left: this.left, phase, total: this.indices.length })
    if (this.left) return this.next(worker)
    if (!this.preview) return this.stop()
    this.preview = false
    this.begin(criticalOrder(this.positions, results, this.indices))
  }
}
