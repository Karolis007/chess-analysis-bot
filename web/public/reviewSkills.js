import { assessment } from './stats.js'
import { decision, skills } from './trainingSkills.js'

const good = new Set(['Brilliant', 'Great', 'Best', 'Excellent'])
const found = new WeakMap()

// Finding the idea replays engine lines, so remember it for as long as those lines are in use.
function idea(move, lines) {
  if (!found.has(lines)) found.set(lines, decision(move.before, lines, move.lan))
  const result = found.get(lines)
  return result && !result.missed ? result.skill : null
}

// Good moves that used an idea Mako trains, for White and then Black. Only moves where another
// candidate was clearly worse count, and taking back is too automatic to count.
export function usedSkills(positions, results) {
  const players = { w: [], b: [] }
  positions.forEach(({ move, features }, i) => {
    if (!i || features?.recapture || !results[i - 1]) return
    if (!good.has(assessment(positions, results, i)?.label)) return
    const skill = idea(move, results[i - 1])
    if (skill) players[move.color].push({ ply: i, san: move.san, name: skills[skill][0] })
  })
  return [players.w, players.b]
}
