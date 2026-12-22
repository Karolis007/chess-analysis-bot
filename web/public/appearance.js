// Kept free of other app imports so any board module can use it.
const $ = (id) => document.getElementById(id)
function el(type, text = '', cls = '') {
  const node = document.createElement(type)
  node.textContent = text
  node.className = cls
  return node
}

// Piece sets from the Lichess project (see README for authors and licenses).
// "cburnett" is the original set that lives directly in /pieces.
export const pieceSets = {
  cburnett: 'Classic',
  staunty: 'Staunty',
  california: 'California',
  cardinal: 'Cardinal',
  maestro: 'Maestro',
  tatiana: 'Tatiana',
  merida: 'Merida',
  alpha: 'Alpha',
  leipzig: 'Leipzig',
  companion: 'Companion',
  chessnut: 'Chessnut',
  icpieces: 'IC Pieces',
  fantasy: 'Fantasy',
  celtic: 'Celtic',
  spatial: 'Spatial',
  pirouetti: 'Pirouetti',
  papercut: 'Papercut',
  totoy: 'Totoy',
  firi: 'Firi',
  'kiwen-suwi': 'Kiwen Suwi',
  rhosgfx: '8-Bit',
  pixel: 'Pixel',
  shapes: 'Shapes',
  letter: 'Letters',
}

const grain = (tone) =>
  `repeating-linear-gradient(97deg, ${tone} 0 2px, transparent 2px 7px, ${tone} 7px 8px, transparent 8px 15px)`
// light, dark, optional texture laid over both colors.
export const boards = {
  tempo: { label: 'Tempo', light: '#e7e7d6', dark: '#719d92' },
  green: { label: 'Green', light: '#eeeed5', dark: '#7a9b57' },
  brown: { label: 'Brown', light: '#f0d9b5', dark: '#b58863' },
  blue: { label: 'Blue', light: '#dee3e6', dark: '#8ca2ad' },
  ocean: { label: 'Ocean', light: '#d6e6ee', dark: '#4f7fa0' },
  purple: { label: 'Purple', light: '#e9e1f3', dark: '#8a76b8' },
  coral: { label: 'Coral', light: '#f5e4da', dark: '#d1826d' },
  cherry: { label: 'Cherry', light: '#f2dcdc', dark: '#ad5757' },
  sand: { label: 'Sand', light: '#f3e8cc', dark: '#c8a46a' },
  ice: { label: 'Icy Sea', light: '#ebf3f7', dark: '#9cbdd2' },
  gray: { label: 'Gray', light: '#dcdcdc', dark: '#8b8f93' },
  night: { label: 'Midnight', light: '#5d6b78', dark: '#323c46' },
  walnut: {
    label: 'Walnut',
    light: '#d9b48a',
    dark: '#8a5a36',
    texture: grain('#00000012'),
  },
  maple: { label: 'Maple', light: '#f4dfb8', dark: '#c99a5e', texture: grain('#7a4a1a10') },
  slate: { label: 'Slate', light: '#b9c3c9', dark: '#5f6d75', texture: grain('#ffffff0d') },
}
export const speeds = { 0: 'None', 120: 'Fast', 205: 'Default', 340: 'Slow' }

const defaults = {
  pieces: 'cburnett',
  board: 'tempo',
  coordinates: 'on',
  highlight: 'on',
  legal: 'on',
  speed: '205',
}
const key = 'tempo.appearance'
const valid = {
  pieces: pieceSets,
  board: boards,
  speed: speeds,
  coordinates: { on: 1, off: 1 },
  highlight: { on: 1, off: 1 },
  legal: { on: 1, off: 1 },
}

function load() {
  let stored = {}
  try {
    stored = JSON.parse(localStorage.getItem(key)) || {}
  } catch {}
  const kept = Object.entries(stored).filter(([k, v]) => valid[k] && v in valid[k])
  return { ...defaults, ...Object.fromEntries(kept) }
}
const look = load()

export const pieceSrc = (code, set = look.pieces) =>
  set === 'cburnett' ? 'pieces/' + code + '.svg' : 'pieces/set-' + set + '-' + code + '.svg'
export const moveSpeed = () => Number(look.speed)

// Make an <img> that follows the chosen piece set, now and after a change.
export function pieceImage(code) {
  const img = el('img')
  img.dataset.piece = code
  img.src = pieceSrc(code)
  img.alt = ''
  return img
}

const yellow = '#f6eb72'
function apply(root = document.documentElement) {
  const board = boards[look.board]
  const lit = (color) =>
    look.highlight === 'on' ? `color-mix(in srgb, ${color} 45%, ${yellow})` : color
  root.style.setProperty('--sq-light', board.light)
  root.style.setProperty('--sq-dark', board.dark)
  root.style.setProperty('--sq-light-lit', lit(board.light))
  root.style.setProperty('--sq-dark-lit', lit(board.dark))
  root.style.setProperty('--sq-texture', board.texture || 'none')
  root.dataset.coordinates = look.coordinates
  root.dataset.legal = look.legal
  for (const img of document.querySelectorAll('img[data-piece]')) img.src = pieceSrc(img.dataset.piece)
}
apply()

function save(name, value) {
  look[name] = value
  try {
    localStorage.setItem(key, JSON.stringify(look))
  } catch {}
  apply()
  render()
}

