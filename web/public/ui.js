import { grades } from './stats.js'
import { drawArrows } from './boardArrows.js'
import { animateMove } from './boardMotion.js'
import { gradeIcon } from './gradeIcons.js'
import { watchLines, peekLines } from './boardPeek.js'
import { pieceImage } from './appearance.js'
import { formatClock, formatTime } from './moveTimes.js'

export function symbol(label) {
  const icon = el('i', '', 'symbol ' + label)
  icon.ariaHidden = 'true'
  icon.append(gradeIcon(label) || el('strong', grades[label]))
  return icon
}
export const $ = (id) => document.getElementById(id)
export function el(type, text = '', cls = '') {
  const node = document.createElement(type)
  node.textContent = text
  node.className = cls
  return node
}
export function button(label, handler, cls) {
  const b = el('button', label, cls)
  b.onclick = handler
  return b
}
// The page scrolls on <html> in a browser and on <body> in the desktop app.
export function toTop() {
  document.documentElement.scrollTop = document.body.scrollTop = 0
}
export function icons() {
  lucide.createIcons({ attrs: { 'aria-hidden': 'true', 'stroke-width': 1.85 } })
}
export function flag(code) {
  const emoji = String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)))
  const img = el('img', '', 'flag')
  img.alt = emoji
  img.title = new Intl.DisplayNames(['en'], { type: 'region' }).of(code)
  img.src = '/flags/' + code.toLowerCase() + '.svg'
  img.onerror = () => img.replaceWith(el('span', emoji))
  return img
}
export function profileTarget(node, username) {
  node.dataset.profile = username
  node.tabIndex = 0
  node.setAttribute('role', 'button')
  node.ariaLabel = 'Player dashboard for ' + username
  node.title = 'View ' + username + '’s dashboard'
  return node
}
export function playerAvatar(data, black) {
  const avatar = el('span', data.username[0].toUpperCase(), 'avatar ' + (black ? 'dark' : ''))
  if (data.avatar) {
    const picture = el('img', '', 'portrait')
    picture.alt = ''
    picture.referrerPolicy = 'no-referrer'
    picture.onerror = () => picture.remove()
    picture.src = data.avatar
    avatar.append(picture)
  }
  return profileTarget(avatar, data.username)
}
function captureRow(pieces, color) {
  const row = el('span', '', 'captures')
  const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }
  const labels = []
  for (const type of Object.keys(names)) {
    const count = pieces.filter((piece) => piece === type).length
    if (!count) continue
    labels.push(count + ' ' + names[type] + (count > 1 ? 's' : ''))
    for (let i = 0; i < count; i++) {
      const img = pieceImage(color + type.toUpperCase())
      if (i) img.classList.add('stacked')
      row.append(img)
    }
  }
  row.role = 'img'
  row.ariaLabel = 'Captured ' + labels.join(', ')
  return row
}
export function player(id, game, color, { pieces, seconds }) {
  const black = color === 'b'
  const data = black ? game.black : game.white
  const other = black ? game.white : game.black
  const result = data.result === 'win' ? '1' : other.result === 'win' ? '0' : '½'
  const details = el('div', '', 'playerDetails')
  const name = el('div', '', 'playerName')
  name.append(profileTarget(el('b', data.username), data.username))
  if (data.country) name.append(flag(data.country))
  if (data.rating) name.append(el('span', data.rating, 'elo'))
  details.append(name)
  if (pieces.length) details.append(captureRow(pieces, black ? 'w' : 'b'))
  $(id).replaceChildren(playerAvatar(data, black), details, el('strong', result))
  if (seconds != null) {
    const clock = el('span', formatClock(seconds), 'gameClock ' + color)
    clock.title = data.username + ' · Time remaining after the selected game move'
    clock.setAttribute('role', 'timer')
    clock.ariaLabel = data.username + ' time remaining'
    $(id).append(clock)
  }
}
let previous = {}
export function draw(board, move, flip, { label, dragged } = {}) {
  const root = $('board')
  const fen = board.fen()
  if (previous.fen !== fen || previous.flip !== flip) {
    root.replaceChildren(...tilesFor(board, move, flip))
    if (!dragged && previous.flip === flip) animateMove(root, previous, { fen, move })
    if (move) drawArrows(root, board, move, flip)
    root.ariaLabel = 'Position ' + fen
  }
  previous = { fen, move, flip }
  const old = root.querySelector('.symbol')
  if (old?.title === label) return
  old?.remove()
  if (!label || !move) return
  const badge = symbol(label)
  badge.title = label
  root.querySelector('[data-square="' + move.to + '"]').append(badge)
}

