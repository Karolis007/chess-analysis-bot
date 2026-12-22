import { Chess } from 'chess.js'
import { chance } from './accuracy.js'
import { targets, value, pinBehind } from './tactics.js'

export function matingMoves(fen) {
  return new Chess(fen).moves({ verbose: true }).filter((move) => move.san.endsWith('#'))
}

export const skills = {
  mate: ['Finish in one', 'Tactics', 'Look for a check that leaves no escape, capture or block.'],
  fork: [
    'Find the fork',
    'Tactics',
    'Attack two valuable pieces at once. A check can force the king to move first.',
  ],
  pin: [
    'Use a pin',
    'Tactics',
    'Line up a sliding piece with a defender and a more valuable target behind it.',
  ],
  take: [
    'Win loose material',
    'Tactics',
    'Check captures and count what remains after the strongest recapture.',
  ],
  guard: [
    'Stop checkmate',
    'Defensive awareness',
    'Find the threat against your king. Look for an escape square, a defender or a forcing counterattack.',
  ],
  prevent: [
    'Prevent a fork',
    'Defensive awareness',
    'Look for a square where one enemy piece could attack two targets. Protect it or move a target.',
  ],
  protect: [
    'Keep material safe',
    'Defensive awareness',
    'Check your opponent’s most forcing capture before moving. Can you move, defend or counterattack?',
  ],
  develop: [
    'Develop with purpose',
    'Openings',
    'Bring a knight or bishop off its starting square. Look for a useful threat or a square it can protect.',
  ],
  castle: [
    'Castle in time',
    'Openings',
    'Compare the safety of your king in the center with the pawn shelter on either wing.',
  ],
  break: [
    'Time a pawn break',
    'Middlegame strategy',
    'Challenge an enemy pawn. Compare the lines that open after an exchange.',
  ],
  file: [
    'Activate a rook',
    'Positional play',
    'Find a file without pawns where your rook can reach the opponent’s side.',
  ],
  outpost: [
    'Find a knight outpost',
    'Positional play',
    'Look for an advanced square defended by a pawn that enemy pawns cannot challenge.',
  ],
  king: [
    'Activate the king',
    'Endgames',
    'Calculate the route to the pawns. Count whose turn it will be when the kings meet.',
  ],
  race: [
    'Win the pawn race',
    'Endgames',
    'Count moves to promotion for both sides, including checks and possible captures.',
  ],
  convert: [
    'Simplify a win',
    'Converting advantages',
    'Calculate the resulting ending before trading. Keep enough material to win and avoid stalemate.',
  ],
}

export function tactic(m) {
  if (m.san.endsWith('#')) return 'mate'
  const board = new Chess(m.after)
  const hits = targets(m, board)
  if (value[hits[1]?.type] >= 3) return 'fork'
  if ('brq'.includes(m.piece) && hits.some((p) => pinBehind(board, m.to, p))) return 'pin'
  if (value[m.captured] >= 3) return 'take'
}

const pawn = (p, c) => p?.type === 'p' && p.color === c
function outpost(m, board, pieces) {
  const forward = m.color === 'w' ? 1 : -1
  const rank = Number(m.to[1])
  if ((rank - 4.5) * forward < 0) return false
  const supported = board.attackers(m.to, m.color).some((s) => pawn(board.get(s), m.color))
  return (
    supported &&
    !pieces.some(
      (p) =>
        p.type === 'p' &&
        p.color !== m.color &&
        Math.abs(p.square.charCodeAt(0) - m.to.charCodeAt(0)) === 1 &&
        (p.square[1] - rank) * forward > 0,
    )
  )
}

