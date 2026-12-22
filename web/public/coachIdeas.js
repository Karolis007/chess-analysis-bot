import { Chess } from 'chess.js'
import { piece, value, targets, pinBehind, trapped, capturedSquare, recaptures } from './tactics.js'

const center = ['d4', 'e4', 'd5', 'e5']
const description = (p) => `the ${piece[p.type]} on ${p.square}`
export const side = (color) => (color === 'w' ? 'White' : 'Black')

// A queen behind a bishop or rook can reinforce an attack even though
// the intervening friendly piece blocks her direct line to the target.
function battery(m, board, hits) {
  if (m.piece !== 'q') return
  const pieces = board.board().flat().filter(Boolean)
  const allies = pieces.filter(
    (p) =>
      p.color === m.color &&
      'br'.includes(p.type) &&
      board.attackers(p.square, m.color).includes(m.to),
  )
  for (const ally of allies) {
    const clear = new Chess(m.after)
    clear.remove(ally.square)
    const goal = pieces.find(
      (p) =>
        p.color !== m.color &&
        board.attackers(p.square, m.color).includes(ally.square) &&
        !board.attackers(p.square, m.color).includes(m.to) &&
        clear.attackers(p.square, m.color).includes(m.to),
    )
    if (!goal) continue
    const extra = hits.length ? ` and attacks ${hits[0].square}` : ''
    return `backs up the ${piece[ally.type]}’s attack on ${goal.square}${extra}`
  }
}

// A target only matters when the attack can win something: the king, a piece
// worth more than the attacker, or an undefended piece that can't hit back.
export function real(m, board, hits) {
  return hits.filter((p) => {
    if (p.type === 'k' || value[p.type] > value[m.piece]) return true
    if (board.attackers(p.square, p.color).length) return false
    return !board.attackers(m.to, p.color).includes(p.square)
  })
}

// A pinned pawn only matters when the pin stops it from taking the pinning
// piece and nothing else can take it instead.
function pinMatters(board, from, target) {
  if (target.type !== 'p') return true
  const takers = board.attackers(from, target.color)
  return takers.includes(target.square) && takers.length === 1
}

export function threat(m, board = new Chess(m.after), hits = targets(m, board)) {
  const a = hits[0]
  if (!a) return
  const [x, y] = real(m, board, hits)
  if (y && value[y.type] >= 3) return `forks ${description(x)} and ${description(y)}`
  const behind = !board.isCheck() && pinBehind(board, m.to, a)
  if (behind && pinMatters(board, m.to, a))
    return `pins ${description(a)} to the ${piece[behind.type]}`
  if (a.type !== 'k' && value[a.type] > value[m.piece]) {
    if (trapped(board, a, m.to)) return `traps ${description(a)}`
    const action = m.captured
      ? `takes the ${piece[m.captured]} and attacks ${description(a)}`
      : `attacks ${description(a)} with a ${piece[m.piece]}`
    return action + pinnedGuard(board, a)
  }
}

// A piece that is pinned can't really defend: say so when it is the target's only guard.
function pinnedGuard(board, target) {
  const guards = board.attackers(target.square, target.color)
  if (guards.length !== 1) return ''
  const pin = pinned(board, guards[0])
  if (!pin) return ''
  const guard = board.get(guards[0])
  return `, and its only defender, the ${piece[guard.type]} on ${guards[0]}, is pinned to the ${piece[pin.type]} by the ${piece[board.get(pin.by).type]} on ${pin.by}`
}

export function pinned(board, square) {
  const own = board.get(square)
  const enemy = own.color === 'w' ? 'b' : 'w'
  const clear = new Chess(board.fen())
  clear.remove(square)
  for (const type of ['k', 'q']) {
    if (value[type] <= value[own.type]) continue
    for (const spot of board.findPiece({ type, color: own.color })) {
      const was = board.attackers(spot, enemy)
      const by = clear.attackers(spot, enemy).find((s) => !was.includes(s))
      if (by) return { type, by }
    }
  }
}

function castling(m, board) {
  const rook = (m.isKingsideCastle() ? 'f' : 'd') + m.to[1]
  const pawns = board
    .board()
    .flat()
    .filter((p) => p?.type === 'p' && p.square[0] === rook[0])
  const file = pawns.length ? rook : `the open ${rook[0]}-file`
  return `takes the king out of the center and brings the rook to ${file}`
}

function openingPawn(m, board) {
  const white = m.color === 'w'
  const file = m.to[0]
  const home = white ? '1' : '8'
  const own = (type, square) =>
    board.get(square)?.type === type && board.get(square).color === m.color
  const bishop = { d: 'c', e: 'f', b: 'c', g: 'f' }[file]
  if (bishop && own('b', bishop + home)) {
    const next = file + (white ? '5' : '4')
    const blocked = board.get(next)
    if (m.isBigPawn() && blocked?.type === 'p' && blocked.color !== m.color)
      return `stops the pawn on ${next} from advancing and frees the bishop on ${bishop + home}`
    const neighbor = center.find((s) => own('p', s) && board.attackers(s, m.color).includes(m.to))
    if (neighbor) return `supports the pawn on ${neighbor} and frees the bishop on ${bishop + home}`
    const claim = center.includes(m.to) ? 'claims space in the center and ' : ''
    if (file === 'e' && own('q', 'd' + home))
      return `${claim}opens lines for both the queen and the bishop on ${bishop + home}`
    return `${claim}opens a diagonal for the bishop on ${bishop + home}`
  }
  const next = white ? '4' : '5'
  if (
    file === 'c' &&
    !m.isBigPawn() &&
    own('p', 'd' + m.from[1]) &&
    !board.get('d' + m.to[1]) &&
    !board.get('d' + next)
  )
    return `prepares d${next}, so the d-pawn will have support when it advances into the center`
  if (file === 'c' && m.isBigPawn()) return `puts pressure on d${white ? '5' : '4'} from the flank`
  const covered = board
    .moves({ piece: 'n', verbose: true })
    .filter((n) => board.attackers(n.to, m.color).includes(m.to))
  const squares = [...new Set(covered.map((n) => n.to))]
  if (squares.length)
    return `covers ${squares.join(' and ')}, limiting ${side(board.turn())}’s knight moves`
}

