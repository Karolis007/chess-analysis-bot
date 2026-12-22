import { capturesAt, pinBehind, targets, value } from './tactics.js'

function arrow(from, to, highlights = [to]) {
  return { from, to, highlights }
}

function recapture(board, reply) {
  const squares = [reply.to]
  if (reply.piece === 'p' && !reply.promotion) {
    const doubled = board.findPiece({ type: 'p', color: reply.color })
    squares.push(...doubled.filter((s) => s[0] === reply.to[0]))
  }
  return arrow(reply.from, reply.to, squares)
}

function pin(board, from, target) {
  const behind = pinBehind(board, from, target)
  if (behind) return arrow(from, behind.square, [target.square])
}

// Show one tactical idea per move, including both targets of a fork.
export function tacticalArrows(board, move) {
  if (!move || board.isGameOver()) return []
  const moved = board.get(move.to)
  const replies = capturesAt(board, move.to).sort((a, b) => value[a.piece] - value[b.piece])
  for (const reply of replies) {
    const incoming = pin(board, reply.from, { ...moved, square: move.to })
    if (incoming) return [incoming]
  }
  const hits = targets(move, board)
  if (move.captured && replies.length && board.isCheck()) return [recapture(board, replies[0])]
  if (hits.length > 1 && value[hits[1].type] >= 3)
    return hits.slice(0, 2).map((p) => arrow(move.to, p.square))
  if (board.isCheck()) {
    const [king] = board.findPiece({ type: 'k', color: board.turn() })
    return board.attackers(king, move.color).map((from) => arrow(from, king))
  }
  for (const hit of hits) {
    const outgoing = pin(board, move.to, hit)
    if (outgoing) return [outgoing]
  }
  const reply = replies[0]
  if (reply && move.captured) return [recapture(board, reply)]
  if (reply && (value[reply.piece] < value[moved.type] || !board.isAttacked(move.to, move.color)))
    return [arrow(reply.from, move.to)]
  const target = hits.find((p) => p.type !== 'p' || !board.isAttacked(p.square, p.color))
  return target ? [arrow(move.to, target.square)] : []
}
