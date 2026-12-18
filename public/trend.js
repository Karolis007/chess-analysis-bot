import { $ } from './ui.js'

const marked = ['Inaccuracy', 'Mistake', 'Miss', 'Blunder', 'Brilliant', 'Great', 'Tricky']
let frame, progress, target, lastTime, points, colors

export function resetTrend() {
  cancelAnimationFrame(frame)
  frame = 0
  progress = target = lastTime = 0
  points = []
  paint()
}

export function drawTrend(length, results) {
  const canvas = $('trend')
  const missing = results.findIndex((lines) => !lines?.[0])
  const count = missing < 0 ? results.length : missing
  const dx = canvas.width / (length - 1)
  // A later position can finish first. Reveal only the continuous part of the game.
  points = results.slice(0, count).map(([line], i) => ({
    x: i * dx,
    y: canvas.height * (0.5 - 0.46 * Math.tanh(line.cp / 450)),
    label: $('ply' + i)?.title,
  }))
  colors = new Map(
    marked.map((label) => [
      label,
      getComputedStyle(document.querySelector('#counts b.' + label)).color,
    ]),
  )
  target = points.at(-1)?.x || 0
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) progress = target
  if (progress >= target) return paint()
  if (!frame) frame = requestAnimationFrame(advance)
}

function advance(now) {
  frame = 0

  const elapsed = lastTime ? Math.min(now - lastTime, 50) : 16
  const width = $('trend').width
  progress = Math.min(target, progress + (elapsed * width) / 1250)
  paint()
  lastTime = progress < target ? now : 0
  if (lastTime) frame = requestAnimationFrame(advance)
}

function paint() {
  const canvas = $('trend')
  const ctx = canvas.getContext('2d')
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#434f55'
  ctx.fillRect(0, height / 2, width, 2)
  if (points.length < 2) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, progress, height)
  ctx.clip()
  ctx.beginPath()
  ctx.moveTo(0, height)
  for (const { x, y } of points) ctx.lineTo(x, y)
  ctx.lineTo(target, height)
  ctx.fillStyle = '#e7eee9'
  ctx.fill()
  for (const { x, y, label } of points) {
    if (!colors.has(label)) continue
    ctx.fillStyle = colors.get(label)
    ctx.beginPath()
    ctx.arc(x, y, 7, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
