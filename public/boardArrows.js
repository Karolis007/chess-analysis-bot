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
  const length = Math.hypot(endX - x, endY - y)
  const angle = (Math.atan2(endY - y, endX - x) * 180) / Math.PI
  const neck = length - 0.39
  const path = svg('path')
  path.dataset.from = from
  path.dataset.to = to
  path.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + angle + ')')
  path.setAttribute(
    'd',
    ['M .3 -.1 H', neck, 'V -.26 L', length, '0 L', neck, '.26 V .1 H .3 Z'].join(' '),
  )
  return path
}

export function drawArrows(root, board, move, flip) {
  const arrows = tacticalArrows(board, move)
  if (!arrows.length) return
  const layer = svg('svg')
  layer.classList.add('tactics')
  layer.setAttribute('viewBox', '0 0 8 8')
  layer.setAttribute('aria-hidden', 'true')
  for (const arrow of arrows) {
    layer.append(shape(arrow, flip))
    for (const square of arrow.highlights)
      root.querySelector('[data-square="' + square + '"]').classList.add('threatened')
  }
  root.append(layer)
}
