import { chance } from './accuracy.js'

const names = { w: 'White', b: 'Black' }
const ahead = 0.65
const moveName = ({ move }) =>
  move.before.split(' ')[5] + (move.color === 'w' ? '.' : '...') + move.san

function winnerOf(pgn = '') {
  const result = pgn.trim().match(/(1-0|0-1|1\/2-1\/2)$/)?.[1]
  return { '1-0': 'w', '0-1': 'b', '1/2-1/2': 'draw' }[result]
}
// How often a clear lead passed from one side to the other.
function leadChanges(odds) {
  let leader,
    changes = 0
  for (const p of odds) {
    const now = p >= ahead ? 'w' : p <= 1 - ahead ? 'b' : leader
    if (leader && now !== leader) changes++
    leader = now
  }
  return changes
}
function drawn(odds) {
  const [white, black] = [Math.max(...odds), 1 - Math.min(...odds)]
  if (Math.max(white, black) < 0.8) return ['Neither side got far ahead, and the game ended in a draw.']
  if (Math.min(white, black) >= 0.8) return ['Both sides had winning chances, but the game ended in a draw.']
  return [names[white > black ? 'w' : 'b'] + ' had a winning position, but the game ended in a draw.']
}

// One or two sentences on where the game was decided, as text and { ply, name } move links.
export function gameStory(positions, results, pgn) {
  const winner = winnerOf(pgn)
  if (!winner || results.length !== positions.length || results.some((r) => !r?.[0])) return null
  const odds = results.map(([line]) => chance(line.cp))
  if (winner === 'draw') return drawn(odds)
  const loser = winner === 'w' ? 'b' : 'w'
  const view = odds.map((p) => (winner === 'w' ? p : 1 - p))
  if (view.at(-1) < ahead) {
    const state = view.at(-1) <= 1 - ahead ? names[loser] + ' was ahead' : 'the position was still close'
    return [`${names[winner]} won, although ${state} when the game ended.`]
  }
  // The turning point is where the winner went ahead and stayed there.
  let turn = view.length - 1
  while (turn > 1 && view[turn - 1] >= ahead) turn--
  const link = (ply) => ({ ply, name: moveName(positions[ply]) })
  const drop = (i) => (positions[i].move.color === loser ? view[i] - view[i - 1] : 0)
  const parts = []
  if (drop(turn) >= 0.1) {
    const start = view[turn - 1] <= 1 - ahead ? names[loser] + ' was better' : 'The game was close'
    parts.push(start + ' until ', link(turn), `, which put ${names[winner]} ahead for good.`)
  } else {
    parts.push(`${names[winner]} took the lead for good with `, link(turn), '.')
    let worst = turn + 1
    for (let i = worst; i < view.length; i++) if (drop(i) > drop(worst)) worst = i
    if (worst < view.length && drop(worst) >= 0.1)
      parts.push(' ', link(worst), ` was ${names[loser]}’s costliest mistake after that.`)
  }
  const changes = leadChanges(odds)
  if (changes >= 3) parts.push(` The lead changed hands ${changes} times.`)
  else if (Math.min(...view.slice(0, turn)) <= 0.2)
    parts.push(` ${names[winner]} came back from a losing position.`)
  return parts
}
