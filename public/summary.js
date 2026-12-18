import { $, el } from './ui.js'
import { grades, phases, summarize, average } from './stats.js'

export function mark(button, move, label) {
  button.className = button.classList.contains('current') ? 'current ' + label : label
  button.title = label
  button.ariaLabel = move.san + ', ' + label
  button.firstChild.textContent = grades[label]
}
function row(name, values, cls = '') {
  const line = el('div', '', 'stat ' + cls)
  const title = el('span', name)
  if (grades[name]) title.prepend(el('i', grades[name], 'symbol ' + name))
  line.append(title, ...values)
  return line
}
function identity(p, i) {
  const name = el('b', p.username)
  name.prepend(el('i', '', 'stone ' + (i ? 'black' : '')))
  return name
}
export function setup(game) {
  const people = [game.white, game.black]
  $('players').replaceChildren(row('Players', people.map(identity), 'names'))
  if (people.some((p) => p.rating))
    $('players').append(
      row(
        'Player rating',
        people.map((p) => el('b', p.rating || '—')),
      ),
    )
  $('summary').scrollTop = 0
}
function metric(name, players) {
  return row(
    name,
    players.map(({ scores }) => {
      const values = scores[name]
      const cell = el('b', average(values))
      cell.title = values.length ? values.length + ' moves analyzed' : 'No qualifying moves analyzed'
      return cell
    }),
    name === 'Accuracy' ? 'accuracy' : '',
  )
}
export function refresh(positions, results) {
  const players = summarize(positions, results)
  $('accuracy').replaceChildren(metric('Accuracy', players))
  $('counts').replaceChildren(
    ...Object.keys(grades).map((name) =>
      row(
        name,
        players.map((p) => el('b', p.counts[name] || 0, name)),
      ),
    ),
  )
  $('advanced').replaceChildren(...phases.map((name) => metric(name, players)))
  plot(positions, results)
}
function plot(positions, results) {
  const canvas = $('trend'),
    ctx = canvas.getContext('2d')
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#434f55'
  ctx.fillRect(0, height / 2, width, 2)
  const dx = width / (positions.length - 1)
  let last
  positions.forEach((_, i) => {
    const line = results[i]?.[0]
    if (!line) {
      last = undefined
      return
    }
    const x = i * dx,
      y = height * (0.5 - 0.46 * Math.tanh(line.cp / 450))
    if (last !== undefined) {
      ctx.beginPath()
      ctx.moveTo(x - dx, height)
      ctx.lineTo(x - dx, last)
      ctx.lineTo(x, y)
      ctx.lineTo(x, height)
      ctx.fillStyle = '#e7eee9'
      ctx.fill()
      ctx.strokeStyle = '#e7eee9'
      ctx.stroke()
    }
    last = y
  })
  highlights(ctx, positions, results, dx)
}
function highlights(ctx, positions, results, dx) {
  const colors = new Map()
  for (const label of ['Inaccuracy', 'Mistake', 'Blunder']) {
    const cell = document.querySelector('#counts b.' + label)
    colors.set(label, getComputedStyle(cell).color)
  }
  positions.forEach((_, i) => {
    const color = colors.get($('ply' + i)?.title)
    if (!color) return
    const y = ctx.canvas.height * (0.5 - 0.46 * Math.tanh(results[i][0].cp / 450))
    ctx.beginPath()
    ctx.arc(i * dx, y, 7, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  })
}
