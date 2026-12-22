import { archiveEntry, period, inRange } from './trainingHistory.js'
import { TrainingSearch, scanGame } from './trainingSearch.js'
import { save, read, records } from './trainingStore.js'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
// Increment when the skill rules or search profile change.
const version = 1
const storageWarning =
  'Could not save training in this browser. Check available storage and reload.'
const stopped = Symbol('stopped')

export class TrainingQueue {
  games = new Map()
  completed = new Map()
  attempts = []
  skipped = 0
  range = { index: 0 }
  engine = new TrainingSearch()
  failed = new Set()
  loading = true
  requested = false
  constructor(user, view) {
    this.user = user
    this.view = view
    this.ready = this.restore().catch(() => this.failStorage())
  }
  async restore() {
    const [games, attempts, prefs] = await Promise.all([
      records('games', this.user),
      records('attempts', this.user),
      read('preferences', this.user, 'range'),
    ])
    for (const g of games) if (g.version === version) this.completed.set(g.id, g)
    this.attempts = attempts
    if (prefs) this.range = prefs.range
    this.view()
  }
  failStorage() {
    this.error = storageWarning
    this.engine.stop()
    this.view()
  }
  saveRange(range) {
    this.range = range
    save('preferences', this.user, { id: 'range', range }).catch(() => this.failStorage())
    this.view()
  }
  record(attempt) {
    const record = { ...attempt, id: crypto.randomUUID(), time: Date.now() }
    this.attempts.push(record)
    save('attempts', this.user, record).catch(() => this.failStorage())
  }
  add(batch) {
    for (const raw of batch) {
      const item = archiveEntry(raw, this.user)
      if (item) this.games.set(item.id, item)
      else this.skipped++
    }
    this.view()
    if (this.requested) this.start()
  }
  finish(message) {
    this.loading = false
    this.archiveError = message
    this.view()
  }
  dispose() {
    this.closed = true
    this.engine.stop()
  }
  begin() {
    if (this.closed || this.error || this.running) return
    this.requested = true
    this.failed.clear()
    this.view()
    this.start()
  }
  next() {
    const range = period(this.range)
    let older
    for (const game of this.games.values()) {
      if (this.completed.has(game.id) || this.failed.has(game.id)) continue
      if (inRange(game, range)) return game
      older ??= game
    }
    return older
  }
  async start() {
    if (!this.requested || this.running || this.closed) return
    this.running = true
    await this.ready
    try {
      while (!this.closed && !this.error && this.next()) {
        const scan = () => this.one()
        if (navigator.locks) await navigator.locks.request('tempo-training-' + this.user, scan)
        else await scan()
      }
    } catch {
      this.failStorage()
    } finally {
      this.running = false
      this.engine.stop()
      this.view()
    }
  }
  async checkpoint() {
    while (this.busy?.() && !this.closed && !this.error) {
      if (!this.waiting) {
        this.waiting = true
        this.view()
      }
      await wait(400)
    }
    if (this.closed || this.error) throw stopped
    if (this.waiting) {
      this.waiting = false
      this.view()
    }
  }
  async one() {
    if (this.closed) return
    const entry = this.next()
    if (!entry) return
    const existing = await read('games', this.user, entry.id)
    if (this.closed) return
    if (existing?.version === version) this.completed.set(entry.id, existing)
    else await this.analyze(entry)
    this.view()
  }
  async analyze(entry) {
    let events
    try {
      events = await scanGame(entry, this.engine, () => this.checkpoint())
    } catch (e) {
      if (!this.closed && e !== stopped) this.failed.add(entry.id)
      return
    }
    if (this.closed) return
    const { game, ...meta } = entry
    const record = { ...meta, events, version }
    await save('games', this.user, record)
    this.completed.set(entry.id, record)
  }
}
