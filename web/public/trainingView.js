import { Chess } from 'chess.js'
import { $, el, button, icons, tilesFor } from './ui.js'
import { skills } from './trainingSkills.js'
import { TrainingQueue } from './trainingQueue.js'
import { period, inRange, groupSkills, planFor, progress } from './trainingHistory.js'
import { datePicker } from './trainingDates.js'
import { Lesson } from './trainingLesson.js'
import { directMate } from './trainingSearch.js'
import { examples } from './trainingExamples.js'

const tabs = ['My plan', 'Weaknesses', 'Lessons & puzzles', 'Progress']
const content = $('trainingContent')
const status = $('trainingStatus')
const count = (n) => n + ' game' + (n === 1 ? '' : 's')
function icon(name) {
  const i = el('i')
  i.dataset.lucide = name
  return i
}
function heading(title, detail) {
  const node = el('div', '', 'training-label')
  node.append(el('b', title), el('small', detail))
  return node
}
function preview(item) {
  const board = el('div', '', 'lesson-preview')
  const game = new Chess(item.fen)
  board.ariaHidden = 'true'
  board.append(...tilesFor(game, null, game.turn() === 'b'))
  return board
}

function demo() {
  const sample = { ...directMate(examples.mate[1]), source: 'Sample lesson' }
  return {
    id: 'mate',
    demo: true,
    current: [sample],
    examples: [sample],
    stats: progress('mate', [], []),
  }
}

function scanLabel(queue, done, total) {
  if (queue.error) return 'Scan paused'
  if (queue.waiting) return 'Waiting for analysis'
  if (queue.loading) return 'Loading archive'
  if (!queue.requested && queue.next()) return 'Ready to scan'
  if (queue.running && done < total) return 'Scanning games'
  if (done < total || queue.archiveError || queue.failed.size) return 'Partial results'
  if (queue.completed.size < queue.games.size) return 'Finding more puzzles'
  return 'Up to date'
}

export function training(reviewing) {
  let queue,
    groups = [],
    tab = 0,
    timer,
    range
  const lesson = new Lesson({
    exit: render,
    record: (a) => queue.record(a),
    group: (id) => plan().find((g) => g.id === id),
    other: (id) => plan().find((g) => g.id !== id),
  })
  const setDate = datePicker((value) => {
    queue?.saveRange(value)
    render()
  })
  const switcher = $('trainingTabs')
  switcher.append(
    ...tabs.map((t, i) =>
      button(t, () => {
        tab = i
        render()
      }),
    ),
  )
  function plan() {
    if (!queue) return []
    const games = [...queue.completed.values()]
    const selected = period(queue.range)
    return planFor(groupSkills(games, selected), queue.attempts, games, selected)
  }
  function schedule() {
    if (timer || $('training').hidden || lesson.active) return
    timer = setTimeout(() => {
      timer = null
      render()
    }, 450)
  }
  function connect(user) {
    if (lesson.active) lesson.close()
    queue?.dispose()
    queue = new TrainingQueue(user, schedule)
    queue.busy = () => (lesson.active && lesson.busy) || reviewing()
    tab = 0
    return queue
  }
  function scanButton(label) {
    const start = button(
      label,
      () => {
        queue.begin()
        render()
      },
      'accent',
    )
    start.prepend(icon('scan-line'))
    return start
  }
  function updateStatus() {
    status.replaceChildren()
    if (!queue) return
    const games = [...queue.games.values()]
    const selected = games.filter((g) => inRange(g, range))
    const done = selected.filter((g) => queue.completed.has(g.id)).length
    const failed = queue.failed.size
    const total = selected.length
    const state = scanLabel(queue, done, total)
    const parts = [queue.user, done + ' of ' + count(total) + ' checked', state]
    if (queue.skipped) parts.push(queue.skipped + ' skipped')
    if (failed) parts.push(failed + ' failed')
    const meter = el('span', '', 'training-meter')
    const fill = el('span')
    fill.style.width = (total ? (100 * done) / total : 0) + '%'
    meter.append(fill)
    status.append(el('small', parts.join(' · ')), meter)
    if (!queue.error && !queue.running) {
      if (failed) status.append(scanButton('Retry failed games'))
      else if (!queue.requested && queue.next()) status.append(scanButton('Resume scan'))
    }
    if (queue.error || queue.archiveError)
      status.append(el('small', queue.error || queue.archiveError, 'warning'))
  }
  function render() {
    if (lesson.active) return
    range = period(queue?.range)
    const onboarding =
      !queue || (!queue.requested && !queue.completed.size && !queue.attempts.length)
    switcher.hidden = onboarding
    $('trainingDates').hidden = !queue || tab === 3
    if (queue) setDate(queue.range)
    if (onboarding) {
      status.replaceChildren()
      welcome(queue, range, scanButton, () => lesson.start(demo()))
      icons()
      return
    }
    switcher.style.setProperty('--tab', tab)
    Array.from(switcher.children).forEach((b, i) => b.setAttribute('aria-pressed', i === tab))
    groups = plan()
    if (tab === 3 && !queue?.error) status.replaceChildren()
    else updateStatus()
    content.replaceChildren()
    if (tab === 3 && queue) showProgress(queue)
    else if (!groups.length) empty()
    else if (tab === 0) home()
    else list(groups, tab === 1 ? 'Choose a skill' : 'Free practice', tab === 2, lesson)
    icons()
  }
  function empty() {
    const checking = queue.requested && !queue.error && (queue.loading || queue.next())
    const anyGames = [...queue.games.values()].some((g) => inRange(g, range))
    const title = checking
      ? 'Looking for patterns'
      : anyGames
        ? 'No verified mistakes yet'
        : 'No games in this range'
    const text = checking
      ? 'Practice a sample while Tempo checks your games.'
      : 'Try a wider date range or refresh Games.'
    hero(demo(), title, text)
  }
  function hero(group, title, text) {
    const panel = el('section', '', 'training-hero')
    const info = el('div')
    const tag = el('h2', group.demo ? 'Sample lesson' : skills[group.id][1])
    tag.prepend(icon('graduation-cap'))
    const practiced = group.stats.log.some((a) => a.lesson)
    const puzzles = practiced && !group.stats.revisit
    const label = group.demo
      ? 'Try a sample'
      : puzzles
        ? 'Continue practice'
        : practiced
          ? 'Review lesson'
          : 'Start lesson'
    const play = button(label, () => lesson.start(group, puzzles), 'accent')
    play.append(icon('arrow-right'))
    info.append(tag, el('h1', title), el('p', text), play)
    panel.append(info, preview(group.current[0]))
    content.append(panel)
  }
  function home() {
    const top = groups[0]
    const evidence = top.recurring ? 'Seen in ' + count(top.current.length) : 'One example so far'
    const prefix = top.stats.returning ? 'This pattern has come back. ' : evidence + '. '
    hero(top, skills[top.id][0], prefix + skills[top.id][2])
    if (groups.length > 1) list(groups.slice(1, 5), 'Up next', false, lesson)
  }
  return {
    connect,
    render,
    leave() {
      if (lesson.active) lesson.close()
    },
  }
}

