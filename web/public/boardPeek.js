import { pieceSrc } from './appearance.js'

// Hover a move in an engine line to see a small board of the position after it.
// Each watched root (the Top moves list, the played/best verdict) keeps its own lines.
const sources = new Map()
let flipped = () => false
let pointer = null
let muted = null
const peek = document.createElement('div')
peek.id = 'peek'
peek.hidden = true
peek.ariaHidden = 'true'

export function watchLines(root, isFlipped) {
  flipped = isFlipped
  sources.set(root, [])
  document.body.append(peek)
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    pointer = { root, x: e.clientX, y: e.clientY }
    show(root, e.target)
  })
  root.addEventListener('pointerleave', () => {
    pointer = muted = null
    peek.hidden = true
  })
  // A click previews the line on the main board, so keep the popup off it until the mouse moves on.
  root.addEventListener('click', (e) => {
    peek.hidden = true
    muted = hoverKey(e.target)
  })
}
addEventListener('scroll', () => (peek.hidden = true), true)

// Lines re-render while the engine deepens; keep the preview under the cursor.
export function peekLines(root, next) {
  sources.set(root, next)
  if (pointer?.root !== root) return
  const target = document.elementFromPoint(pointer.x, pointer.y)
  target && root.contains(target) ? show(root, target) : (peek.hidden = true)
}

function show(root, target) {
  const row = target.closest('[data-line]')
  const moves = row && sources.get(root)?.[row.dataset.line]?.moves
  if (!moves?.length) return (peek.hidden = true)
  if (muted && muted === hoverKey(target)) return (peek.hidden = true)
  muted = null
  const ply = Number(target.closest('[data-ply]')?.dataset.ply || 0)
  const key = root.id + row.dataset.line + ':' + ply + ':' + moves[ply].after + flipped()
  if (peek.dataset.key !== key) render(moves, ply, key)
  peek.hidden = false
  place(row)
}

const hoverKey = (target) =>
  target.closest('[data-line]')?.dataset.line + ':' + (target.closest('[data-ply]')?.dataset.ply || 0)

function render(moves, ply, key) {
  const move = moves[ply]
  const board = document.createElement('div')
  board.className = 'peek-board'
  board.append(...squares(move, flipped()))
  const caption = document.createElement('p')
  moves.slice(0, ply + 1).forEach((m, i) => {
    const san = document.createElement(i === ply ? 'b' : 'span')
    san.textContent = m.san
    caption.append(san, ' ')
  })
  peek.replaceChildren(board, caption)
  peek.dataset.key = key
}

function squares(move, flip) {
  const rows = move.after.split(' ')[0].split('/')
  const cells = rows.flatMap((row, r) =>
    [...row.replace(/\d/g, (n) => ' '.repeat(n))].map((p, c) => cell(p, r, c, move)),
  )
  return flip ? cells.reverse() : cells
}

function cell(piece, row, col, move) {
  const name = 'abcdefgh'[col] + (8 - row)
  const sq = document.createElement('div')
  sq.className = (row + col) % 2 ? 'green' : 'ivory'
  if (name === move.from || name === move.to) sq.classList.add('lit')
  if (piece !== ' ') {
    const img = document.createElement('img')
    const color = piece === piece.toUpperCase() ? 'w' : 'b'
    img.src = pieceSrc(color + piece.toUpperCase())
    img.alt = ''
    sq.append(img)
  }
  return sq
}

function place(row) {
  const box = row.getBoundingClientRect()
  const { width, height } = peek.getBoundingClientRect()
  const gap = 12
  const left = box.left - width - gap >= 8 ? box.left - width - gap : box.right + gap
  const top = Math.min(Math.max(8, box.top + box.height / 2 - height / 2), innerHeight - height - 8)
  peek.style.left = Math.min(left, innerWidth - width - 8) + 'px'
  peek.style.top = top + 'px'
}