// The preview shows a sample middlegame with a highlighted last move and legal targets.
const sample = [
  'r...kb.r',
  'pp.nqppp',
  '..p.pn..',
  '...p....',
  '...P.B..',
  '..NBPN..',
  'PPQ..PPP',
  'R...K..R',
]
const lastMove = ['f1', 'd3']
const targets = ['e2', 'f1', 'c4', 'b5', 'a6']
function preview() {
  const grid = $('themePreview')
  grid.replaceChildren(
    ...sample.flatMap((row, r) =>
      [...row].map((ch, c) => {
        const name = 'abcdefgh'[c] + (8 - r)
        const sq = el('div', '', (r + c) % 2 ? 'green' : 'ivory')
        if (lastMove.includes(name)) sq.classList.add('lit')
        if (targets.includes(name)) sq.classList.add('target')
        if (ch !== '.') {
          const color = ch === ch.toUpperCase() ? 'w' : 'b'
          sq.dataset.side = color
          sq.append(pieceImage(color + ch.toUpperCase()))
        }
        if (!c) sq.append(el('small', 8 - r, 'rank'))
        if (r === 7) sq.append(el('small', 'abcdefgh'[c], 'file'))
        return sq
      }),
    ),
  )
}

function tile(name, value, label, art) {
  const b = el('button', '', 'pick')
  b.type = 'button'
  b.setAttribute('role', 'radio')
  b.setAttribute('aria-checked', String(look[name] === value))
  b.title = label
  b.append(art, el('span', label))
  // The list stays open so several looks can be tried in a row.
  b.onclick = () => save(name, value)
  return b
}
// Which card's list is open: 'pieces', 'board' or null.
let expanded = null
function card(id, list, name) {
  const open = expanded === name
  $(id).setAttribute('aria-expanded', String(open))
  $(list).hidden = !open
}
function pieceArt(set) {
  const art = el('span', '', 'art')
  for (const code of ['wN', 'bQ']) {
    const img = el('img')
    img.src = pieceSrc(code, set)
    img.alt = ''
    img.loading = 'lazy'
    art.append(img)
  }
  return art
}
function boardArt(board) {
  const art = el('span', '', 'art swatch')
  for (const tone of ['light', 'dark', 'dark', 'light']) {
    const cell = el('i')
    cell.style.background = board.texture + ', ' + board[tone]
    if (!board.texture) cell.style.background = board[tone]
    art.append(cell)
  }
  return art
}
function segmented(id, name, entries) {
  const group = $(id)
  group.replaceChildren(
    ...entries.map(([value, label]) => {
      const b = el('button', label)
      b.type = 'button'
      b.setAttribute('aria-pressed', String(look[name] === value))
      b.onclick = () => save(name, value)
      return b
    }),
  )
}
function render() {
  if (!$('theme').open) return
  preview()
  const scrolled = [$('pieceSets').scrollTop, $('boardThemes').scrollTop]
  $('pieceSets').replaceChildren(
    ...Object.entries(pieceSets).map(([set, label]) => tile('pieces', set, label, pieceArt(set))),
  )
  $('boardThemes').replaceChildren(
    ...Object.entries(boards).map(([id, board]) => tile('board', id, board.label, boardArt(board))),
  )
  $('pieceSets').scrollTop = scrolled[0]
  $('boardThemes').scrollTop = scrolled[1]
  $('pieceName').textContent = pieceSets[look.pieces]
  $('boardName').textContent = boards[look.board].label
  $('pieceArt').replaceChildren(...pieceArt(look.pieces).childNodes)
  $('boardArt').replaceChildren(boardArt(boards[look.board]))
  card('pieceCard', 'pieceSets', 'pieces')
  card('boardCard', 'boardThemes', 'board')
  const onOff = [
    ['on', 'On'],
    ['off', 'Off'],
  ]
  segmented('coordinateChoice', 'coordinates', onOff)
  segmented('highlightChoice', 'highlight', onOff)
  segmented('legalChoice', 'legal', onOff)
  segmented('speedChoice', 'speed', Object.entries(speeds))
}

export function setupAppearance() {
  const gear = $('gear')
  const menu = $('gearMenu')
  const theme = $('theme')
  const toggle = (open) => {
    menu.hidden = !open
    gear.setAttribute('aria-expanded', String(open))
  }
  gear.onclick = (e) => {
    e.stopPropagation()
    toggle(menu.hidden)
  }
  document.addEventListener('click', (e) => {
    if (!menu.hidden && !menu.contains(e.target)) toggle(false)
  })
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    toggle(false)
    gear.focus()
  })
  $('openTheme').onclick = () => {
    toggle(false)
    theme.showModal()
    render()
  }
  for (const [id, name] of [
    ['pieceCard', 'pieces'],
    ['boardCard', 'board'],
  ])
    $(id).onclick = () => {
      expanded = expanded === name ? null : name
      render()
      if (expanded) $(id).nextElementSibling.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' })
    }
  theme.addEventListener('close', () => (expanded = null))
  // Escape or a click outside the open list closes just the list, not the whole modal.
  theme.addEventListener('cancel', (e) => {
    if (!expanded) return
    e.preventDefault()
    expanded = null
    render()
  })
  theme.addEventListener('click', (e) => {
    // A picked tile is re-rendered before this runs, so a detached target counts as inside.
    if (expanded && e.target.isConnected && !e.target.closest('.cardWrap')) {
      expanded = null
      render()
    }
  })
  $('closeTheme').onclick = () => theme.close()
  $('resetTheme').onclick = () => {
    Object.assign(look, defaults)
    save('pieces', defaults.pieces)
  }
  theme.addEventListener('click', (e) => {
    if (e.target === theme) theme.close()
  })
}
