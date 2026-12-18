import { Chess } from 'chess.js'
import { idea, side, threat } from './coachIdeas.js'
import { piece, value, capturedSquare, recaptures } from './tactics.js'

const mistakes = new Set(['Blunder', 'Mistake', 'Inaccuracy', 'Miss'])
const sign = (m) => (m.color === 'w' ? 1 : -1)

function checkmate(m, board) {
  const king = board.findPiece({ type: 'k', color: board.turn() })[0]
  const checkers = board.attackers(king, m.color)
  if (checkers.length > 1) return 'The king has no escape from the double check, so it’s checkmate.'
  const checker = checkers[0]
  const guard = board.attackers(checker, m.color)[0]
  const name = piece[board.get(checker).type]
  if (guard) {
    const defender = piece[board.get(guard).type]
    return `The ${defender} on ${guard} protects the ${name} on ${checker} to secure checkmate.`
  }
  return `The ${name} on ${checker} delivers checkmate by leaving the king no escape.`
}

function ending(m, reason) {
  const board = new Chess(m.after)
  if (m.san.endsWith('#')) return checkmate(m, board)
  if (reason === 'stalemate' || board.isStalemate())
    return `Stalemate occurs because ${side(board.turn())} has no legal move and isn’t in check.`
  if (reason === 'insufficient material' || board.isInsufficientMaterial())
    return 'Neither side has enough material to deliver checkmate.'
  if (reason === 'threefold repetition')
    return 'The third occurrence of this position allows a draw by repetition.'
  if (reason === 'fifty-move rule')
    return 'The game is drawn after 50 moves by each side without a capture or pawn move.'
}

function matingAttack(move, evaluation, reply) {
  const distance = Math.abs(evaluation.mate)
  const enemy = side(move.color === 'w' ? 'b' : 'w')
  if (sign(move) * evaluation.cp < 0)
    return `This move allows ${enemy} to force mate in ${distance}.`
  if (reply && new Chess(move.after).moves().length === 1) {
    const offer =
      reply.captured &&
      capturedSquare(reply) === move.to &&
      value[reply.captured] > (value[move.captured] || 0)
    if (offer)
      return `The ${piece[reply.captured]} sacrifice forces a capture and sets up mate in ${distance}.`
    return `This move leaves ${enemy} just one reply and forces mate in ${distance}.`
  }
  return `This move gives ${side(move.color)} a forced mate in ${distance}.`
}

function consequence(move, [reply, follow]) {
  if (!reply) return
  const tactic = reply.captured && !reply.promotion ? threat(reply) : idea(reply)
  if (tactic) return `This lets ${side(reply.color)} play ${reply.san}, which ${tactic}.`
  if (!reply.captured) return
  if (recaptures(move, reply) && value[move.captured] === value[reply.captured]) return
  if (recaptures(reply, follow)) {
    if (value[reply.captured] <= value[follow.captured]) return
    return `This lets ${side(reply.color)} trade a ${piece[follow.captured]} for a ${piece[reply.captured]}.`
  }
  return `This leaves the ${piece[reply.captured]} on ${capturedSquare(reply)} open to capture.`
}

function missed(best) {
  const tactic = threat(best)
  if (tactic?.startsWith('forks ')) return 'This misses a chance to fork ' + tactic.slice(6) + '.'
  if (tactic?.startsWith('pins ')) return 'This misses a chance to pin ' + tactic.slice(5) + '.'
  if (tactic?.startsWith('traps ')) return 'This misses a chance to trap ' + tactic.slice(6) + '.'
  if (best.captured)
    return `This misses a chance to take the ${piece[best.captured]} on ${capturedSquare(best)}.`
  return 'This misses a chance to turn the opponent’s mistake into a winning advantage.'
}

function problem({ move, label, best, evaluation }, top, after) {
  if (label === 'Miss' && top) return missed(top)
  const danger = consequence(move, after)
  if (danger) return danger
  if (best && evaluation?.cp != null) {
    const before = sign(move) * best.cp
    const now = sign(move) * evaluation.cp
    if (before > 100 && now <= 50)
      return 'This gives up a clear advantage and brings the opponent back into the game.'
    if (before >= -50 && now < -100)
      return 'This gives the opponent a clear advantage in a close position.'
    if (now < -100) return 'This makes an already difficult position harder to defend.'
  }
  return 'This gives the opponent more chances to improve their position.'
}

function explain(move, previous, after, label) {
  const [reply, follow] = after
  if (recaptures(move, reply) && recaptures(reply, follow) && reply.piece === reply.captured)
    return `${move.san} takes the ${piece[move.captured]} and allows a trade of ${piece[reply.piece]}s.`
  if (recaptures(move, reply) && !move.promotion && !move.isEnPassant()) {
    if (move.piece === move.captured)
      return `${move.san} offers an even exchange of ${piece[move.piece]}s.`
    if (value[move.piece] < value[move.captured])
      return `${move.san} wins material even after a recapture.`
  }
  const why = idea(move, previous)
  if (why) return `${move.san} ${why}.`
  if (label === 'Brilliant')
    return `This offers the ${piece[move.piece]} without giving up the advantage.`
  return `${move.san} keeps the position stable without giving the opponent a clear breakthrough.`
}

export function coach(options) {
  const {
    move,
    label,
    previous,
    start,
    terminal,
    best,
    top = [],
    after = [],
    evaluation = {},
  } = options
  if (!move) return `${side(start?.split(' ')[1] || top[0]?.color || 'w')} to move.`
  const alternative = top[0] && top[0].lan !== move.lan
  if (move.san.endsWith('#')) return checkmate(move, new Chess(move.after))
  if (alternative && top[0].san.endsWith('#'))
    return `${side(move.color)} missed an immediate checkmate.`
  const finish = ending(move, terminal)
  if (finish) return finish
  if (new Chess(move.before).moves().length === 1) return `${move.san} was the only legal move.`
  if (evaluation.mate) return matingAttack(move, evaluation, after[0])
  if (alternative && sign(move) * best?.mate > 0)
    return `${side(move.color)} missed a forced mate in ${Math.abs(best.mate)}.`
  if (mistakes.has(label)) return problem(options, top[0], after)
  return explain(move, previous, after, label)
}
