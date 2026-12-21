import { queuedProfile } from './archive.js'
import { savedAccuracy } from './reviewCache.js'
import { el, button, flag, profileTarget } from './ui.js'

const SPEED_ICONS = {
  bullet:
    '<path d="M15.5 3.2c2.3-.6 4.6-.4 5.3.3.7.7.9 3 .3 5.3l-8.6 8.6-5.6-5.6z"/><path d="m5.6 13.1 5.3 5.3-2.1 2.1a1 1 0 0 1-1.4 0l-3.9-3.9a1 1 0 0 1 0-1.4z"/>',
  blitz: '<path d="M13.6 2 4.5 13.6h6.3L9.6 22l9.9-12.4h-6.4z"/>',
  rapid:
    '<path d="M9.5 1.5h5v2h-5z"/><path fill-rule="evenodd" d="M12 4.5a8.75 8.75 0 1 1 0 17.5 8.75 8.75 0 0 1 0-17.5Zm-1 3.5v5.7l4.6 2.7 1-1.7-3.6-2.1V8z"/>',
  daily:
    '<circle cx="12" cy="12" r="4.6"/><path d="M11 1.5h2v3.6h-2zm0 17.4h2v3.6h-2zM1.5 11h3.6v2H1.5zm17.4 0h3.6v2h-3.6zM4.2 5.6l1.4-1.4 2.6 2.6-1.4 1.4zm11.6 11.6 1.4-1.4 2.6 2.6-1.4 1.4zM4.2 18.4l2.6-2.6 1.4 1.4-2.6 2.6zM15.8 6.8l2.6-2.6 1.4 1.4-2.6 2.6z"/>',
}

function speedIcon(timeClass) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('speed', timeClass)
  svg.innerHTML = SPEED_ICONS[timeClass] || SPEED_ICONS.rapid
  return svg
}

// "180+2" -> "3 + 2", "600" -> "10 min", "1/86400" -> "1 day"
export function clockLabel(control = '') {
  if (control.includes('/')) {
    const days = Math.round(Number(control.split('/')[1]) / 86400)
    return days + (days === 1 ? ' day' : ' days')
  }
  const [base, increment] = control.split('+').map(Number)
  if (!Number.isFinite(base)) return ''
  const minutes = base >= 60 ? String(+(base / 60).toFixed(1)) : null
  if (increment) return (minutes ?? base + 's') + ' + ' + increment
  return minutes ? minutes + ' min' : base + ' sec'
}

// The archive only has post-game ratings, so a game's rating change is the
// difference from the player's previous game in the same pool.
export function ratingChanges(games) {
  const changes = new Map()
  const newer = new Map()
  for (const g of [...games].sort((a, b) => a.end_time - b.end_time)) {
    const pool = g.rules + '/' + g.time_class
    const self = g.flip ? g.black : g.white
    const previous = newer.get(pool)
    if (previous != null && g.rated !== false) changes.set(g, self.rating - previous)
    if (g.rated !== false) newer.set(pool, self.rating)
  }
  return changes
}

function delta(value, estimated) {
  if (value == null) return el('span', '', 'delta')
  const text = value > 0 ? '+' + value : value === 0 ? '±0' : '−' + Math.abs(value)
  const node = el('span', text, 'delta ' + (value > 0 ? 'up' : value < 0 ? 'down' : ''))
  if (estimated) node.title = 'Estimated from your rating change'
  return node
}

function avatar(data) {
  const box = el('span', data.username[0].toUpperCase(), 'face')
  box.dataset.user = data.username.toLowerCase()
  return box
}

function playerLine(data, color, change, estimated) {
  const line = el('span', '', 'who')
  line.append(
    profileTarget(avatar(data), data.username),
    el('i', '', 'side ' + color),
    profileTarget(el('b', data.username), data.username),
    el('span', data.rating ? '(' + data.rating + ')' : '', 'rating'),
    el('span', '', 'country'),
    delta(change, estimated),
  )
  return line
}

function resultMark(outcome) {
  // Drawn as SVG strokes so the symbol sits exactly in the middle of its square.
  const strokes = { Win: 'M5 10h10M10 5v10', Loss: 'M5 10h10', Draw: 'M5 7.5h10M5 12.5h10' }
  const mark = el('span', '', 'result ' + outcome)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 20 20')
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = '<path d="' + strokes[outcome] + '"/>'
  mark.append(svg)
  mark.title = outcome
  return mark
}

function accuracyCell(g, supported) {
  const saved = supported && savedAccuracy(g.url)
  if (!saved) {
    const cta = el('b', supported ? 'Analyze →' : g.rules, 'cta')
    return cta
  }
  const cell = el('span', '', 'scores')
  cell.title = 'Accuracy from your review'
  cell.append(...saved.map((text) => el('b', text)))
  return cell
}

export function gameRow(g, change, select) {
  const supported = g.rules === 'chess' && !!g.pgn
  const row = el('div', '', 'record')
  const action = button('', () => select(g), 'openRecord')
  action.ariaLabel = 'Analyze ' + g.white.username + ' vs ' + g.black.username
  action.disabled = !supported
  const date = new Date(g.end_time * 1000).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const speed = el('span', '', 'pace')
  speed.title = g.time_class[0].toUpperCase() + g.time_class.slice(1)
  speed.append(speedIcon(g.time_class), el('small', clockLabel(g.time_control)))
  const players = el('span', '', 'players')
  const mine = change ?? null
  const theirs = mine == null ? null : -mine
  players.append(
    playerLine(g.white, 'white', g.flip ? theirs : mine, g.flip),
    playerLine(g.black, 'black', g.flip ? mine : theirs, !g.flip),
  )
  row.append(
    speed,
    players,
    el('span', g.title, 'opening'),
    resultMark(g.outcome),
    accuracyCell(g, supported),
    el('small', date, 'date'),
    action,
  )
  watch(row, [g.white.username, g.black.username])
  return row
}

// Fetch profile pictures only for rows that scroll into view.
const seen = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue
    seen.unobserve(entry.target)
    for (const name of entry.target.players) fillProfile(name)
  }
})
function watch(row, names) {
  row.players = names
  seen.observe(row)
}
async function fillProfile(name) {
  const key = name.toLowerCase()
  const profile = await queuedProfile(name).catch(() => null)
  if (!profile) return
  for (const face of document.querySelectorAll('.record .face')) {
    if (face.dataset.user !== key || face.dataset.filled) continue
    face.dataset.filled = '1'
    if (profile.avatar) {
      const img = el('img', '', 'portrait')
      img.alt = ''
      img.referrerPolicy = 'no-referrer'
      img.onerror = () => img.remove()
      img.src = profile.avatar
      face.append(img)
    }
    const country = face.parentElement.querySelector('.country')
    if (profile.country && country && !country.childElementCount)
      country.append(flag(profile.country))
  }
}
