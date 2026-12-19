import { $ } from './ui.js'
import { score } from './engine.js'

const marked = ['Inaccuracy', 'Mistake', 'Miss', 'Blunder', 'Brilliant', 'Great', 'Tricky']
let frame, progress, target, lastTime, points, colors
let selected = 0

function hideMarker() {
  $('trendMarker').hidden = $('trendTip').hidden = true
}

function selectPosition(index, position, visible = true) {
  selected = index
  const canvas = $('trend')
  const move = position.move
  const name = move
    ? move.before.split(' ')[5] + (move.color === 'w' ? '. ' : '... ') + move.san
    : 'Start'
  const point = points[index]
  const value = point?.score ?? '…'
  canvas.setAttribute('aria-valuenow', index)
  canvas.setAttribute('aria-valuetext', name + ', ' + value)
  if (!visible) return
  const marker = $('trendMarker')
  const tip = $('trendTip')
  const x = index / Number(canvas.getAttribute('aria-valuemax'))
  marker.hidden = tip.hidden = false
  marker.style.left = x * 100 + '%'
  marker.classList.toggle('pending', !point)
  if (point) marker.style.setProperty('--level', (point.y / canvas.height) * 100 + '%')
  $('trendMove').textContent = name
  $('trendScore').textContent = value
  const half = tip.offsetWidth / 2
  tip.style.left = `clamp(${half}px, ${x * 100}%, 100% - ${half}px)`
}

function enableNavigation(canvas, positions, pick) {
  const last = positions.length - 1
  const atPointer = (event) => {
    const { left, width } = canvas.getBoundingClientRect()
    return Math.max(0, Math.min(last, Math.round(((event.clientX - left) / width) * last)))
  }
  const show = (index) => selectPosition(index, positions[index])
  canvas.setAttribute('aria-valuemax', last)
  selectPosition(selected, positions[selected], !$('trendTip').hidden)
  canvas.onpointermove = (event) => show(atPointer(event))
  canvas.onpointerleave = canvas.onblur = hideMarker
  canvas.onfocus = () => show(selected)
  canvas.onclick = (event) => pick(event.detail ? atPointer(event) : selected)
  canvas.onkeydown = (event) => {
    const keys = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: last }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      return pick(selected)
    }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    show(Math.max(0, Math.min(last, keys[event.key])))
  }
}

export function resetTrend() {
  selected = 0
  hideMarker()
  cancelAnimationFrame(frame)
  frame = 0
  progress = target = lastTime = 0
  points = []
  paint()
}

export function drawTrend(positions, results, pick) {
  const canvas = $('trend')
  const missing = results.findIndex((lines) => !lines?.[0])
  const count = missing < 0 ? results.length : missing
  const dx = canvas.width / (positions.length - 1)
  // A later position can finish first. Reveal only the continuous part of the game.
  points = results.slice(0, count).map(([line], i) => ({
    x: i * dx,
    score: score(line),
    y: canvas.height * (0.5 - 0.46 * Math.tanh(line.cp / 450)),
    label: $('ply' + i)?.title,
  }))
  enableNavigation(canvas, positions, pick)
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
