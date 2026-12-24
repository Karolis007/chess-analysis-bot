// Shows how the training scan is going: a card on the Training page and a badge on the
// sidebar's Training button, so it stays visible from every page.
import { $, el, button } from './ui.js'
import { period, inRange } from './trainingHistory.js'

const plural = (n) => n + ' game' + (n === 1 ? '' : 's')

// The chosen dates are scanned first. Older games follow, so count everything once those are done.
function tally(queue) {
  const range = period(queue.range)
  const all = [...queue.games.values()]
  const chosen = all.filter((g) => inRange(g, range))
  const left = (games) =>
    games.some((g) => !queue.completed.has(g.id) && !queue.failed.has(g.id))
  const older = !left(chosen) && left(all)
  const games = older ? all : chosen
  const done = games.filter((g) => queue.completed.has(g.id)).length
  return { older, done, total: games.length, more: left(all) }
}

function phase(queue, { older, more }) {
  if (queue.error) return ['stopped', 'Scan paused']
  if (queue.running && queue.waiting) return ['waiting', 'Waiting for a game review']
  if (queue.running) return ['active', older ? 'Finding more puzzles' : 'Scanning your games']
  if (queue.loading) return ['active', 'Loading your games']
  if (queue.failed.size) return ['stopped', 'Some games could not be scanned']
  if (more) return ['ready', 'Ready to continue']
  return queue.archiveError ? ['stopped', 'Some games are missing'] : ['done', 'Up to date']
}

export function scanProgress(queue) {
  const counts = tally(queue)
  const [kind, title] = phase(queue, counts)
  const percent = counts.total ? Math.floor((100 * counts.done) / counts.total) : 0
  return { ...counts, kind, title, percent }
}

function detail(queue, { done, total }) {
  // Saved scans are ready before the games list has loaded.
  const parts = [total ? done + ' of ' + plural(total) + ' saved' : plural(queue.completed.size) + ' saved']
  if (queue.skipped) parts.push(queue.skipped + ' skipped')
  if (queue.failed.size) parts.push(queue.failed.size + ' failed')
  return parts.join(' · ')
}

function loader() {
  const node = el('div', '', 'scan-loader')
  node.ariaHidden = 'true'
  const piece = el('img')
  piece.src = 'pieces/wN.svg'
  piece.alt = ''
  node.append(piece)
  return node
}

/** The card is built once and updated in place, so its animation never restarts. */
export function scanCard(scan) {
  const node = $('trainingStatus')
  const title = el('b')
  const text = el('small')
  const warning = el('small', '', 'warning')
  const info = el('div', '', 'scan-info')
  const amount = el('strong')
  const action = button('', scan, 'accent')
  const meter = el('div', '', 'training-meter')
  const fill = el('span')
  meter.append(fill)
  info.append(title, text, warning)
  node.append(loader(), info, amount, action, meter)
  return {
    hide: () => (node.hidden = true),
    update(queue) {
      const state = scanProgress(queue)
      node.hidden = false
      node.dataset.state = state.kind
      title.textContent = state.title
      text.textContent = detail(queue, state)
      warning.textContent = queue.error || queue.archiveError || ''
      warning.hidden = !warning.textContent
      amount.textContent = state.percent + '%'
      amount.hidden = !queue.running || !state.total
      fill.style.width = state.percent + '%'
      action.textContent = queue.failed.size ? 'Retry failed games' : 'Continue scan'
      action.hidden =
        !!queue.error || queue.running || !(queue.failed.size || (!queue.requested && state.more))
    },
  }
}

export function scanBadge() {
  const target = $('train')
  const ring = el('i', '', 'scan-badge')
  const amount = el('span', '', 'scan-amount')
  ring.hidden = amount.hidden = true
  target.querySelector('.nav-icon').append(ring)
  target.append(amount)
  return (queue) => {
    const going = !!queue?.requested && !queue.error && (queue.running || queue.loading)
    ring.hidden = amount.hidden = !going
    if (!going) return target.removeAttribute('aria-label')
    const { kind, percent } = scanProgress(queue)
    ring.dataset.state = kind
    amount.textContent = percent + '%'
    target.ariaLabel =
      'Training · ' + (kind === 'waiting' ? 'Scan waiting at ' : 'Scanning ') + percent + '%'
  }
}
