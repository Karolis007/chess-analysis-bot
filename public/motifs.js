import { Chess, DEFAULT_POSITION } from './chess.js'
import lines from './openings.js'

const book = new Set()
for (const line of lines) {
  let prefix = ''
  for (const san of line.split(' ')) {
    prefix = (prefix + ' ' + san).trim()
    book.add(prefix)
  }
}
const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }
function offered(move, board) {
  if (!'nbrq'.includes(move.piece) || move.san.endsWith('#')) return false
  const cost = values[move.piece] - (values[move.captured] || 0)
  if (cost < 2) return false
  const defended = board.isAttacked(move.to, move.color)
  return board
    .moves({ verbose: true })
    .some((reply) => reply.to === move.to && (!defended || cost - values[reply.piece] >= 2))
}
function fork(move, board) {
  return (
    board
      .board()
      .flat()
      .filter(
        (p) =>
          p &&
          p.color !== move.color &&
          values[p.type] >= 3 &&
          board.attackers(p.square, move.color).includes(move.to),
      ).length >= 2
  )
}
function threats(move) {
  const board = new Chess(move.after)
  return { sacrifice: offered(move, board), fork: fork(move, board) }
}
export function annotate(positions) {
  let prefix = positions[0].fen === DEFAULT_POSITION ? '' : null
  for (const [i, pos] of positions.entries()) {
    if (!i) continue
    const { move } = pos
    if (prefix !== null) {
      prefix = (prefix + ' ' + move.san).trim()
      if (!book.has(prefix)) prefix = null
    }
    const recapture = move.captured && positions[i - 1].move?.to === move.to
    const retreat = (Number(move.to[1]) - Number(move.from[1])) * (move.color === 'w' ? 1 : -1) < 0
    pos.features = { ...threats(move), book: prefix !== null, recapture, retreat }
  }
  return positions
}
export function prepare(pos, lines) {
  const { move, features } = pos
  if (!features || !lines) return
  const best = lines[0].pv[0]
  if (features.best === best) return
  features.best = best
  if (!features.sacrifice && !features.fork) return
  const alternative = threats(new Chess(move.before).move(best))
  features.distinct =
    (features.sacrifice && !alternative.sacrifice) || (features.fork && !alternative.fork)
}
