import { Chess } from 'chess.js'

export const piece = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }
export const capturedSquare = (m) => (m.isEnPassant() ? m.to[0] + m.from[1] : m.to)
export const recaptures = (move, reply) =>
  !!(move?.captured && reply?.captured && capturedSquare(reply) === move.to)

export function targets(m, board) {
  // attackers() includes pinned pieces. Don't call it a fork unless the
  // moving piece could actually capture both targets if given the turn.
  const pieces = board
    .board()
    .flat()
    .filter((p) => p && p.color !== m.color)
  const hits = pieces.filter((p) => board.attackers(p.square, m.color).includes(m.to))
  if (!hits.length) return []
  const [layout, , rights] = m.after.split(' ')
  const next = new Chess(`${layout} ${m.color} ${rights} - 0 1`)
  const legal = next.moves({ square: m.to, verbose: true })
  return hits
    .filter((p) => p.type === 'k' || legal.some((c) => c.to === p.square))
    .sort((a, b) => value[b.type] - value[a.type])
}

// The caller supplies an attacked piece. Only removing that piece may open the ray.
export function pinBehind(board, from, target) {
  const attacker = board.get(from)
  if (!'brq'.includes(attacker.type) || target.type === 'k') return
  const clear = new Chess(board.fen())
  clear.remove(target.square)
  for (const type of ['k', 'q']) {
    if (value[type] <= value[target.type]) continue
    const behind = board.findPiece({ color: target.color, type })
    const square = behind.find(
      (s) =>
        !board.attackers(s, attacker.color).includes(from) &&
        clear.attackers(s, attacker.color).includes(from),
    )
    if (square) return { square, type }
  }
}

export function capturesAt(board, square) {
  return board
    .attackers(square, board.turn())
    .flatMap((from) => board.moves({ square: from, verbose: true }).filter((m) => m.to === square))
}

const taken = (m) => (value[m.captured] || 0) + (m.promotion ? value[m.promotion] - 1 : 0)

// Either side can stop exchanging. If the sequence exceeds our lookahead,
// leave the result unknown rather than declaring that a piece is trapped.
function exchangeGain(board, square, remaining) {
  const captures = capturesAt(board, square)
  if (!remaining && captures.length) return null
  let gain = 0
  for (const move of captures) {
    const reply = exchangeGain(new Chess(move.after), square, remaining - 1)
    if (reply == null) return null
    gain = Math.max(gain, taken(move) - reply)
  }
  return gain
}

function safe(move) {
  const cost = exchangeGain(new Chess(move.after), move.to, 4)
  return cost == null || taken(move) >= cost
}

export function offered(move, board) {
  if (!'nbrq'.includes(move.piece) || move.san.endsWith('#')) return false
  if (value[move.piece] - taken(move) < 2) return false
  const gain = exchangeGain(board, move.to, 4)
  return gain != null && gain - taken(move) >= 2
}

export function trapped(board, target, attacker) {
  if (board.isCheck()) return false
  const escapes = board.moves({ square: target.square, verbose: true })
  if (escapes.some(safe)) return false
  const defense = capturesAt(board, attacker)
  if (board.fen().split(' ')[3] !== '-') {
    const pawnMoves = board.moves({ piece: 'p', verbose: true })
    defense.push(...pawnMoves.filter((m) => m.isEnPassant() && capturedSquare(m) === attacker))
  }
  return !defense.some((m) => m.from !== target.square && safe(m))
}
