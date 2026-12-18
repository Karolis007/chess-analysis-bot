import { Chess } from 'chess.js'
import { idea, side, threat } from './coachIdeas.js'
import { piece, value, capturedSquare, recaptures } from './tactics.js'

const mistakes = new Set(['Blunder', 'Mistake', 'Inaccuracy', 'Miss'])
const line = (moves) => moves.map((m) => m.san).join(' ')
const sign = (m) => (m.color === 'w' ? 1 : -1)

function checkmate(m, board) {
  const king = board.findPiece({ type: 'k', color: board.turn() })[0]
  const checkers = board.attackers(king, m.color)
  const checker = checkers[0]
  if (checkers.length > 1) return 'Double check and no escape square. That’s checkmate.'
  const guard = board.attackers(checker, m.color)[0]
  const name = piece[board.get(checker).type]
  if (guard) {
    const defender = piece[board.get(guard).type]
    return `The ${defender} on ${guard} protects the ${name} on ${checker}. That’s checkmate.`
  }
  return `The ${name} on ${checker} delivers checkmate. The king on ${king} has no escape.`
}

function ending(m, reason) {
  const board = new Chess(m.after)
  if (m.san.endsWith('#')) return checkmate(m, board)
  if (reason === 'stalemate' || board.isStalemate())
    return `Stalemate. ${side(board.turn())} has no legal move and isn’t in check, so the game is drawn.`
  if (reason === 'insufficient material' || board.isInsufficientMaterial())
    return 'Neither side has enough material to give checkmate. The game is drawn.'
  if (reason === 'threefold repetition')
    return 'This position has occurred three times with the same side to move. The game is drawn.'
  if (reason === 'fifty-move rule')
    return 'The game is drawn after 50 moves by each side without a capture or pawn move.'
}

function mateLine(color, distance, moves) {
  const n = Math.abs(distance)
  const path = moves.slice(0, 4)
  const full = path.at(-1)?.san.endsWith('#')
  if (path.length > 1 && path[0].color !== color)
    return `${side(color)} has mate in ${n}. After ${path[0].san}, one line is ${line(path.slice(1))}.`
  const route = path.length ? ` ${full ? 'with' : 'starting with'} ${line(path)}` : ''
  return `${side(color)} has mate in ${n}${route}.`
}

function matingAttack({ move, best, top, evaluation, after, label }) {
  const winning = sign(move) * evaluation.cp > 0
  const forced = new Chess(move.before).moves().length === 1
  const enemy = move.color === 'w' ? 'b' : 'w'
  const mate = mateLine(winning ? move.color : enemy, evaluation.mate, after)
  if (forced) return `${move.san} was the only legal move. ${mate}`
  if (winning && new Chess(move.after).moves().length === 1 && after[0]) {
    const offer =
      after[0].captured &&
      capturedSquare(after[0]) === move.to &&
      value[after[0].captured] > (value[move.captured] || 0)
    const action = offer ? `The ${piece[after[0].captured]} sacrifice` : move.san
    return `${action} forces ${after[0].san}. ${mateLine(move.color, evaluation.mate, after.slice(1))}`
  }
  if (winning || !mistakes.has(label) || best?.mate || !top[0] || move.lan === top[0].lan)
    return mate
  return `${mate} The better defense was ${top[0].san}.`
}

function trade(move, reply) {
  return recaptures(move, reply) && !move.promotion && move.piece === move.captured
}

function alternative(top, why) {
  const [best, reply, follow] = top
  if (trade(best, reply)) return `Instead, ${best.san} ${reply.san} trades ${piece[best.piece]}s.`
  if (why) return `Instead, ${best.san} ${why}.`
  if (follow) return `A stronger line is ${line([best, reply, follow])}.`
  return `The better move was ${best.san}.`
}

function consequence(move, [reply, follow]) {
  if (!reply) return
  const tactic = reply.captured && !reply.promotion ? threat(reply) : idea(reply)
  if (tactic) return `${side(reply.color)} can play ${reply.san}, which ${tactic}.`
  if (reply.captured) {
    if (recaptures(move, reply) && value[move.captured] === value[reply.captured])
      return exchange(move, reply)
    if (recaptures(reply, follow)) {
      if (value[reply.captured] <= value[follow.captured]) return
      return `After ${reply.san} ${follow.san}, ${side(reply.color)} trades a ${piece[follow.captured]} for a ${piece[reply.captured]}.`
    }
    return `${side(reply.color)} can take the ${piece[reply.captured]} on ${capturedSquare(reply)} with ${reply.san}.`
  }
}

