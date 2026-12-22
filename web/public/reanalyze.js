// Re-analyze: keep a snapshot of the finished review, run a fresh one, and
// show what changed (accuracy, game rating, grade counts and each move's grade).
// Snapshots live in localStorage 'tempo.baselines', keyed by game.
import { accuracyFor, performance } from './accuracy.js'
import { assessment, grades, summarize } from './stats.js'
import { reviewEngine, settings, strengths, depths } from './settings.js'
import { $, el, symbol } from './ui.js'

const KEY = 'tempo.baselines'
const LIMIT = 30

function store() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {}
  } catch {
    return {}
  }
}
function write(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {}
}
export const gameId = (game, positions) =>
  game.url || 'pgn:' + positions.map((p) => p.move?.lan || '').join(' ')

export function settingsLabel() {
  const depth = settings.depth === '0' ? 'no depth limit' : 'depth ' + depths[settings.depth]
  const speed = strengths[settings.strength].label.replace(/ \(.*/, '')
  return reviewEngine().name + ' · ' + speed + ' · ' + depth
}

// Everything the comparison needs, computed from the review as it stands.
export function snapshot(positions, results, game) {
  const players = summarize(positions, results)
  const labels = positions.map((_, i) => (i ? assessment(positions, results, i)?.label ?? null : null))
  return {
    at: Date.now(),
    settings: settingsLabel(),
    accuracy: accuracyFor(game, players).map((a) => a.value),
    rating: performance(game, players),
    counts: players.map((p) => ({ ...p.counts })),
    labels,
  }
}
export function saveBaseline(id, snap) {
  const data = store()
  data[id] = snap
  const ids = Object.keys(data).sort((a, b) => data[b].at - data[a].at)
  ids.slice(LIMIT).forEach((old) => delete data[old])
  write(data)
}
export function loadBaseline(id) {
  const snap = store()[id]
  return snap && Array.isArray(snap.labels) ? snap : null
}
export function clearBaseline(id) {
  const data = store()
  delete data[id]
  write(data)
}

function ago(at) {
  const minutes = Math.round((Date.now() - at) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return minutes + ' min ago'
  const hours = Math.round(minutes / 60)
  if (hours < 48) return hours + ' h ago'
  return Math.round(hours / 24) + ' days ago'
}
const worse = new Set(['Inaccuracy', 'Mistake', 'Miss', 'Blunder'])
function delta(before, after, digits = 1, suffix = '', invert = false) {
  const cell = el('span', '', 'delta')
  if (!Number.isFinite(before) || !Number.isFinite(after)) return cell
  const diff = after - before
  const rounded = Number(diff.toFixed(digits))
  if (!rounded) return cell
  cell.textContent = (rounded > 0 ? '+' : '−') + Math.abs(rounded).toFixed(digits) + suffix
  cell.classList.add(rounded > 0 !== invert ? 'up' : 'down')
  return cell
}
function pair(before, after, digits, suffix = '') {
  const fmt = (v) => (Number.isFinite(v) ? v.toFixed(digits) + suffix : '—')
  const cell = el('b', '', 'pair')
  const changed = fmt(before) !== fmt(after)
  cell.append(el('s', changed ? fmt(before) : ''), el('span', fmt(after)), delta(before, after, digits))
  cell.title = 'Before ' + fmt(before) + ', now ' + fmt(after)
  return cell
}
function line(name, cells, cls = '') {
  const row = el('div', '', 'stat ' + cls)
  const title = el('span', name)
  if (grades[name]) title.prepend(symbol(name))
  row.append(title, ...cells)
  return row
}

// Render the before/after card into #compare. `pick(i)` opens move i.
export function renderCompare(before, now, positions, { pick, close, rerun } = {}) {
  const box = $('compare')
  if (!before || !now) {
    box.hidden = true
    box.replaceChildren()
    return
  }
  const head = el('div', '', 'compareHead')
  const title = el('h3', 'Before vs now')
  const closeButton = el('button', '×', 'tool')
  closeButton.title = closeButton.ariaLabel = 'Hide comparison (forget the earlier review)'
  closeButton.onclick = close
  head.append(title, closeButton)
  const meta = el('p', '', 'compareMeta')
  meta.append(
    el('span', 'Before: ' + before.settings + ' · ' + ago(before.at)),
    el('span', 'Now: ' + now.settings),
  )

  const rows = [
    line('Accuracy', [0, 1].map((i) => pair(before.accuracy[i], now.accuracy[i], 1)), 'accuracy'),
    line('Game Rating', [0, 1].map((i) => pair(before.rating?.[i], now.rating?.[i], 0)), 'accuracy'),
  ]
  const counts = Object.keys(grades)
    .filter((g) => [0, 1].some((i) => (before.counts[i][g] || 0) !== (now.counts[i][g] || 0)))
    .map((g) =>
      line(
        g,
        [0, 1].map((i) => {
          const b = before.counts[i][g] || 0
          const a = now.counts[i][g] || 0
          const cell = el('b', '', 'pair ' + g)
          cell.append(el('s', b !== a ? String(b) : ''), el('span', String(a)), delta(b, a, 0, '', worse.has(g)))
          return cell
        }),
      ),
    )

  const changes = []
  for (let i = 1; i < positions.length; i++) {
    const b = before.labels[i]
    const a = now.labels[i]
    if (b && a && b !== a) changes.push({ i, b, a })
  }
  const moves = el('div', '', 'compareMoves')
  const summary = el(
    'h4',
    changes.length
      ? changes.length + (changes.length === 1 ? ' move changed grade' : ' moves changed grade')
      : 'No move changed grade',
  )
  moves.append(summary)
  for (const { i, b, a } of changes) {
    const pos = positions[i]
    const number = Math.ceil(i / 2) + (i % 2 ? '. ' : '… ')
    const item = el('button', '', 'compareMove')
    item.title = 'Open this move'
    item.onclick = () => pick(i)
    const from = el('span', b, 'from ' + b)
    from.prepend(symbol(b))
    const to = el('span', a, 'to ' + a)
    to.prepend(symbol(a))
    item.append(el('b', number + pos.move.san), from, el('span', '→', 'arrow'), to)
    moves.append(item)
  }
  const sameCounts = counts.length ? [] : [el('p', 'Grade counts are the same.', 'compareMeta')]
  const again = el('button', 'Re-analyze again', 'compareAgain')
  again.onclick = rerun
  box.replaceChildren(head, meta, ...rows, ...counts, ...sameCounts, moves, again)
  box.hidden = false
}