function welcome(queue, range, scanButton, sample) {
  const panel = el('section', '', 'training-hero training-welcome')
  const info = el('div')
  const tag = el('h2', 'Train with Mako')
  tag.prepend(icon('graduation-cap'))
  const actions = el('div', '', 'welcome-actions')
  const title = el('h1', 'Build your practice plan')
  const text = el(
    'p',
    'Load your Chess.com games to turn recurring mistakes into lessons and puzzles.',
  )
  info.append(tag, title, text)
  if (queue) {
    const total = [...queue.games.values()].filter((g) => inRange(g, range)).length
    text.textContent =
      'Mako will look for recurring mistakes and build lessons and puzzles from your games.'
    const details = queue.error || queue.archiveError || scanSummary(queue, total)
    info.append(el('small', details))
    const start = scanButton('Begin scan')
    start.disabled = !total || !!queue.error
    actions.append(start)
    if (queue.archiveError) actions.append(button('Retry import', () => $('refresh').click()))
  } else {
    actions.append(button('Load games', () => $('library').click(), 'accent'))
  }
  actions.append(button('Try a sample', sample))
  info.append(actions)
  panel.append(info, preview(demo().current[0]))
  content.replaceChildren(panel)
}

function scanSummary(queue, total) {
  if (!total)
    return queue.loading ? 'Loading games…' : 'No games in this range. Choose another period.'
  const scope = queue.range.index ? ' in range · Other games can supply puzzles' : ' available'
  return queue.user + ' · ' + count(total) + scope + (queue.loading ? ' · Loading more…' : '')
}

function list(items, title, practice, lesson) {
  const rows = el('div', '', 'skill-list')
  for (const g of items) {
    const [name, area] = skills[g.id]
    const row = el('div', '', 'skill-row')
    const info = heading(name, area + ' · ' + count(g.current.length))
    const open = button('', () => lesson.start(g), 'skill-main')
    open.append(icon(g.recurring ? 'target' : 'bookmark'), info)
    row.append(open)
    if (practice) {
      open.append(el('span', 'Lesson'))
      row.append(button('Puzzles', () => lesson.start(g, true), 'puzzle-button'))
    } else
      open.append(el('small', g.recurring ? 'Recurring' : 'Single game'), icon('chevron-right'))
    rows.append(row)
  }
  content.append(el('h2', title), rows)
}
function showProgress(queue) {
  const ids = new Set(queue.attempts.map((a) => a.skill))
  if (!ids.size) {
    content.append(
      heading(
        'No practice recorded yet',
        'Complete a personal lesson to start tracking improvement.',
      ),
    )
    return
  }
  content.append(
    el('h2', 'Practice and later games'),
    el('small', 'All training history · First tries on unfamiliar puzzles without hints'),
  )
  const games = [...queue.completed.values()]
  for (const id of ids) {
    const stats = progress(id, queue.attempts, games)
    const panel = el('section', '', 'progress-row')
    const fresh = stats.total
      ? stats.solved + ' of ' + stats.total + ' solved'
      : 'No fresh attempts yet'
    panel.append(heading(skills[id][0], fresh))
    for (const result of stats.results) panel.append(comparison(result))
    if (!stats.results.length) panel.append(el('p', 'No verified opportunities yet.'))
    content.append(panel)
  }
}
function comparison({ speed, before, after }) {
  const row = el('div', '', 'training-comparison')
  const name = speed[0].toUpperCase() + speed.slice(1)
  row.append(heading(name, 'Games with a detected miss'))
  for (const [label, games] of [
    ['Before', before],
    ['After', after],
  ]) {
    const misses = games.filter((g) => g.miss).length
    const cell = el('div')
    const meter = el('div', '', 'training-meter')
    const fill = el('span')
    fill.style.width = (games.length ? (misses / games.length) * 100 : 0) + '%'
    meter.append(fill)
    cell.append(
      el('small', label),
      el('b', games.length ? misses + ' of ' + games.length : '—'),
      meter,
    )
    row.append(cell)
  }
  if (before.length < 3 || after.length < 3)
    row.append(el('small', 'Not enough examples for a trend'))
  return row
}
