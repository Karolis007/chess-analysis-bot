export function parseInfo(msg, sign) {
  const m = msg.match(/depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+) .*?pv (.+)/)
  if (!m) return
  const [, depth, rank, type, value, pv] = m
  const mate = type === 'mate' ? Number(value) * sign : null
  return {
    depth: +depth,
    rank: +rank,
    cp: mate ? Math.sign(mate) * (100000 - Math.abs(mate)) : Number(value) * sign,
    mate,
    pv: pv.trim().split(' '),
  }
}
export function score(line) {
  if (!line) return '…'
  if (line.mate != null) return (line.cp < 0 ? '−' : '') + 'M' + Math.abs(line.mate)
  return (line.cp > 0 ? '+' : '') + (line.cp / 100).toFixed(2)
}
// A short forced mate in the resulting position is stronger evidence than
// a shallow root estimate. Count the extra move only for the mating side.
export function reconcile(positions, results, index) {
  const reply = results[index]?.[0],
    move = positions[index]?.move,
    lines = results[index - 1]
  if (!move || !lines || reply?.mate == null || Math.abs(reply.mate) > 3) return false
  const sign = Math.sign(reply.cp)
  const mover = move.color === 'w' ? 1 : -1
  const distance = Math.abs(reply.mate) + (sign === mover ? 1 : 0)
  const corrected = {
    mate: sign * distance,
    cp: sign * (100000 - distance),
    pv: [move.lan, ...(reply.pv || [])],
  }
  const others = lines.filter((line) => line.pv[0] !== move.lan)
  results[index - 1] = [...others, corrected].sort((a, b) => mover * (b.cp - a.cp)).slice(0, 3)
  return true
}
// Stockfish can update one rank before the other ranks at a given depth.
// Use the deepest full set without duplicate moves or missing ranks.
export function candidates(batch, count) {
  const sets = [...batch.values()].filter((lines) => Object.keys(lines).length === lines.length)
  const unique = sets.filter((lines) => new Set(lines.map((line) => line.pv[0])).size === lines.length)
  return (unique.findLast((lines) => lines.length === count) || unique.at(-1) || []).slice()
}
export function run(positions, events) {
  return new Analysis(positions, events)
}
class Analysis {
  worker = new Worker('/fish.js')
  results = []
  constructor(positions, events) {
    this.positions = positions
    this.events = events
    this.focus = events.focus
    this.pending = new Set(positions.keys())
    this.worker.onmessage = ({ data }) => this.receive(data)
    this.worker.onerror = () => this.fail()
    this.guard()
    this.send('uci')
  }
  prioritize(index) {
    this.focus = index
  }
  send(command) {
    this.worker.postMessage(command)
  }
  guard() {
    clearTimeout(this.timeout)
    this.timeout = setTimeout(() => this.fail(), 30000)
  }
  stop() {
    clearTimeout(this.timeout)
    this.worker.terminate()
  }
  fail() {
    this.stop()
    this.events.error()
  }
  next() {
    if (!this.pending.size) return this.stop()
    const { focus, pending } = this
    this.index = [focus - 1, focus].find((i) => pending.has(i)) ?? pending.values().next().value
    pending.delete(this.index)
    this.batch = new Map()
    this.guard()
    const position = this.positions[this.index]
    if (!position.count) return this.finish()
    this.send('position fen ' + position.fen)
    this.send('go depth 16 nodes 125000')
  }
  finish() {
    const { positions, index, batch, results } = this
    const pos = positions[index]
    results[index] = candidates(batch, pos.count)
    if (!results[index].length && pos.count) return this.fail()
    if (!pos.count) results[index] = [pos.terminal]
    if (results[index + 1]) reconcile(positions, results, index + 1)
    let start = index
    while (reconcile(positions, results, start)) start--
    this.events.update(results, index, this.pending.size, start)
    this.next()
  }
  receive(data) {
    if (data === 'uciok') {
      this.send('setoption name MultiPV value 3')
      this.send('isready')
      return
    }
    if (data === 'readyok') return this.next()
    if (data.startsWith('bestmove')) return this.finish()
    if (!this.batch) return
    const line = parseInfo(data, this.positions[this.index].sign)
    if (!line) return
    if (!this.batch.has(line.depth)) this.batch.set(line.depth, [])
    this.batch.get(line.depth)[line.rank - 1] = line
  }
}
