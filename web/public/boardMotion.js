import { moveSpeed } from './appearance.js'

function slide(root, from, to, reverse) {
  const square = (name) => root.querySelector('[data-square="' + name + '"]')
  const origin = square(reverse ? to : from)
  const target = square(reverse ? from : to)
  const piece = target.querySelector('img')
  const start = origin.getBoundingClientRect()
  const end = target.getBoundingClientRect()
  const transform = 'translate(' + (start.x - end.x) + 'px,' + (start.y - end.y) + 'px)'
  piece.animate([{ transform, zIndex: 2 }, { transform: 'none', zIndex: 2 }], {
    duration: moveSpeed(),
    easing: 'cubic-bezier(.25,.65,.3,1)',
  })
}

export function animateMove(root, previous, current) {
  if (!moveSpeed() || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const reverse = previous.move?.before === current.fen
  if (!reverse && current.move?.before !== previous.fen) return
  const move = reverse ? previous.move : current.move
  slide(root, move.from, move.to, reverse)
  const rank = move.from[1]
  if (move.flags.includes('k')) slide(root, 'h' + rank, 'f' + rank, reverse)
  if (move.flags.includes('q')) slide(root, 'a' + rank, 'd' + rank, reverse)
}
