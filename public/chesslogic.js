import { Chess } from 'chess.js'
import { score } from './engine.js'
import { moveTimes } from './moveTimes.js'

export function parse(pgn) {
  const game = new Chess()
  game.loadPgn(pgn)
  const moves = game.history({ verbose: true })
  if (!moves.length) throw Error('No moves available.')
  const end = ending(game)
  const times = moveTimes(pgn, moves.length)
  return [null, ...moves].map((move, i) => {
    const fen = move?.after || moves[0].before
    const sign = fen.split(' ')[1] === 'w' ? 1 : -1
    const terminal = i === moves.length ? end : null
    const count = terminal ? 0 : Math.min(3, new Chess(fen).moves().length)
    return { fen, sign, move, count, terminal, spent: i ? times?.[i - 1] : null }
  })
}
function ending(game) {
  if (game.isCheckmate()) return 'checkmate'
  if (game.isStalemate()) return 'stalemate'
  if (game.isInsufficientMaterial()) return 'insufficient material'
  if (game.getHeaders().Result !== '1/2-1/2') return null
  if (game.isThreefoldRepetition()) return 'threefold repetition'
  if (game.isDrawByFiftyMoves()) return 'fifty-move rule'
  return null
}
export function variation(position, line, limit = 6) {
  const b = new Chess(position.fen)
  return line.pv.slice(0, limit).map((uci) => b.move(uci))
}
export { coach } from './coach.js'
export function describeLine(pos, line) {
  const moves = variation(pos, line)
  const full = () => variation(pos, line, line.pv.length)
  return { moves, full, evaluation: line, score: score(line), san: moves.map((m) => m.san) }
}