export function tilesFor(board, move, flip) {
  const squares = board.board().flat()
  if (flip) squares.reverse()
  return squares.map((p, i) => {
    const col = i % 8,
      row = Math.floor(i / 8),
      file = 'abcdefgh'[flip ? 7 - col : col],
      rank = flip ? row + 1 : 8 - row
    const sq = el('div', '', (row + col) % 2 ? 'green' : 'ivory')
    sq.dataset.square = file + rank
    if (p) sq.dataset.side = p.color
    if ([move?.from, move?.to].includes(file + rank)) sq.classList.add('lit')
    if (p) {
      const img = pieceImage(p.color + p.type.toUpperCase())
      img.draggable = false
      sq.append(img)
    }
    if (!col) sq.append(el('small', rank, 'rank'))
    if (row === 7) sq.append(el('small', file, 'file'))
    return sq
  })
}
// Chess.com-style verdict: the played move, and the engine's best move under it when they differ.
// Each row carries a short hoverable continuation, e.g. "g3 is a blunder 18... g5 19. Kh1".
export function playedMove(move, label, score, best, reply) {
  watch()
  $('played').hidden = !move
  if (!move) return
  const shown = [{ moves: [move, ...(reply?.moves || [])] }]
  const rows = [verdict(score, label, move.san + (label ? verdictText(label) : ''), shown[0])]
  if (best && best.moves[0].lan !== move.lan && label !== 'Book') {
    shown.push({ moves: best.moves })
    rows.push(verdict(best.score, 'Best', best.moves[0].san + ' is best', shown[1], best.evaluation?.cp))
  }
  rows.forEach((row, i) => (row.dataset.line = i))
  $('played').replaceChildren(...rows)
  peekLines($('played'), shown)
}
function verdictText(label) {
  if (label === 'Book') return ' is a book move'
  const article = { Inaccuracy: 'an ', Mistake: 'a ', Blunder: 'a ', Miss: 'a ' }[label] || ''
  return ' is ' + article + label.toLowerCase()
}
function verdict(score, label, text, { moves }, cp) {
  const row = el('div', '', 'verdict')
  const words = el('b', '', label)
  if (label) words.append(symbol(label))
  words.append(text)
  row.append(evalBadge(score, cp), words)
  if (moves.length > 1) row.append(lineText(moves.slice(0, 4), 1))
  return row
}
function evalBadge(score, cp) {
  const black = cp < 0 || /^[−-]|^0-1/.test(score)
  return el('strong', score, black ? 'eval black' : 'eval')
}
// Expanded lines stay open while the engine deepens, until the position changes.
const open = { fen: null, rows: new Set() }
export function renderLines(lines, choose, selected) {
  watch()
  const fen = lines[0]?.moves?.[0]?.before
  if (fen !== open.fen) Object.assign(open, { fen, rows: new Set() })
  const shown = lines.map((line, i) => ({
    ...line,
    moves: open.rows.has(i) && line.full ? line.full() : line.moves || [],
  }))
  $('lines').replaceChildren(
    ...shown.map(({ san, score, moves, evaluation, full }, i) => {
      const row = button('', () => choose(i), i === selected ? 'chosen' : '')
      row.dataset.line = i
      row.classList.toggle('open', open.rows.has(i))
      row.append(evalBadge(score, evaluation?.cp), lineText(moves))
      if (full) row.append(toggle(i, () => renderLines(lines, choose, selected)))
      row.ariaLabel = 'Preview ' + san.join(' ')
      return row
    }),
  )
  peekLines($('lines'), shown)
}
function toggle(i, redraw) {
  const expanded = open.rows.has(i)
  const node = el('span', '', 'more')
  node.role = 'button'
  node.tabIndex = 0
  node.ariaLabel = expanded ? 'Hide full line' : 'Show full line'
  node.ariaExpanded = String(expanded)
  node.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  const flip = (e) => {
    e.stopPropagation()
    e.preventDefault()
    expanded ? open.rows.delete(i) : open.rows.add(i)
    redraw()
  }
  node.onclick = flip
  node.onkeydown = (e) => ['Enter', ' '].includes(e.key) && flip(e)
  return node
}
// Chess.com-style line: "1... e6 2. d4 d5" with piece figurines.
function lineText(moves, from = 0) {
  const text = el('span', '', 'pv')
  moves.forEach((move, i) => {
    if (i < from) return
    const n = move.before.split(' ')[5]
    if (move.color === 'w') text.append(el('small', n + '.'))
    else if (i === from) text.append(el('small', n + '...'))
    text.append(sanNode(move, i))
  })
  return text
}
function sanNode(move, ply) {
  const node = el('em')
  node.dataset.ply = ply
  const piece = /^[KQRBN]/.test(move.san) ? move.san[0] : ''
  if (piece) {
    const img = el('img')
    img.src = 'pieces/w' + piece + '.svg'
    img.alt = piece
    node.append(img)
  }
  node.append(move.san.slice(piece ? 1 : 0))
  return node
}
let watching = false
function watch() {
  if (watching) return
  watching = true
  const flipped = () => !!previous.flip
  watchLines($('lines'), flipped)
  watchLines($('played'), flipped)
}
let firstMove
export function moveList(positions, jump) {
  $('moves').replaceChildren()
  positions.slice(1).forEach(({ move }, i) => {
    const n = Number(move.before.split(' ')[5])
    if (move.color === 'w' || !i) {
      const row = el('div', '', 'turn')
      row.append(el('small', n + '.'))
      if (move.color === 'b') row.append(el('span'))
      $('moves').append(row)
    }
    const b = button(move.san, () => jump(i + 1))
    b.id = 'ply' + (i + 1)
    if (!i) firstMove = b
    $('moves').lastChild.append(b)
  })
  timeColumn(positions)
  openingName(positions)
}
// Head the move list with the game's opening, by its deepest named line.
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
async function openingName(positions) {
  $('opening').textContent = 'Moves'
  if (positions[0].fen !== START) return
  const { default: names } = await import('./openingNames.js')
  if ($('ply1') !== firstMove) return
  let name, san = ''
  for (const { move } of positions.slice(1, 41)) {
    san = (san + ' ' + move.san).trim()
    name = names[san] ?? name
  }
  $('opening').textContent = name || 'Moves'
  $('opening').title = name || ''
}
// Chess.com-style bars: how long each side spent on the moves in a row.
function timeColumn(positions) {
  const spent = positions.map((p) => p?.spent)
  if (!spent.some((t) => t != null)) return
  const longest = Math.max(1, ...spent.filter((t) => t != null))
  for (const row of $('moves').querySelectorAll(':scope > .turn')) {
    const plies = [...row.querySelectorAll(':scope > button')].map((b) => Number(b.id.slice(3)))
    const cell = el('div', '', 'times')
    for (const side of ['w', 'b']) {
      const ply = plies.find((i) => positions[i].move.color === side)
      const line = el('span', '', 'time ' + side)
      if (spent[ply] != null) {
        const bar = el('i')
        bar.style.width = Math.max(3, (100 * spent[ply]) / longest) + '%'
        line.append(bar, el('small', formatTime(spent[ply])))
      }
      cell.append(line)
    }
    row.append(cell)
  }
}
