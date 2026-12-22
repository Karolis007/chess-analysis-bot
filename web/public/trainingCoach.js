import { Chess } from 'chess.js'
import { piece, targets, pinBehind } from './tactics.js'
import { lineMoves } from './trainingSkills.js'

const describe = (p) => (p ? 'the ' + piece[p.type] + ' on ' + p.square : '')
function forkTip(m) {
  const hits = targets(m, new Chess(m.after))
  if (hits.length < 2) return
  return (
    'The ' +
    piece[m.piece] +
    ' on ' +
    m.to +
    ' attacks ' +
    describe(hits[0]) +
    ' and ' +
    describe(hits[1]) +
    '.'
  )
}
function pinTip(m) {
  const board = new Chess(m.after)
  for (const p of targets(m, board)) {
    const behind = pinBehind(board, m.to, p)
    if (behind)
      return 'Moving ' + describe(p) + ' off this line would expose ' + describe(behind) + '.'
  }
}

function threatTip(item) {
  const [, reply, next, win] = lineMoves(item.fen, item.weak.pv.slice(0, 4))
  if (!reply) return
  if (item.skill === 'prevent' && win?.captured)
    return (
      forkTip(reply) +
      ' After ' +
      next.san +
      ', ' +
      win.san +
      ' takes the ' +
      piece[win.captured] +
      '.'
    )
  if (item.skill === 'guard') return 'That allows a forced mate starting with ' + reply.san + '.'
  if (item.skill === 'protect' && reply.captured)
    return (
      'The reply ' +
      reply.san +
      ' would take your ' +
      piece[reply.captured] +
      ' on ' +
      reply.to +
      '.'
    )
}

// Explain only the verified line. A different sound move can have its own idea.
export function teachingPoint(item) {
  const [m, reply, follow] = lineMoves(item.fen, item.good.pv.slice(0, 3))
  const board = new Chess(m.after)
  switch (item.skill) {
    case 'mate':
      return 'The king has no legal escape. No piece can block this check or capture the attacker.'
    case 'fork':
      return (
        forkTip(m) +
        (follow?.captured
          ? ' After ' + reply.san + ', ' + follow.san + ' wins the ' + piece[follow.captured] + '.'
          : '')
      )
    case 'pin':
      return pinTip(m)
    case 'convert':
      return (
        'After ' +
        reply.san +
        ', you have traded a ' +
        piece[m.piece] +
        ' for a ' +
        piece[m.captured] +
        ' and kept your advantage.'
      )
    case 'file':
      return 'There are no pawns on the ' + m.to[0] + '-file to limit the rook’s reach.'
    case 'outpost':
      return (
        'Your pawn supports ' +
        m.to +
        ' and opposing pawns cannot drive your knight off that square.'
      )
    case 'break': {
      const target = targets(m, board).find((p) => p.type === 'p')
      if (target)
        return (
          'Your pawn now challenges ' +
          describe(target) +
          '. Check which lines open if the pawns are exchanged.'
        )
      break
    }
    case 'race':
      if (m.promotion)
        return 'The pawn reaches ' + m.to + ' and becomes a ' + piece[m.promotion] + '.'
      break
    case 'protect':
    case 'prevent':
    case 'guard':
      if (item.weak) return threatTip(item)
  }
  if (reply && follow)
    return 'If your opponent plays ' + reply.san + ', look for ' + follow.san + ' next.'
}
