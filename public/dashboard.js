import { $, el, button } from './ui.js'
import { months, games, normalize, sample } from './archive.js'
import { accuracyStore } from './reviewCache.js'
import { playerStats } from './playerStats.js'

const dialog = $('dashboard')
export function setupDashboard(current, pause) {
  function activate(event) {
    const target = event.target.closest('[data-profile]')
    if (!target || event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return
    event.preventDefault()
    event.stopPropagation()
    pause()
    showDashboard(target.dataset.profile, current())
  }
  document.addEventListener('click', activate, true)
  document.addEventListener('keydown', activate, true)
  dialog.onclick = e => { if (e.target === dialog) close() }
  dialog.oncancel = e => { e.preventDefault(); close() }
}
function close() {
  const animation = dialog.animate([{opacity:1}, {opacity:0}], {
    duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 140,
  })
  animation.onfinish = () => dialog.close()
}
function showDashboard(name, current) {
  const shell = el('div', '', 'dashShell')
  const head = el('div', '', 'row')
  const identity = el('div')
  identity.append(el('small', 'Player dashboard'), el('h1', name))
  const exit = button('×', close, 'soft')
  exit.ariaLabel = 'Close dashboard'
  head.append(identity, exit)
  const status = el('p', 'Loading public games…')
  status.setAttribute('role', 'status')
  const body = el('div')
  const more = button('Load older games', () => fetchNext(), 'soft')
  more.hidden = true
  shell.append(head, status, body, more)
  dialog.replaceChildren(shell)
  dialog.showModal()
  dialog.scrollTop = 0
  const controller = new AbortController()
  dialog.onclose = () => controller.abort()
  const state = { name, body, status, more, archive: [], scores: accuracyStore(), signal: controller.signal }
  const fetchNext = () => loadDashboard(state)
  if ([sample.white.username, sample.black.username].includes(name)) {
    status.textContent = 'Opera Game · Paris, 1858'
    body.append(el('p', 'This historical player has no linked Chess.com archive.'))
  } else if (current.user === name.toLowerCase() && current.archive.length && !current.loading) {
    state.archive = current.archive
    render(state)
  } else fetchNext()
}
async function loadDashboard(state) {
  const { name, signal, status, more } = state
  more.disabled = true
  status.textContent = 'Loading public games…'
  try {
    const user = normalize(name)
    state.months ??= await months(user, signal, false)
    const batch = state.months.slice(0, 3)
    for (const month of batch) {
      const records = await games(user, month, signal)
      if (signal.aborted) return
      state.archive.push(...records)
      state.months.shift()
      render(state)
    }
    more.hidden = !state.months.length
    more.textContent = 'Load older games'
  } catch (error) {
    status.textContent = error.message
    more.hidden = false
    more.textContent = 'Retry'
  } finally {
    more.disabled = false
  }
}
const date = time => new Date(time * 1000).toLocaleDateString(undefined, { month:'short', day:'numeric', year:'numeric' })
function render(state) {
  const { archive, status, body } = state
  const standard = archive.filter(g => g.rules === 'chess')
  if (!standard.length) {
    status.textContent = 'No standard games in this period.'
    return
  }
  status.textContent = date(archive.at(-1).end_time) + ' – ' + date(archive[0].end_time)
  const speeds = [...new Set(standard.map(g => g.time_class))]
  state.speed ??= speeds[0]
  const tabs = el('div', '', 'dashSpeeds')
  for (const speed of speeds) {
    const tab = button(speed, () => { state.speed = speed; render(state) }, 'soft')
    tab.ariaPressed = String(state.speed === speed)
    tabs.append(tab)
  }
  const stats = playerStats(standard, state.speed, state.scores)
  body.replaceChildren(tabs, results(stats), plot('Rating', stats.ratings))
  if (stats.tempo.length || !stats.archived.length) body.append(plot('Tempo accuracy', stats.tempo, true))
  if (stats.archived.length) body.append(plot('Chess.com accuracy', stats.archived, true))
  body.append(el('h2', 'Most played openings'))
  for (const item of stats.top) {
    const row = el('div', '', 'row dashOpening')
    row.append(el('span', item.title), el('small', item.count + ' played · ' + Math.round(100 * item.wins / item.count) + '% wins'))
    body.append(row)
  }
}
function results({ count, outcomes }) {
  const panel = el('div', '', 'resultsPanel')
  const bar = el('div', '', 'outcomeBar')
  const labels = el('div', '', 'row')
  for (const [label, value] of Object.entries(outcomes)) {
    const part = el('span', '', label)
    part.style.width = value * 100 / count + '%'
    bar.append(part)
    labels.append(el('span', value + ' ' + label.toLowerCase() + (value === 1 ? '' : label === 'Loss' ? 'es' : 's'), label))
  }
  panel.append(el('h2', count + (count === 1 ? ' game · ' : ' games · ') + (100 * outcomes.Win / count).toFixed(1) + '% wins'), bar, labels)
  return panel
}
function plot(title, points, percent = false) {
  const card = el('div', '', 'historyPlot')
  const heading = el('div', '', 'row')
  heading.append(el('h2', title))
  card.append(heading)
  if (!points.length) {
    card.append(el('small', percent ? 'Review games in Tempo to see accuracy.' : 'No rated games in this period.'))
    return card
  }
  const values = points.map(p => p.value)
  const average = values.reduce((a,b) => a+b, 0) / values.length
  heading.append(el('b', percent ? average.toFixed(1) + '% avg' : values.at(-1) + ' · Peak ' + Math.max(...values)))
  const detail = el('small', points.length + (percent ? ' scored' : ' rated') + ' · ' + date(points[0].date) + ' – ' + date(points.at(-1).date))
  if (points.length > 1) card.append(chart(points, detail, percent))
  card.append(detail)
  return card
}
function chart(points, detail, percent) {
  const canvas = el('canvas')
  canvas.width = 1200
  canvas.height = 180
  const ctx = canvas.getContext('2d')
  const values = points.map(p => p.value)
  const min = Math.min(...values), range = Math.max(...values) - min
  const x = i => i * canvas.width / (points.length - 1)
  const y = value => range ? 164 - (value - min) * 148 / range : 90
  const color = getComputedStyle(document.documentElement).getPropertyValue(percent ? '--blue' : '--mint').trim()
  ctx.strokeStyle = color
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  values.forEach((v,i) => ctx.lineTo(x(i), y(v)))
  ctx.stroke()
  ctx.lineTo(canvas.width, 180)
  ctx.lineTo(0, 180)
  const fill = ctx.createLinearGradient(0, 0, 0, 180)
  fill.addColorStop(0, color + '45')
  fill.addColorStop(1, color + '00')
  ctx.fillStyle = fill
  ctx.fill()
  const original = detail.textContent
  canvas.onpointermove = e => {
    const point = points[Math.round(Math.min(1, Math.max(0, e.offsetX / canvas.clientWidth)) * (points.length - 1))]
    detail.textContent = date(point.date) + ' · ' + point.value + (percent ? '%' : '')
  }
  canvas.onpointerleave = () => { detail.textContent = original }
  return canvas
}
