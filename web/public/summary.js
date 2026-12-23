import { resetTrend, drawTrend } from './trend.js'
import { accuracyFor, performance } from './accuracy.js'
import { $, button, el, symbol, playerAvatar, profileTarget } from './ui.js'
import { grades, phases, summarize, average } from './stats.js'
import { gameStory } from './gameStory.js'
import { usedSkills } from './reviewSkills.js'

const badges = new Set(['Brilliant', 'Great', 'Tricky', 'Mistake', 'Miss', 'Blunder'])

export function mark(button, move, { label, key }) {
  const badge = badges.has(label) || (key && (label === 'Book' || label === 'Best'))
  const selected = button.classList.contains('current')
  button.className = badge || label === 'Inaccuracy' ? label : ''
  if (selected) button.classList.add('current')
  button.title = label
  button.ariaLabel = move.san + ', ' + label
  button.textContent = move.san
  if (badge) button.prepend(symbol(label))
}
function row(name, values, cls = '') {
  const line = el('div', '', 'stat ' + cls)
  const title = el('span', name)
  if (grades[name] || name === 'Skill') title.prepend(symbol(name))
  line.append(title, ...values)
  return line
}
export function summaryPlayers(game) {
  const people = [game.white, game.black]
  const names = people.map(p => profileTarget(el('b', p.username), p.username))
  $('players').replaceChildren(
    row('', names, 'names'),
    row('Players', people.map(playerAvatar), 'portraits'),
  )
}
export function setup(game) {
  resetTrend()
  summaryPlayers(game)
  $('summary').scrollTop = 0
}
function metric(name, players) {
  return row(
    name,
    players.map(({ scores }) => {
      const values = scores[name]
      const cell = el('b', average(values))
      cell.title = values.length
        ? values.length + ' moves analyzed'
        : 'No qualifying moves analyzed'
      return cell
    }),
    name === 'Accuracy' ? 'accuracy' : '',
  )
}
function opens(cell, ply, pick, title) {
  if (!pick) return
  cell.classList.add('jump')
  cell.tabIndex = 0
  cell.role = 'button'
  cell.title = title
  cell.onclick = () => pick(ply)
  cell.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      pick(ply)
    }
  }
}
// Mako's comment and the skills wait for the finished review, so they don't change as it refines.
function overall(positions, results, game, pick, done) {
  const story = done ? gameStory(positions, results, game.pgn) : null
  $('story').hidden = done && !story
  $('story').replaceChildren(
    ...(story || ['Mako is reading the game…']).map((part) =>
      typeof part === 'string' ? part : button(part.name, () => pick(part.ply)),
    ),
  )
  const cells = (done ? usedSkills(positions, results) : [null, null]).map((used) => {
    const cell = el('b', !used ? '…' : used.length ? '+' + used.length : '0', 'Skill')
    if (used?.length)
      opens(cell, used[0].ply, pick, used.map(({ san, name }) => san + ': ' + name).join('\n'))
    return cell
  })
  const skill = row('Skill', cells)
  skill.firstChild.lastChild.textContent = 'Skills'
  skill.title = 'Good moves that used an idea Mako trains, such as a fork or a pin'
  $('skills').replaceChildren(skill)
}
export function refresh(positions, results, game, pick, done) {
  overall(positions, results, game, pick, done)
  const players = summarize(positions, results)
  scores(
    game,
    players,
    // Count every graded move. Book moves have a grade but no accuracy score.
    players.flatMap((p) => Object.values(p.counts)).reduce((n, c) => n + c, 0) === positions.length - 1,
  )
  $('counts').replaceChildren(
    ...Object.keys(grades).map((name) =>
      row(
        name,
        players.map((p, side) => {
          const cell = el('b', p.counts[name] || 0, name)
          const first = p.plies[name]?.[0]
          // Like chess.com: a count opens that player's first move of this grade.
          if (first)
            opens(cell, first, pick, 'Go to ' + (side ? 'Black' : 'White') + "'s first " + name)
          return cell
        }),
      ),
    ),
  )
  $('advanced').replaceChildren(...phases.map((name) => metric(name, players)))
  drawTrend(positions, results, pick)
}
function scores(game, players, complete) {
  const values = accuracyFor(game, players)
  const cells = values.map(({ text }) => {
    const cell = el('b', text.replace('%', ''))
    cell.title = 'Tempo estimate from Stockfish 19'
    cell.ariaLabel = text + ', ' + cell.title
    return cell
  })
  $('accuracy').replaceChildren(row('Accuracy', cells, 'accuracy'))
  const estimate = complete && performance(game, players)
  const ratings = (estimate || ['—', '—']).map((value) => el('b', value))
  const rating = row('Game Rating', ratings, 'accuracy')
  rating.title = estimate
    ? 'Tempo estimate based on ratings, result and move quality'
    : 'Requires both player ratings and ten qualifying decisions per player'
  $('performance').replaceChildren(rating)
}
