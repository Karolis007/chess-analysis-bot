import { sample, saved, normalize, months, games } from './archive.js'
import { open, pause } from './studio.js'
import { $, el, button, icons } from './ui.js'

let all = [],
  controller,
  limit = 60,
  outcome = 'All results',
  speed = 'All speeds',
  loading = false
function page(archive) {
  pause()
  $('studio').hidden = archive
  $('archive').hidden = !archive
  document.querySelector('nav').classList.toggle('games', archive)
  if (archive && !all.length && !loading) $('username').focus()
  window.scrollTo(0, 0)
}
function filters(id, labels, change) {
  const group = $(id)
  labels.forEach((label, i) => {
    const b = button(
      label,
      () => {
        group.querySelector('.active').classList.remove('active')
        b.classList.add('active')
        change(label)
        reset()
      },
      i ? '' : 'active',
    )
    group.append(b)
  })
}
function matches(g) {
  const query = $('search').value.trim().toLowerCase()
  return (
    (outcome === 'All results' || outcome === g.outcome) &&
    (speed === 'All speeds' || speed.toLowerCase() === g.time_class) &&
    (g.other.username + ' ' + g.title).toLowerCase().includes(query)
  )
}
function selectGame(g) {
  try {
    page(false)
    open(g)
  } catch {
    page(true)
    $('status').textContent = 'Could not read the moves in this game.'
  }
}
function row(g) {
  const supported = g.rules === 'chess' && !!g.pgn
  const b = button('', () => selectGame(g), 'record')
  b.disabled = !supported
  const date = new Date(g.end_time * 1000).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const opponent = el('b', g.other.username)
  opponent.prepend(el('i', '', g.flip ? 'black' : ''))
  b.append(
    opponent,
    el('span', g.title),
    el('span', g.time_class),
    el('small', date),
    el('strong', g.outcome, g.outcome),
    el('b', supported ? 'Analyze →' : g.rules),
  )
  return b
}
function render() {
  const filtered = all.filter(matches)
  $('list').replaceChildren(...filtered.slice(0, limit).map(row))
  $('more').hidden = filtered.length <= limit
  if (!filtered.length && all.length) $('list').append(el('p', 'No games match these filters.'))
}
function reset() {
  limit = 60
  render()
}
async function load() {
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  loading = true
  page(true)
  all = []
  $('search').value = ''
  for (const id of ['results', 'speeds']) $(id).firstChild.click()
  $('status').textContent = 'Finding public games…'
  try {
    const user = normalize($('username').value)
    const archive = await months(user, signal)
    for (const month of archive) {
      const items = await games(user, month, signal)
      if (signal.aborted) return
      all.push(...items)
      $('status').textContent = all.length + ' games · Loading ' + month
      if (
        all.length - items.length < limit ||
        $('search').value ||
        outcome !== 'All results' ||
        speed !== 'All speeds'
      )
        render()
      else $('more').hidden = false
    }
    $('status').textContent = user + ' · ' + all.length + ' games'
    render()
  } catch (e) {
    if (!signal.aborted) $('status').textContent = (all.length ? 'Partial archive. ' : '') + e.message
  } finally {
    if (!signal.aborted) loading = false
  }
}
filters('results', ['All results', 'Win', 'Draw', 'Loss'], (v) => (outcome = v))
filters('speeds', ['All speeds', 'Bullet', 'Blitz', 'Rapid', 'Daily'], (v) => (speed = v))
$('search').oninput = reset
$('more').onclick = () => {
  limit += 60
  render()
}
$('refresh').onclick = load
$('library').onclick = () => page(true)
$('review').onclick = () => page(false)
$('account').onsubmit = (e) => {
  e.preventDefault()
  load()
}
$('status').textContent = 'Enter your Chess.com username above to load your games.'
icons()
open(sample)
$('username').value = saved()
if ($('username').value) load()