function pawnPlan(m, board) {
  const white = m.color === 'w'
  const rank = m.to[1]
  if (rank === (white ? '7' : '2'))
    return `puts the pawn one step from promotion on ${m.to[0] + (white ? '8' : '1')}`
  if (m.from[1] === (white ? '2' : '7')) return openingPawn(m, board)
  const forward = white ? '6' : '3'
  const knight = board.get('g' + (white ? '8' : '1'))
  if (
    m.to === (white ? 'e5' : 'e4') &&
    knight?.type === 'n' &&
    knight.color !== m.color &&
    !board.get('f' + forward)
  )
    return `gains space and controls f${forward}, a natural square for ${side(knight.color)}’s knight`
}

function development(m, board, hits) {
  if (
    !'bn'.includes(m.piece) ||
    m.from[1] !== (m.color === 'w' ? '1' : '8') ||
    m.to[1] === m.from[1]
  )
    return
  const start = `develops the ${piece[m.piece]}`
  const [target] = real(m, board, hits)
  if (target) return `${start} and attacks ${description(target)}`
  const squares = center.filter((s) => board.attackers(s, m.color).includes(m.to))
  if (squares.length) return `${start} and covers ${squares.join(' and ')}`
  return `${start} off the back rank`
}

function defense(m, board) {
  const enemy = board.turn()
  const before = new Chess(m.before)
  if (before.isAttacked(m.from, enemy) && !board.isAttacked(m.to, enemy))
    return `moves the ${piece[m.piece]} out of attack`
  const protects = board
    .board()
    .flat()
    .filter(
      (p) =>
        p &&
        p.color === m.color &&
        p.type !== 'k' &&
        board.isAttacked(p.square, enemy) &&
        board.attackers(p.square, m.color).includes(m.to) &&
        !before.attackers(p.square, m.color).includes(m.from),
    )
  protects.sort((a, b) => value[b.type] - value[a.type])
  if (protects.length) return `adds a defender to ${description(protects[0])}`
}

function quiet(m, board, hits) {
  const safe = defense(m, board)
  if (safe) return safe
  if (m.piece === 'p' && hits.length) return `challenges ${description(hits[0])}`
  if (m.piece === 'p' && center.includes(m.to)) {
    const next = Number(m.to[1]) + (m.color === 'w' ? 1 : -1)
    return `gains space in the center and covers ${m.to[0] === 'd' ? 'e' : 'd'}${next}`
  }
  const [target] = real(m, board, hits)
  if (target) return `attacks ${description(target)}`
  if (
    m.piece === 'r' &&
    m.from[0] !== m.to[0] &&
    !board
      .board()
      .flat()
      .some((p) => p?.type === 'p' && p.square[0] === m.to[0])
  )
    return `puts the rook on the open ${m.to[0]}-file`
  if (m.piece === 'k' && center.includes(m.to)) return 'brings the king into the center'
}

function block(m) {
  const before = new Chess(m.before)
  if (!before.isCheck() || m.piece === 'k') return
  const king = before.findPiece({ type: 'k', color: m.color })[0]
  const from = before.attackers(king, m.color === 'w' ? 'b' : 'w')[0]
  return `blocks the check from the ${piece[before.get(from).type]} on ${from}`
}

function capture(m, board, previous, hits) {
  const back = recaptures(previous, m)
  const action = `${back ? 'recaptures' : 'takes'} the ${piece[m.captured]}`
  const [target] = real(m, board, hits)
  if (!board.isCheck() && target) return `${action} and attacks ${description(target)}`
  if (m.piece === 'p' && !board.isCheck()) {
    const behind = board
      .attackers(m.from, m.color)
      .find((s) => s[0] === m.from[0] && 'rq'.includes(board.get(s).type))
    if (behind)
      return `${action} and clears the way for the ${piece[board.get(behind).type]} on ${behind}`
  }
  return `${action} on ${m.to}${board.isCheck() ? ' with check' : ''}`
}

export function idea(m, previous) {
  const board = new Chess(m.after)
  if (m.san.endsWith('#')) return 'delivers checkmate'
  if (m.isKingsideCastle() || m.isQueensideCastle()) return castling(m, board)
  if (m.promotion)
    return `promotes the pawn to a ${piece[m.promotion]}${board.isCheck() ? ' with check' : ''}`
  if (m.isEnPassant()) return `takes the pawn on ${capturedSquare(m)} en passant`
  const hits = targets(m, board)
  const tactic = threat(m, board, hits)
  if (tactic) return tactic
  if (m.captured) return capture(m, board, previous, hits)
  if (board.isCheck()) {
    const king = board.findPiece({ color: board.turn(), type: 'k' })[0]
    const attackers = board.attackers(king, m.color)
    if (attackers.length > 1) return 'gives double check, so the king has to move'
    if (attackers[0] !== m.to)
      return `uncovers a check from the ${piece[board.get(attackers[0]).type]} on ${attackers[0]}`
    return `checks the king on ${king}`
  }
  if (m.piece === 'p' && !hits.length) {
    const plan = pawnPlan(m, board)
    if (plan) return plan
  }
  if (m.piece === 'k' && new Chess(m.before).isCheck()) return 'steps out of check'
  return block(m) || battery(m, board, hits) || development(m, board, hits) || quiet(m, board, hits)
}
