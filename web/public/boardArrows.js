import { tacticalArrows } from './tacticalArrows.js'

const svg = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag)

function center(square, flip) {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return [(flip ? 7 - file : file) + 0.5, (flip ? rank : 7 - rank) + 0.5]
}

// One viewBox unit is a square. Rotate a single filled shape to avoid
// overlapping translucent strokes at the arrowhead.
function shape({ from, to }, flip) {
  const [x, y] = center(from, flip)
  const [endX, endY] = center(to, flip)
  const dx = endX - x
  const dy = endY - y
  const knight = Math.abs(dx * dy) === 2
  const horizontal = Math.abs(dx) === 2
  const angle = knight ? Math.atan2(horizontal ? 0 : dy, horizontal ? dx : 0) : Math.atan2(dy, dx)
  const length = Math.hypot(dx, dy)
  const neck = length - 0.39
  const path = svg('path')
  path.dataset.from = from
  path.dataset.to = to
  const turn = Math.sign(horizontal ? dx * dy : -dx * dy)
  const mirror = knight && turn < 0 ? ' scale(1 -1)' : ''
  path.setAttribute('transform', `translate(${x} ${y}) rotate(${angle * 180 / Math.PI})${mirror}`)
  path.setAttribute('d', knight
    ? 'M .3 -.1 H 2.1 V .61 H 2.26 L 2 1 L 1.74 .61 H 1.9 V .1 H .3 Z'
    : `M .3 -.1 H ${neck} V -.26 L ${length} 0 L ${neck} .26 V .1 H .3 Z`)
  return path
}

function createLayer(root, name) {
  const layer = svg('svg')
  layer.classList.add(name)
  layer.setAttribute('viewBox', '0 0 8 8')
  layer.setAttribute('aria-hidden', 'true')
  root.append(layer)
  return layer
}

export function drawArrows(root, board, move, flip) {
  const arrows = tacticalArrows(board, move)
  if (!arrows.length) return
  const layer = createLayer(root, 'tactics')
  for (const arrow of arrows) {
    layer.append(shape(arrow, flip))
    for (const square of arrow.highlights)
      root.querySelector('[data-square="' + square + '"]').classList.add('threatened')
  }
}

// Engine suggestions: the top moves from this position, and the move that was best instead of the one played.
// arrows: [{ from, to, kind: 'best' | 'top', rank }]
export function drawEngineArrows(root, arrows, flip) {
  root.querySelector('.engine')?.remove()
  if (!arrows.length) return
  const layer = createLayer(root, 'engine')
  for (const arrow of arrows) {
    const path = shape(arrow, flip)
    path.classList.add(arrow.kind)
    if (arrow.kind === 'top') path.dataset.rank = arrow.rank
    layer.append(path)
  }
}

export function clearAnnotations(root) {
  root.querySelector('.annotations')?.remove()
  for (const tile of root.querySelectorAll('.marked')) tile.classList.remove('marked')
}

export function toggleAnnotation(root, tile, target) {
  if (!target) return
  if (target === tile) return tile.classList.toggle('marked')
  const from = tile.dataset.square
  const to = target.dataset.square
  const layer = root.querySelector('.annotations') || createLayer(root, 'annotations')
  const existing = layer.querySelector(`[data-from="${from}"][data-to="${to}"]`)
  if (existing) return existing.remove()
  const flip = root.firstElementChild.dataset.square === 'h1'
  layer.append(shape({ from, to }, flip))
}
