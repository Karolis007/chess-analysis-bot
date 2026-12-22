import { continuation, pathTo } from './branches.js'
import { Chess } from 'chess.js'
import { Search, score } from './engine.js'
import { coach, describeLine } from './chesslogic.js'
import { moveFeatures, prepare } from './motifs.js'
import { assessment } from './stats.js'
import { terminalLine } from './reviewEngine.js'
import { $, renderLines } from './ui.js'
import { analysisEngine } from './settings.js'

export function meter(board, line, flip) {
  const mate = board.isCheckmate()
  const whiteWon = board.turn() === 'b'
  const negative = mate ? !whiteWon : line?.cp < 0
  const percent = mate ? (whiteWon ? 100 : 0) : 50 + 47 * Math.tanh((line?.cp || 0) / 450)
  $('score').textContent = mate ? (whiteWon ? '1-0' : '0-1') : score(line)
  $('white').style.height = percent + '%'
  $('bar').className = (flip ? 'flipped ' : '') + (negative ? 'negative' : '')
}

// Keep trial positions and their engine calls separate from the recorded game.
export class Variation {
  moves = []
  constructor(root, render) {
    this.context = root.context
    this.root = root
    this.path = [root]
    this.fen = root.context.fen
    this.board = new Chess(this.fen)
    this.render = render
  }
  get current() {
    return this.path.at(-1)
  }
  select(node) {
    this.path = pathTo(node)
    this.board = new Chess(this.fen)
    this.moves = this.path.slice(1).map(({ move }) => this.board.move(move))
    this.refresh()
  }
  refresh(played, dragged) {
    this.label = this.grade()
    this.current.label = this.label
    this.render(played, dragged)
    this.search()
  }
  stop() {
    this.closed = true
    this.worker?.stop()
  }
  add(move, dragged) {
    const played = this.board.move(move)
    this.moves.push(played)
    this.path.push(continuation(this.current, played))
    if (this.board.isGameOver()) {
      const sign = this.board.turn() === 'w' ? 1 : -1
      const terminal = this.board.isCheckmate() ? 'checkmate' : 'draw'
      this.current.lines = [terminalLine({ sign, terminal })]
    }
    this.refresh(played, dragged)
  }
  get lines() {
    return this.current.lines || []
  }
  grade() {
    const i = this.moves.length
    const before = this.path[i - 1].lines
    if (!before || !this.lines.length) return
    const move = this.moves.at(-1)
    const previous = this.moves.at(-2) || this.context.previous
    const features = moveFeatures(move, previous, this.context.game)
    const pos = { move, features }
    prepare(pos, before)
    const earlier = i === 1 ? this.context.earlier : this.path[i - 2].lines
    return assessment([null, null, pos], [earlier, before, this.lines], 2).label
  }
  search() {
    if (this.closed || this.busy) return
    const last = this.moves.length
    const index = this.path[last - 1].lines ? last : last - 1
    const node = this.path[index]
    if (node.lines) return
    const board = new Chess(index ? this.moves[index - 1].after : this.fen)
    this.busy = true
    this.worker ??= new Search(
      () => {
        this.stop()
        $('grade').textContent = 'Engine unavailable'
      },
      4,
      analysisEngine().url,
    )
    const history = this.moves.slice(0, index).map((move) => move.lan)
    const request = {
      count: Math.min(board.moves().length, 4),
      sign: board.turn() === 'w' ? 1 : -1,
      position: 'position fen ' + this.fen + (index ? ' moves ' + history.join(' ') : ''),
      limit: 'go depth 13 nodes 80000',
    }
    this.worker.search(request, (lines) => {
      this.busy = false
      if (this.closed) return
      node.lines = lines
      if (this.path[index] === node) this.refresh()
      else this.search()
    })
  }
  // Mako explains a tried move the same way as a recorded one.
  coachTip(ended) {
    const move = this.moves.at(-1)
    const before = this.path[this.moves.length - 1].lines || []
    const line = (fen, l) => (l ? describeLine({ fen }, l).moves : [])
    return coach({
      move,
      label: this.label,
      previous: this.moves.at(-2) || this.context.previous,
      terminal: ended ? (this.board.isCheckmate() ? 'checkmate' : null) : null,
      top: line(move.before, before[0]),
      best: before[0],
      evaluation: this.lines[0],
      after: ended ? [] : line(this.board.fen(), this.lines[0]),
    })
  }
  details() {
    const side = this.board.turn() === 'w' ? 'White' : 'Black'
    const ended = this.board.isGameOver()
    $('played').hidden = true
    $('grade').className = this.label || ''
    $('grade').textContent = this.moves.at(-1).san + ' · ' + (this.label || 'Analyzing…')
    $('tip').textContent = this.label ? this.coachTip(ended) : 'Checking possible replies…'
    $('side').textContent = ended
      ? this.board.isCheckmate()
        ? 'Checkmate'
        : 'Draw'
      : side + ' to move'
    const choices = ended
      ? []
      : this.lines.map((line) => describeLine({ fen: this.board.fen() }, line))
    renderLines(choices, (i) => this.add(choices[i].moves[0]), -1)
    if (!choices.length && !ended) $('lines').textContent = 'Analyzing this position…'
  }
}
