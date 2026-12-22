import { Chess } from 'chess.js'
import { $, tilesFor } from './ui.js'
import { boardInput } from './boardInput.js'
import { animateMove } from './boardMotion.js'
import { playMove } from './sound.js'
import { piece } from './tactics.js'

export function practiceBoard(play) {
  const board = $('practiceBoard')
  let position,
    flip,
    previous = {},
    locked = true
  const input = boardInput({
    board,
    menu: $('practicePromotions'),
    disabled: () => locked,
    position: () => position,
    pause: () => {},
    play,
  })
  function render(move, dragged) {
    input.clear()
    board.replaceChildren(...tilesFor(position, move, flip))
    for (const tile of board.children) {
      const p = position.get(tile.dataset.square)
      tile.tabIndex = tile === board.firstChild ? 0 : -1
      tile.role = 'button'
      const name = p ? (p.color === 'w' ? 'White ' : 'Black ') + piece[p.type] : 'empty'
      tile.ariaLabel = tile.dataset.square + ' ' + name
    }
    const current = { fen: position.fen(), move }
    if (!dragged && previous.flip === flip) animateMove(board, previous, current)
    previous = { ...current, flip }
  }
  function key(e) {
    const tile = e.target
    const step = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (step) {
      e.preventDefault()
      const next = board.children[[...board.children].indexOf(tile) + step]
      if (next) {
        tile.tabIndex = -1
        next.tabIndex = 0
        next.focus()
      }
    } else if (!locked && ['Enter', ' '].includes(e.key)) {
      e.preventDefault()
      if (tile.classList.contains('target')) input.drop(tile)
      else {
        input.clear()
        input.select(tile)
      }
    }
  }
  board.onkeydown = key
  $('turnBoard').onclick = () => {
    flip = !flip
    render(previous.move, true)
  }
  return {
    reset(fen, orient = false) {
      position = new Chess(fen)
      if (orient) flip = position.turn() === 'b'
      locked = false
      render()
    },
    show(move, dragged = false) {
      locked = true
      position = new Chess(move.after)
      render(move, dragged)
      playMove(move, move.color)
    },
    clear: () => input.clear(),
  }
}