export function strategic(m) {
  const board = new Chess(m.after)
  const pieces = board.board().flat().filter(Boolean)
  const late = pieces.filter((p) => 'nbrq'.includes(p.type)).length <= 2
  if (m.isKingsideCastle() || m.isQueensideCastle()) return 'castle'
  if (late && m.piece === 'k') return 'king'
  if (
    (late &&
      m.piece === 'p' &&
      ((m.to[1] <= 3 && m.color === 'b') || (m.to[1] >= 6 && m.color === 'w'))) ||
    m.promotion
  )
    return 'race'
  if (
    +m.before.split(' ')[5] <= 12 &&
    'bn'.includes(m.piece) &&
    m.from[1] === (m.color === 'w' ? '1' : '8')
  )
    return 'develop'
  if (m.piece === 'r' && !pieces.some((p) => p.type === 'p' && p.square[0] === m.to[0]))
    return 'file'
  if (m.piece === 'n' && outpost(m, board, pieces)) return 'outpost'
  if (
    m.piece === 'p' &&
    +m.before.split(' ')[5] > 8 &&
    !m.captured &&
    targets(m, board).some((p) => p.type === 'p')
  )
    return 'break'
}

export function lineMoves(fen, pv) {
  const game = new Chess(fen)
  return pv.map((uci) => game.move(uci))
}

function offensive(line, score) {
  const [best, reply, follow] = line
  if (!best) return
  if (
    score > 200 &&
    best.captured &&
    reply?.to === best.to &&
    reply.captured &&
    value[best.captured] === value[best.piece] &&
    value[best.piece] >= 3
  )
    return 'convert'
  const attack = tactic(best)
  if (attack === 'mate') return attack
  if (attack === 'fork' && follow?.from === best.to && value[follow.captured] >= 3) return attack
  if (attack === 'pin') return attack
  if (
    value[best.captured] >= 3 &&
    (!reply?.captured || value[reply.captured] < value[best.captured])
  )
    return 'take'
  if (!best.captured && !best.san.includes('+')) return strategic(best)
  if (best.promotion) return 'race'
}

// Compare the best continuation to what the opponent could do after a weaker move.
export function classifyDecision(fen, good, weak) {
  const sign = fen.split(' ')[1] === 'w' ? 1 : -1
  const line = lineMoves(fen, good.pv.slice(0, 3))
  const [alternative, reply, recapture, win] = lineMoves(fen, weak.pv.slice(0, 4))
  if (line[0].san.endsWith('#')) return 'mate'
  if (weak.mate * sign < 0 && (good.mate || 0) * sign >= 0) return 'guard'
  const idea = offensive(line, sign * good.cp)
  if (['fork', 'convert', 'take', 'pin'].includes(idea)) return idea
  if (win && win.from === reply.to && value[win.captured] >= 3 && tactic(reply) === 'fork')
    return 'prevent'
  if (value[reply?.captured] >= 3 && !line[0].captured && !alternative.captured) {
    if (!recapture?.captured || value[recapture.captured] < value[reply.captured]) return 'protect'
  }
  return idea
}

export function impact(fen, best, other) {
  const sign = fen.split(' ')[1] === 'w' ? 1 : -1
  const loss = chance(sign * best.cp) - chance(sign * other.cp)
  if (best.mate * sign === 1 && other.mate * sign !== 1) return Math.max(loss, 0.2)
  return loss
}

export function decision(fen, lines, played) {
  const best = lines[0],
    actual = lines.find((l) => l.pv[0] === played)
  if (!best || !actual) return
  if (
    actual.mate * (fen.split(' ')[1] === 'w' ? 1 : -1) === 1 &&
    new Chess(fen).move(played).san.endsWith('#')
  ) {
    return { skill: 'mate', missed: false }
  }
  const missed = impact(fen, best, actual) >= 0.075
  if (!missed && impact(fen, best, actual) > 0.02) return
  const weak = missed ? actual : lines.find((l) => impact(fen, best, l) >= 0.075)
  if (!weak) return
  const skill = classifyDecision(fen, best, weak)
  if (!skill) return
  if (!missed && actual !== best && classifyDecision(fen, actual, weak) !== skill) return
  return { skill, missed, fen, played, impact: impact(fen, best, weak), good: best, weak }
}
