import { $, button, el } from './ui.js'
import { pieceSrc } from './appearance.js'
import { clearAnnotations, toggleAnnotation } from './boardArrows.js'

function tileAt(e, board) {
  const tile = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-square]')
  return board.contains(tile) ? tile : null
}

function promotion(menu, moves, play) {
  const names = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }
  const choices = moves.map((move) => {
    const choice = button('', () => {
      menu.hidden = true
      play(move)
    })
    const img = el('img')
    img.src = pieceSrc(move.color + move.promotion.toUpperCase())
    img.alt = names[move.promotion]
    choice.title = 'Promote to ' + img.alt
    choice.append(img)
    return choice
  })
  menu.replaceChildren(
    ...choices,
    button('×', () => {
      menu.hidden = true
    }),
  )
  menu.hidden = false
  choices[0].focus()
}

export function boardInput(actions) {
  return new BoardInput(actions)
}
class BoardInput {
  constructor(actions) {
    this.actions = actions
    this.board = actions.board || $('board')
    this.menu = actions.menu || $('promotions')
    this.board.oncontextmenu = (e) => e.preventDefault()
    this.board.onpointerdown = (e) => this.start(e)
    this.board.onpointermove = (e) => this.move(e)
    this.board.onpointerup = (e) => this.finish(e)
    this.board.onpointercancel = () => this.clear()
    this.board.onlostpointercapture = () => {
      if (this.drag) this.clear()
    }
  }
  busy() {
    return !!this.drag || !!this.selection || !this.menu.hidden
  }
  clear() {
    const drag = this.drag
    this.drag = null
    drag?.ghost?.remove()
    if (drag && this.board.hasPointerCapture(drag.id)) this.board.releasePointerCapture(drag.id)
    this.selection = null
    for (const sq of this.board.children) sq.classList.remove('origin', 'target', 'moving')
    this.menu.hidden = true
  }
  select(sq) {
    this.clear()
    const moves = this.actions.position().moves({ square: sq.dataset.square, verbose: true })
    if (!moves.length) return
    this.selection = { sq, moves }
    sq.classList.add('origin')
    const targets = new Set(moves.map((m) => m.to))
    for (const tile of this.board.children)
      if (targets.has(tile.dataset.square)) tile.classList.add('target')
  }
  drop(tile) {
    const dragged = !!this.drag?.ghost
    const options = this.selection.moves.filter((m) => m.to === tile?.dataset.square)
    this.clear()
    if (options.length > 1)
      promotion(this.menu, options, (move) => this.actions.play(move, dragged))
    else if (options.length) this.actions.play(options[0], dragged)
  }
  start(e) {
    if (![0, 2].includes(e.button) || this.drag || !this.menu.hidden) return
    if (this.actions.disabled?.() ?? $('studio').classList.contains('overview')) return
    const tile = e.target.closest('[data-square]')
    if (!tile) return
    e.preventDefault()
    this.actions.pause()
    if (e.button === 2) {
      this.clear()
      this.drag = { id: e.pointerId, annotationStart: tile }
      this.board.setPointerCapture(e.pointerId)
      return
    }
    clearAnnotations(this.board)
    if (this.selection && tile.classList.contains('target')) return this.drop(tile)
    if (this.selection?.sq === tile) return this.clear()
    this.select(tile)
    if (!this.selection) return
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    this.board.setPointerCapture(e.pointerId)
  }
  move(e) {
    const { drag, selection } = this
    if (drag?.id !== e.pointerId) return
    if (drag.annotationStart) return
    if (!drag.ghost) {
      if (Math.hypot(drag.x - e.clientX, drag.y - e.clientY) < 5) return
      drag.ghost = selection.sq.querySelector('img').cloneNode()
      drag.ghost.className = 'dragging'
      drag.ghost.style.width = selection.sq.clientWidth + 'px'
      document.body.append(drag.ghost)
      selection.sq.classList.add('moving')
    }
    drag.ghost.style.left = e.clientX + 'px'
    drag.ghost.style.top = e.clientY + 'px'
  }
  finish(e) {
    if (this.drag?.id !== e.pointerId) return
    if (this.drag.annotationStart) {
      toggleAnnotation(this.board, this.drag.annotationStart, tileAt(e, this.board))
      this.drag = null
      return
    }
    if (!this.drag.ghost) {
      this.drag = null
      return
    }
    this.drop(tileAt(e, this.board))
  }
}