function missedChance([best, reply, follow], why) {
  const plan = `${side(best.color)} missed ${best.san}, which ${why}.`
  if (!follow?.captured || value[follow.captured] < 3) return plan
  return `${plan} After ${reply.san}, ${follow.san} takes the ${piece[follow.captured]}.`
}

function correction({ move, top, after, previous, label }) {
  const [best] = top
  const why = idea(best, previous)
  if (label === 'Miss' && why) return missedChance(top, why)
  const problem = consequence(move, after)
  const answer = alternative(top, why)
  if (problem && (problem + answer).length < 175) return problem + ' ' + answer
  if (why) return `${best.san} was stronger. It ${why}.`
  return answer
}

function continuation(color, [reply, follow, answer]) {
  if (!reply) return `${side(color === 'w' ? 'b' : 'w')} to move.`
  if (!follow) return `${side(reply.color)} can answer with ${reply.san}.`
  if (trade(follow, answer))
    return `If ${side(reply.color)} plays ${reply.san}, ${follow.san} ${answer.san} trades ${piece[follow.piece]}s.`
  const next = idea(follow, reply)
  if (next) return `If ${side(reply.color)} plays ${reply.san}, ${follow.san} ${next}.`
  return `After ${reply.san}, ${side(color)} can continue with ${follow.san}.`
}

function onlyRetreat(move, reply, follow) {
  if (!recaptures(reply, follow) || capturedSquare(reply) !== move.to) return
  if (move.captured || value[reply.piece] <= value[move.piece]) return
  if (new Chess(move.after).moves({ square: reply.from }).length !== 1) return
  return `Its only move is ${reply.san}, allowing ${follow.san}.`
}

function exchange(move, reply) {
  if (!recaptures(move, reply) || move.isEnPassant() || move.promotion) return
  const taken = piece[move.captured]
  if (move.piece === move.captured)
    return `After ${move.san} ${reply.san}, the ${taken}s come off the board.`
  return `If ${side(reply.color)} replies ${reply.san}, ${side(move.color)} trades a ${piece[move.piece]} for a ${taken}.`
}

function explain({ move, previous, after, label }) {
  const [reply, follow] = after
  const why = idea(move, previous)
  if (label === 'Brilliant' && reply) {
    const offer = `${side(move.color)} offers the ${piece[move.piece]} on ${move.to}.`
    return offer + ' ' + continuation(move.color, after)
  }
  if (new Chess(move.before).moves().length === 1)
    return (
      `${move.san} was the only legal move.` +
      (reply ? ` ${side(reply.color)} can follow up with ${reply.san}.` : '')
    )
  if (recaptures(move, reply) && trade(reply, follow))
    return `${move.san} takes the ${piece[move.captured]}. If ${side(reply.color)} trades ${piece[reply.piece]}s with ${reply.san}, ${side(move.color)} can recapture with ${follow.san}.`
  if (recaptures(move, reply) && value[move.piece] > value[move.captured] && follow)
    return continuation(move.color, after)
  const swap = exchange(move, reply)
  if (swap) return swap
  if (!why) return continuation(move.color, after)
  const main = `${move.san} ${why}.`
  const escape = onlyRetreat(move, reply, follow)
  if (escape) return main + ' ' + escape
  if (label === 'Tricky' && reply) return main + ` Watch for ${reply.san} in reply.`
  return main
}

export function coach({
  move,
  label,
  previous,
  start,
  terminal,
  best,
  top = [],
  after = [],
  evaluation = {},
}) {
  if (!move) return `${side(start?.split(' ')[1] || top[0]?.color || 'w')} to move.`
  const alternativeExists = top[0] && top[0].lan !== move.lan
  const finish = ending(move, terminal)
  if (move.san.endsWith('#')) return finish
  if (alternativeExists && top[0].san.endsWith('#'))
    return `${side(move.color)} could have delivered checkmate immediately with ${top[0].san}.`
  if (finish) return finish
  if (evaluation.mate) return matingAttack({ move, best, top, evaluation, after, label })
  if (alternativeExists && sign(move) * best?.mate > 0)
    return `${side(move.color)} could have forced mate in ${Math.abs(best.mate)} with ${line(top.slice(0, 3))}.`
  if (alternativeExists && mistakes.has(label))
    return correction({ move, top, after, previous, label })
  return explain({ move, previous, after, label })
}
