import { Chess, DEFAULT_POSITION } from 'chess.js'
import lines from './openings.js'
import { offered, recaptures, targets, value } from './tactics.js'

const book = new Set()
for (const line of lines) {
  let prefix = ''
  for (const san of line.split(' ')) {
    prefix = (prefix + ' ' + san).trim()
    book.add(prefix)
  }
}
function threats(move) {
  const board = new Chess(move.after)
  const hits = targets(move, board)
  return { sacrifice: offered(move, board), fork: value[hits[1]?.type] >= 3 }
}
export function annotate(positions, game = {}) {
  let prefix = positions[0].fen === DEFAULT_POSITION ? '' : null
  for (const [i, pos] of positions.entries()) {
    if (!i) continue
    const { move } = pos
    if (prefix !== null) {
      prefix = (prefix + ' ' + move.san).trim()
      if (!book.has(prefix)) prefix = null
    }
    pos.features = moveFeatures(move, positions[i - 1].move, game)
    pos.features.book = prefix !== null
  }
  return positions
}
export function moveFeatures(move, previous, game) {
  const recapture = recaptures(previous, move)
  const retreat = (Number(move.to[1]) - Number(move.from[1])) * (move.color === 'w' ? 1 : -1) < 0
  const rating = (move.color === 'w' ? game.white : game.black)?.rating
  return { ...threats(move), recapture, retreat, rating, takesPiece: value[move.captured] >= 3 }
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
