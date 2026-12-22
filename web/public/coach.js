import { Chess } from 'chess.js'
import { idea, side, threat } from './coachIdeas.js'
import { piece, value, capturedSquare, recaptures } from './tactics.js'

const mistakes = new Set(['Blunder', 'Mistake', 'Inaccuracy', 'Miss'])
const sign = (m) => (m.color === 'w' ? 1 : -1)
const other = (m) => side(m.color === 'w' ? 'b' : 'w')
// An engine score from the mover's point of view: positive is good for whoever just moved.
const view = (m, line) => sign(m) * (line?.cp ?? 0)
const article = (type) => (type === 'q' ? 'the queen' : `a ${piece[type]}`)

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

// The mover is being mated. Only blame the move if the mate is new.
function mated(move, n, reply, best) {
  const enemy = other(move)
  if (best?.mate && sign(move) * best.mate < 0) {
    const why = idea(move)
    if (why) return `${move.san} ${why}, but ${enemy} still has mate in ${n}.`
    return `${side(move.color)} has no defense here: ${enemy} still has mate in ${n}.`
  }
  const start = reply ? `, starting with ${reply.san}` : ''
  if (view(move, best) <= -500)
    return `${side(move.color)} was already lost, and this lets ${enemy} force mate in ${n}${start}.`
  return `This allows ${enemy} to force mate in ${n}${start}.`
}

function mating(move, n, reply, best, top) {
  if (reply && new Chess(move.after).moves().length === 1) {
    const offer =
      reply.captured &&
      capturedSquare(reply) === move.to &&
      value[reply.captured] > (value[move.captured] || 0)
    if (offer)
      return `The ${piece[reply.captured]} sacrifice forces a capture and sets up mate in ${n}.`
    return `This move leaves ${other(move)} just one reply and forces mate in ${n}.`
  }
  const why = idea(move)
  const had = best?.mate && sign(move) * best.mate > 0 ? Math.abs(best.mate) : 0
  if (!had) return `${move.san} ${why ? why + ' and ' : ''}sets up a forced mate in ${n}.`
  if (top && top.lan !== move.lan && n > had - 1)
    return `${move.san} still wins, but ${top.san} was faster: mate in ${had}.`
  return `${move.san} ${why || 'keeps up the attack'}, and ${side(move.color)} has mate in ${n}.`
}

function matingAttack(move, evaluation, reply, best, top) {
  const n = Math.abs(evaluation.mate)
  if (sign(move) * evaluation.mate < 0) return mated(move, n, reply, best)
  return mating(move, n, reply, best, top)
}

// What the opponent's reply in the engine line actually wins.
function consequence(move, after) {
  const [reply, follow, second, answer] = after
  if (!reply) return
  const swap = queenTrade(move, after)
  if (swap) return swap
  // A capture that is simply taken back is a trade, whatever else it touches.
  if (recaptures(reply, follow) && value[reply.captured] <= value[follow.captured]) return
  const tactic = reply.promotion ? idea(reply) : threat(reply)
  if (tactic) return `This lets ${side(reply.color)} play ${reply.san}, which ${tactic}.`
  if (!reply.captured) return setup(reply, follow, second, answer)
  if (recaptures(move, reply) && value[move.captured] >= value[reply.captured]) return
  if (recaptures(reply, follow)) {
    if (value[reply.captured] <= value[follow.captured]) return
    return `This lets ${side(reply.color)} win ${article(reply.captured)} for ${article(follow.captured)} with ${reply.san}.`
  }
  return `This leaves the ${piece[reply.captured]} on ${capturedSquare(reply)} open to capture with ${reply.san}.`
}

