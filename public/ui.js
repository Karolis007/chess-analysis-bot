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
export function icons() {
  lucide.createIcons({ attrs: { 'aria-hidden': 'true', 'stroke-width': 1.85 } })
}
function flag(code) {
  const emoji = String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)))
  const img = el('img', '', 'flag')
  img.alt = emoji
  img.title = new Intl.DisplayNames(['en'], { type: 'region' }).of(code)
  img.src = '/flags/' + code.toLowerCase() + '.svg'
  img.onerror = () => img.replaceWith(el('span', emoji))
  return img
}
export function player(id, data, black, other) {
  const result = data.result === 'win' ? '1' : other.result === 'win' ? '0' : '½'
  const avatar = el('span', data.username[0].toUpperCase(), 'avatar ' + (black ? 'dark' : ''))
  if (data.avatar) {
    const picture = el('img', '', 'portrait')
    picture.alt = ''
    picture.referrerPolicy = 'no-referrer'
    picture.onerror = () => picture.remove()
    picture.src = data.avatar
    avatar.append(picture)
  }
  $(id).replaceChildren(
    avatar,
    el('b', data.username),
    ...(data.country ? [flag(data.country)] : []),
    ...(data.rating ? [el('span', data.rating, 'elo')] : []),
    el('strong', result),
  )
}
export function draw(board, move, flip) {
  const squares = board.board().flat()
  if (flip) squares.reverse()
  const tiles = squares.map((p, i) => {
    const col = i % 8,
      row = Math.floor(i / 8),
      file = 'abcdefgh'[flip ? 7 - col : col],
      rank = flip ? row + 1 : 8 - row
    const sq = el('div', '', (row + col) % 2 ? 'green' : 'ivory')
    sq.dataset.square = file + rank
    if (p) sq.dataset.side = p.color
    if ([move?.from, move?.to].includes(file + rank)) sq.classList.add('lit')
    if (p) {
      const img = el('img')
      img.src = 'pieces/' + p.color + p.type.toUpperCase() + '.svg'
      img.draggable = false
      img.alt = ''
      sq.append(img)
    }
    if (!col) sq.append(el('small', rank, 'rank'))
    if (row === 7) sq.append(el('small', file, 'file'))
    return sq
  })
  $('board').replaceChildren(...tiles)
  $('board').ariaLabel = 'Position ' + board.fen()
}
export function renderLines(lines, choose, selected) {
  $('lines').replaceChildren(
    ...lines.map(({ san, score }, i) => {
      const row = button('', () => choose(i), i === selected ? 'chosen' : '')
      row.append(
        el('small', i + 1),
        el('b', san[0]),
        el('span', san.slice(1).join('  ')),
        el('strong', score),
      )
      row.title = 'Preview ' + san.join(' ')
      return row
    }),
  )
}
export function moveList(positions, jump) {
  $('moves').replaceChildren()
  positions.slice(1).forEach(({ move }, i) => {
    const n = Number(move.before.split(' ')[5])
    if (move.color === 'w' || !i) {
      const row = el('div')
      row.append(el('small', n + '.'))
      if (move.color === 'b') row.append(el('span'))
      $('moves').append(row)
    }
    const b = button(move.san, () => jump(i + 1))
    b.id = 'ply' + (i + 1)
    $('moves').lastChild.append(b)
  })
}
