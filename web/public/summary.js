import { resetTrend, drawTrend } from './trend.js'
import { accuracyFor, performance } from './accuracy.js'
import { $, el, symbol, playerAvatar } from './ui.js'
import { grades, phases, summarize, average } from './stats.js'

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
  if (grades[name]) title.prepend(symbol(name))
  line.append(title, ...values)
  return line
}
export function summaryPlayers(game) {
  const people = [game.white, game.black]
  const names = people.map((p, i) => {
    const name = el('b', p.username)
    name.title = p.username + (i ? ' (Black)' : ' (White)')
    return name
  })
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
export function refresh(positions, results, game, pick) {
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
          if (pick && first) {
            // Like chess.com: a count opens that player's first move of this grade.
            cell.classList.add('jump')
            cell.tabIndex = 0
            cell.role = 'button'
            cell.title = 'Go to ' + (side ? 'Black' : 'White') + "'s first " + name
            cell.onclick = () => pick(first)
            cell.onkeydown = (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                pick(first)
              }
            }
          }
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