// Trading queens helps the side with more material, so letting it happen while behind is a real cost.
function queenTrade(move, after) {
  const i = after.findIndex((m, k) => k < 4 && m.captured === 'q' && m.color !== move.color)
  const back = after[i + 1]
  if (i < 0 || !recaptures(after[i], back) || back.captured !== 'q') return
  const behind = sign(move) * material(move.after) < 0
  if (!behind) return
  const line = after
    .slice(0, i + 1)
    .map((m) => m.san)
    .join(', ')
  return `This lets ${other(move)} force a queen trade (${line}). ${side(move.color)} is behind in material, and with the queens gone ${other(move)} has an easier win.`
}
// A quiet reply whose point is a capture on the next move that isn't taken back.
function setup(reply, follow, second, answer) {
  if (!second?.captured || follow?.captured || recaptures(second, answer)) return
  return `This lets ${side(reply.color)} play ${reply.san} and then ${second.san}, winning the ${piece[second.captured]} on ${capturedSquare(second)}.`
}

// The engine score in plain words. It counts the position, not just the pieces,
// so it describes how good a side's game is rather than how much material it has.
export function lead(cp) {
  const size = Math.abs(cp)
  const who = cp > 0 ? 'White' : 'Black'
  if (size < 50) return 'the game is about even'
  if (size < 130) return `${who} is slightly better`
  if (size < 250) return `${who} is clearly better`
  if (size < 500) return `${who} is much better`
  return `${who} is winning`
}
export const number = (line) =>
  line.mate
    ? `mate in ${Math.abs(line.mate)}`
    : Math.abs(line.cp) < 5
      ? '0.0'
      : (line.cp > 0 ? '+' : '') + (line.cp / 100).toFixed(1)

const worth = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
// Material on the board: pawn 1, knight or bishop 3, rook 5, queen 9.
export function material(fen) {
  let total = 0
  for (const c of fen.split(' ')[0]) {
    const type = c.toLowerCase()
    if (type in worth) total += (c === type ? -1 : 1) * worth[type]
  }
  return total
}
export function materialText(fen) {
  const diff = material(fen)
  if (!diff) return 'Material is even.'
  const n = Math.abs(diff)
  return `${diff > 0 ? 'White' : 'Black'} is up ${n} point${n > 1 ? 's' : ''} of material.`
}

function missed(top, best) {
  const tactic = threat(top)
  if (tactic) return `This misses ${top.san}, which ${tactic}.`
  if (top.captured)
    return `This misses ${top.san}, winning the ${piece[top.captured]} on ${capturedSquare(top)}.`
  const why = idea(top)
  if (why) return `This misses ${top.san}, which ${why}.`
  return `This misses ${top.san}.`
}

function swing(move, best, evaluation) {
  if (best?.cp == null || evaluation?.cp == null) return {}
  const before = view(move, best)
  const now = view(move, evaluation)
  const was = lead(best.cp).replace(' is ', ' was ')
  const is = lead(evaluation.cp)
  const change =
    was.replace(' was ', ' is ') === is
      ? ''
      : `Before, ${was} (${number(best)}); now ${is} (${number(evaluation)}).`
  if (before > 100 && now <= 50)
    return { change, verdict: `This gives away ${side(move.color)}’s lead.` }
  if (before >= -50 && now < -100)
    return { change, verdict: `This hands ${other(move)} the advantage.` }
  if (before > now + 30)
    return { change, verdict: `This makes ${side(move.color)}’s position worse.` }
  return { change }
}

function better(top, previous, line) {
  const direct = threat(top) || (top.captured && idea(top, previous))
  if (direct) return `${top.san} was better: it ${direct}.`
  // Otherwise the point is often the engine line's next move for the same side.
  const board = new Chess(top.before)
  const [, answer, point, back] = (line?.pv || []).slice(0, 4).map((uci) => board.move(uci))
  // A capture that is part of a trade isn't the point of the line.
  const traded = recaptures(point, back) && value[point.captured] <= value[back.captured]
  const aim =
    point &&
    !traded &&
    (threat(point) || (point.captured && !recaptures(answer, point) && idea(point)))
  if (aim) return `${top.san} was better: after ${answer.san}, ${point.san} ${aim}.`
  const why = idea(top, previous)
  return why ? `${top.san} was better: it ${why}.` : `${top.san} was better.`
}

