import { Chess } from 'chess.js'
import { describeLine } from './chesslogic.js'
import { Search, positionCommand } from './engine.js'

const extras = new WeakMap()
let timer, worker

export function cancelExtra() {
  clearTimeout(timer)
  worker?.stop()
  worker = null
}

// Preserve the three graded candidates. Search only the remaining legal moves.
export function extraLine(positions, index, lines, ready) {
  const pos = positions[index]
  if (lines.length !== 3) return
  if (extras.has(pos)) return ready(extras.get(pos))
  const ranked = new Set(lines.map((line) => line.moves[0].lan))
  const remaining = new Chess(pos.fen)
    .moves({ verbose: true })
    .map((m) => m.lan)
    .filter((lan) => !ranked.has(lan))
  if (!remaining.length) return
  timer = setTimeout(() => {
    worker = new Search(cancelExtra, 1)
    const request = {
      count: 1,
      sign: pos.sign,
      position: positionCommand(positions, index),
      limit: 'go depth 15 nodes 300000 searchmoves ' + remaining.join(' '),
    }
    worker.search(request, ([result]) => {
      cancelExtra()
      const extra = describeLine(pos, result)
      extras.set(pos, extra)
      ready(extra)
    })
  }, 220)
}
