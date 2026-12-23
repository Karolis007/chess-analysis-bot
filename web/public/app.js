import { setupDashboard } from './dashboard.js'
import { sample, saved, remember, normalize, months, games } from './archive.js'
import { open, pause, reviewing } from './studio.js'
import { training } from './trainingView.js'
import { $, el, button, icons, toTop } from './ui.js'
import { gameRow, ratingChanges } from './gameRow.js'
import { setupSidebar } from './sidebar.js'
import { setupWindowControls } from './windowControls.js'
import { setupAccountDialog } from './accountDialog.js'

let all = [],
  controller,
  limit = 60,
  outcome = 'All results',
  speed = 'All speeds',
  loading = false,
  scan,
  loadedUser = ''
const trainer = training(reviewing)
function page(archive, trainingOpen = false) {
  pause()
  if (!trainingOpen) trainer.leave()
  $('training').hidden = !trainingOpen
  $('studio').hidden = archive || trainingOpen
  $('archive').hidden = !archive
  document.querySelector('nav').classList.toggle('games', archive)
  document.querySelector('nav').classList.toggle('training', trainingOpen)
  if (trainingOpen) trainer.render()
  if (archive && !all.length && !loading) $('username').focus()
  toTop()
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
function render() {
  const filtered = all.filter(matches)
  const changes = ratingChanges(all)
  $('list').replaceChildren(
    ...filtered.slice(0, limit).map((g) => gameRow(g, changes.get(g), selectGame)),
  )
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
  loadedUser = ''
  $('search').value = ''
  for (const id of ['results', 'speeds']) $(id).firstChild.click()
  $('status').textContent = 'Finding public games…'
  try {
    const user = normalize($('username').value)
    loadedUser = user
    // Saved before asking Chess.com, so a failed request can't lose the name.
    remember(user)
    scan = trainer.connect(user)
    const archive = await months(user, signal)
    for (const month of archive) {
      const items = await games(user, month, signal)
      if (signal.aborted) return
      all.push(...items)
      scan.add(items)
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
    scan.finish()
    render()
  } catch (e) {
    if (!signal.aborted) scan?.finish(e.message)
    if (!signal.aborted)
      $('status').textContent = (all.length ? 'Partial archive. ' : '') + e.message
  } finally {
    if (!signal.aborted) loading = false
  }
}
// Refresh only asks Chess.com for months since the newest loaded game and adds the
// games it has not seen, so the list stays put and new rows slide in on top.
async function refresh() {
  let user
  try {
    user = normalize($('username').value)
  } catch {
    return load()
  }
  if (loading || user !== loadedUser || !all.length) return load()
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  const knob = $('refresh')
  loading = true
  knob.disabled = true
  knob.classList.add('spinning')
  $('status').textContent = 'Checking for new games…'
  try {
    const newest = Math.max(...all.map((g) => g.end_time))
    const since = new Date(newest * 1000).toISOString().slice(0, 7).replace('-', '/')
    const recent = (await months(user, signal)).filter((m) => m >= since)
    const seen = new Set(all.map((g) => g.url))
    const fresh = []
    for (const month of recent) {
      const items = await games(user, month, signal)
      if (signal.aborted) return
      fresh.push(...items.filter((g) => !seen.has(g.url)))
    }
    fresh.sort((a, b) => b.end_time - a.end_time)
    if (fresh.length) {
      all = [...fresh, ...all]
      scan?.add(fresh)
      prepend(fresh)
    }
    $('status').textContent =
      user +
      ' · ' +
      all.length +
      ' games · ' +
      (fresh.length ? fresh.length + ' new' : 'No new games')
  } catch (e) {
    if (!signal.aborted) $('status').textContent = e.message
  } finally {
    if (!signal.aborted) loading = false
    knob.disabled = false
    knob.classList.remove('spinning')
  }
}
function prepend(fresh) {
  const list = $('list')
  const changes = ratingChanges(all)
  const rows = fresh.filter(matches).map((g) => gameRow(g, changes.get(g), selectGame))
  if (!rows.length) return
  list.querySelector(':scope > p')?.remove()
  list.prepend(...rows)
  limit += rows.length
  $('more').hidden = all.filter(matches).length <= limit
  rows.forEach(slideIn)
}
function slideIn(row, i) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const style = getComputedStyle(row)
  const open = {
    height: row.offsetHeight + 'px',
    paddingTop: style.paddingTop,
    paddingBottom: style.paddingBottom,
    opacity: 1,
    transform: 'none',
  }
  const timing = { duration: 460, delay: i * 90, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }
  row.style.overflow = 'hidden'
  row
    .animate(
      [
        { height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0, transform: 'translateY(-60%)' },
        open,
      ],
      timing,
    )
    .finished.finally(() => row.style.removeProperty('overflow'))
  row.animate([{ backgroundColor: 'var(--tint)' }, { backgroundColor: 'transparent' }], {
    duration: 1800,
    delay: i * 90 + 300,
    easing: 'ease-out',
  })
}
filters('results', ['All results', 'Win', 'Draw', 'Loss'], (v) => (outcome = v))
filters('speeds', ['All speeds', 'Bullet', 'Blitz', 'Rapid', 'Daily'], (v) => (speed = v))
$('search').oninput = reset
$('more').onclick = () => {
  limit += 60
  render()
}
$('refresh').onclick = refresh
$('library').onclick = () => page(true)
$('review').onclick = () => page(false)
$('train').onclick = () => page(false, true)
$('account').onsubmit = (e) => {
  e.preventDefault()
  load()
}
$('status').textContent = 'Enter your Chess.com username above to load your games.'
setupWindowControls()
icons()
setupSidebar()
setupAccountDialog()
setupDashboard(() => ({ user: loadedUser, archive: all, loading }), pause)
open(sample)
$('username').value = saved()
if ($('username').value) load()