// The eval bar already shows the score, so the text sticks to the reason.
function problem({ move, label, best, evaluation, previous }, top, after) {
  if (label === 'Miss' && top) return missed(top, best)
  const danger = consequence(move, after) || deeper(move, after)
  const { verdict } = swing(move, best, evaluation)
  const why = danger || verdict || 'This gives the opponent an easier game.'
  const alternative = top && top.lan !== move.lan ? better(top, previous, best) : ''
  return [why, alternative].filter(Boolean).join(' ')
}

// Look one exchange past the reply in the engine line for the opponent's real threat.
function deeper(move, [reply, follow, m, answer]) {
  if (!m || !reply?.captured || !recaptures(reply, follow)) return
  if (recaptures(m, answer) && value[m.captured] <= value[answer.captured]) return
  const tactic = threat(m)
  if (tactic)
    return `This lets ${other(move)} play ${reply.san} ${follow.san}, then ${m.san} ${tactic}.`
}

function trade(move, previous, [reply, follow], label) {
  if (recaptures(move, reply) && recaptures(reply, follow) && reply.piece === reply.captured)
    return `${move.san} takes the ${piece[move.captured]} and allows a trade of ${piece[reply.piece]}s.`
  if (recaptures(move, reply) && !move.promotion && !move.isEnPassant())
    return exchange(move, reply, label)
  // Both sides take a piece of the same kind on different squares, and nothing is taken back.
  const swap = move.captured && move.captured !== 'p'
  if (swap && reply?.captured === move.captured && !recaptures(reply, follow))
    return `${move.san} takes the ${piece[move.captured]}, and ${reply.san} takes one back, so it’s an even trade.`
  if (swap && previous?.captured === move.captured && !recaptures(previous, move))
    return `${move.san} takes a ${piece[move.captured]} back, so the trade comes out even.`
}

function exchange(move, reply, label) {
  if (move.piece === move.captured)
    return `${move.san} offers an even exchange of ${piece[move.piece]}s.`
  if (value[move.piece] < value[move.captured])
    return `${move.san} wins material even after a recapture.`
  const doomed = new Chess(move.before).isAttacked(move.from, reply.color)
  if (doomed && ['Best', 'Excellent'].includes(label))
    return `${move.san} gets a ${piece[move.captured]} for the ${piece[move.piece]} before it’s lost.`
}

// A quiet move with no direct idea: use the engine's next move for this side, or the score.
function plan(move, [reply, follow], evaluation) {
  const forced = !reply || reply.captured || new Chess(reply.after).isCheck()
  const why = !forced && follow && !follow.captured && idea(follow, reply)
  if (why && !/^(moves|steps|blocks|adds)/.test(why))
    return `${move.san} prepares ${follow.san}, which ${why}.`
  const v = view(move, evaluation)
  if (v >= 500)
    return `${move.san} is a safe move that keeps ${side(move.color)}’s winning position.`
  if (v <= -500) return `${move.san} holds on for now, but ${side(move.color)} is still losing.`
  if (v >= 150) return `${move.san} is a useful move that keeps ${side(move.color)}’s advantage.`
  if (v <= -150) return `${move.san} is a useful move, though ${other(move)} keeps the advantage.`
  return `${move.san} is a useful move, and the position stays balanced.`
}

function explain(move, previous, after, label, evaluation) {
  const swap = trade(move, previous, after, label)
  if (swap) return swap
  const why = idea(move, previous)
  if (why) return `${move.san} ${why}.`
  if (label === 'Brilliant')
    return `This offers the ${piece[move.piece]} without giving up the advantage.`
  return plan(move, after, evaluation)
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
    return `${side(move.color)} missed an immediate checkmate with ${top[0].san}.`
  const finish = ending(move, terminal)
  if (finish) return finish
  if (new Chess(move.before).moves().length === 1) return `${move.san} was the only legal move.`
  if (evaluation.mate) return matingAttack(move, evaluation, after[0], best, top[0])
  if (alternative && sign(move) * best?.mate > 0)
    return `${side(move.color)} missed a forced mate in ${Math.abs(best.mate)}, starting with ${top[0].san}.`
  if (mistakes.has(label)) return problem(options, top[0], after)
  return explain(move, previous, after, label, evaluation)
}
