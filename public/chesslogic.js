import { Chess } from './chess.js'
import { score } from './engine.js'

export function parse(pgn) {
  const game = new Chess()
  game.loadPgn(pgn)
  const moves = game.history({ verbose: true })
  if (!moves.length) throw Error('No moves available.')
  return [null, ...moves].map((move) => {
    const fen = move?.after || moves[0].before
    const b = new Chess(fen),
      sign = b.turn() === 'w' ? 1 : -1
    const terminal = b.isCheckmate() ? { cp: -sign * 100000, mate: 0 } : { cp: 0 }
    return { fen, sign, move, count: Math.min(3, b.moves().length), terminal }
  })
}
export function variation(position, line) {
  const b = new Chess(position.fen)
  return line.pv.slice(0, 6).map((uci) => b.move(uci))
}
const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }
function idea(m) {
  if (m.san.endsWith('#')) return 'delivers checkmate'
  if (m.isKingsideCastle() || m.isQueensideCastle())
    return 'gets the king off the center files and activates a rook'
  if (m.promotion) return 'promotes the pawn to a ' + names[m.promotion]
  const check = m.san.endsWith('+')
  if (m.captured)
    return (
      'takes the ' +
      names[m.captured] +
      ' on ' +
      (m.isEnPassant() ? m.to[0] + m.from[1] : m.to) +
      (check ? ' with check' : '')
    )
  if (check) return 'gives check and forces a response'
  return positionalIdea(m)
}
function positionalIdea(m) {
  const b = new Chess(m.after)
  const targets = b
    .board()
    .flat()
    .filter((p) => p && p.color !== m.color && b.attackers(p.square, m.color).includes(m.to))
  targets.sort((a, b) => values[b.type] - values[a.type])
  if (targets.length >= 2 && values[targets[1].type] >= 3)
    return (
      'forks the ' +
      names[targets[0].type] +
      ' on ' +
      targets[0].square +
      ' and the ' +
      names[targets[1].type] +
      ' on ' +
      targets[1].square
    )
  if (targets.length) return 'attacks the ' + names[targets[0].type] + ' on ' + targets[0].square
  const center = ['e4', 'e5', 'd4', 'd5'].filter((s) => b.attackers(s, m.color).includes(m.to))
  if (center.length) return 'helps control ' + center.join(' and ')
  if ('bn'.includes(m.piece) && m.from[1] === (m.color === 'w' ? '1' : '8'))
    return 'develops the ' + names[m.piece] + ' off the back rank'
  return 'moves the ' + names[m.piece] + ' from ' + m.from + ' to ' + m.to
}
function comparisonReason(move, reply, top) {
  if (reply.captured && reply.to === move.to && !move.captured)
    return 'The ' + names[move.piece] + ' can be taken immediately with ' + reply.san + '.'
  if (reply.captured && values[reply.captured] > values[move.captured || 'p'])
    return 'This lets ' + reply.san + ' take your ' + names[reply.captured] + ' on ' + reply.to + '.'
  if (top[0].san.endsWith('#')) return 'There was an immediate checkmate.'
  return 'The reply ' + reply.san + ' ' + idea(reply) + '.'
}
export function coach({ move, label, top, after, evaluation }) {
  if (!move) return 'White moves first. Select an engine line to explore the opening.'
  const start = move.san + ' ' + idea(move) + '.'
  if (move.san.endsWith('#')) return start + ' The king has no legal escape.'
  if (!after.length) return start + ' The position is stalemate.'
  if (evaluation.mate) {
    const wins = Math.sign(evaluation.cp) === (move.color === 'w' ? 1 : -1)
    const path = after.map((m) => m.san).join(' ')
    const plan = wins ? 'The attack forces mate' : 'This allows mate'
    const option =
      top[0].lan === move.lan ? '' : ' Try ' + top[0].san + ' instead. It ' + idea(top[0]) + '.'
    return start + ' ' + plan + ' in ' + Math.abs(evaluation.mate) + ' (' + path + ').' + option
  }
  if (top[0].lan === move.lan)
    return (
      start +
      ' Against ' +
      after[0].san +
      (after[1] ? ', ' + after[1].san + ' ' + idea(after[1]) + '.' : ', the engine favors this line.')
    )
  const reply = after[0]
  const comparison =
    top[0].san +
    ' ' +
    idea(top[0]) +
    (top[1] && top[2] ? '. After ' + top[1].san + ', ' + top[2].san + ' ' + idea(top[2]) : '') +
    '.'
  return (
    start +
    ' ' +
    comparisonReason(move, reply, top) +
    ' ' +
    (label === 'Excellent' || label === 'Good' || label === 'Book' || label === 'Tricky'
      ? 'Another option is ' + top[0].san + '. It ' + idea(top[0]) + '.'
      : 'Instead, ' + comparison)
  )
}
export function describeLine(pos, line) {
  const moves = variation(pos, line)
  return { moves, score: score(line), san: moves.map((m) => m.san) }
}
