import { Chess } from 'chess.js'
import { Search, score } from './engine.js'
import { describeLine } from './chesslogic.js'
import { $, renderLines } from './ui.js'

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
  constructor(fen, render) {
    this.board = new Chess(fen)
    this.fen = fen
    this.render = render
  }
  stop() {
    this.closed = true
    this.worker?.stop()
  }
  add(move) {
    const played = this.board.move(move)
    this.moves.push(played)
    this.lines = []
    this.render(played)
    if (!this.busy) this.search()
  }
  search() {
    if (this.closed || this.board.isGameOver()) return
    const fen = this.board.fen()
    this.busy = true
    this.worker ??= new Search(() => {
      this.stop()
      $('side').textContent = 'Engine unavailable'
    })
    const request = {
      count: Math.min(this.board.moves().length, 3),
      sign: this.board.turn() === 'w' ? 1 : -1,
      position:
        'position fen ' + this.fen + ' moves ' + this.moves.map((move) => move.lan).join(' '),
      limit: 'go depth 13 nodes 80000',
    }
    this.worker.search(request, (lines) => {
      this.busy = false
      if (this.closed) return
      if (fen !== this.board.fen()) return this.search()
      this.lines = lines
      this.render()
    })
  }
  details() {
    const side = this.board.turn() === 'w' ? 'White' : 'Black'
    const ended = this.board.isGameOver()
    $('grade').className = 'Best'
    $('grade').textContent = 'Practice line'
    $('tip').textContent = this.moves.map((m) => m.san).join('  ')
    $('tip').scrollTop = $('tip').scrollHeight
    $('side').textContent = ended
      ? this.board.isCheckmate()
        ? 'Checkmate'
        : 'Draw'
      : side + ' to move'
    const choices = this.lines.map((line) => describeLine({ fen: this.board.fen() }, line))
    renderLines(choices, (i) => this.add(choices[i].moves[0]), -1)
    if (!choices.length && !ended) $('lines').textContent = 'Analyzing this position…'
  }
}
