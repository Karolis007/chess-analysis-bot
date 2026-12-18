import { aggregate, chance, moveScore, weightsFor } from './accuracy.js'
export const grades = {
  Brilliant: '!!',
  Great: '!',
  Tricky: '!?',
  Book: '☷',
  Best: '★',
  Excellent: '↑',
  Good: '✓',
  Inaccuracy: '?!',
  Mistake: '?',
  Miss: '×',
  Blunder: '??',
}
export const phases = ['Opening', 'Tactics', 'Strategy', 'Endgame']
export function evaluate(move, lines, after, features = {}) {
  if (!move || !lines || !after) return
  const best = lines[0],
    same = lines.find((line) => line.pv[0] === move.lan)
  const sign = move.color === 'w' ? 1 : -1
  const optimal = best === same || move.san.endsWith('#')
  const before = chance(sign * best.cp)
  const played = chance(sign * (same || after).cp)
  const mateAllowed = after.mate && Math.sign(after.cp) !== sign && best.mate == null
  const loss = optimal ? 0 : Math.max(mateAllowed ? 0.2 : 0, before - played)
  const second = lines[1] ? chance(sign * lines[1].cp) : null
  const label = classify({ loss, optimal, before, played, second }, features)
  return { label, accuracy: moveScore(loss) }
}
function classify({ loss, optimal, before, played, second }, f) {
  if (f.book && loss < 0.05) return 'Book'
  if (loss < 0.02 && f.sacrifice && !f.recapture && played >= 0.45 && second != null && second < 0.8)
    return 'Brilliant'
  if (
    optimal &&
    !f.recapture &&
    second != null &&
    before - second >= 0.15 &&
    before >= 0.4 &&
    second < 0.65
  )
    return 'Great'
  if (optimal) return 'Best'
  if (f.opportunity && before >= 0.7 && played <= 0.6) return 'Miss'
  if (loss < 0.02) return 'Excellent'
  if (loss < 0.1 && f.distinct && f.narrowReply && !f.retreat && !f.recapture) return 'Tricky'
  if (loss < 0.05) return 'Good'
  if (loss < 0.1) return 'Inaccuracy'
  if (loss < 0.2) return 'Mistake'
  return 'Blunder'
}
export function assessment(positions, results, i) {
  const { move, features } = positions[i]
  const previous = results[i - 2]?.[0],
    best = results[i - 1]?.[0]
  if (!move || !best) return
  const sign = move.color === 'w' ? 1 : -1
  const opportunity = previous && chance(sign * best.cp) - chance(sign * previous.cp) >= 0.1
  const [reply, alternative] = results[i] || []
  const narrowReply = alternative && chance(sign * alternative.cp) - chance(sign * reply.cp) >= 0.1
  return evaluate(move, results[i - 1], reply, { ...features, opportunity, narrowReply })
}
function endgame(fen) {
  const weight = { q: 4, r: 2, b: 1, n: 1 }
  const pieces = fen.split(' ')[0].toLowerCase()
  return [...pieces].reduce((sum, p) => sum + (weight[p] || 0), 0) <= 6
}
function matches(move, lines) {
  const late = endgame(move.before)
  const forcing = !!move.captured || !!move.promotion || /[+#]/.test(move.san) || lines[0].mate != null
  const gap = lines[1] && Math.abs(lines[0].cp - lines[1].cp) >= 120
  const early = !late && Number(move.before.split(' ')[5]) <= 10
  const tactical = forcing || gap
  return [early, tactical, !early && !late && !tactical, late]
}
function side() {
  return {
    weights: [],
    choices: [],
    choiceWeights: [],
    decisions: 0,
    counts: {},
    scores: { Accuracy: [], Opening: [], Tactics: [], Strategy: [], Endgame: [] },
  }
}
export function summarize(positions, results) {
  const weights = weightsFor(results)
  const players = { w: side(), b: side() }
  for (let i = 1; i < positions.length; i++) {
    const move = positions[i].move
    const value = assessment(positions, results, i)
    if (!value) continue
    const player = players[move.color]
    const { counts, scores } = player
    player.weights.push(weights[i])
    const lines = results[i - 1]
    const locked =
      lines.every((line) => chance(line.cp) > 0.97) || lines.every((line) => chance(line.cp) < 0.03)
    if (lines.length > 1 && (!locked || value.accuracy < 95)) {
      player.choices.push(value.accuracy)
      player.choiceWeights.push(weights[i])
      if (value.label !== 'Book') player.decisions++
    }
    counts[value.label] = (counts[value.label] || 0) + 1
    scores.Accuracy.push(value.accuracy)
    matches(move, results[i - 1]).forEach((match, j) => {
      if (match) scores[phases[j]].push(value.accuracy)
    })
  }
  for (const p of Object.values(players))
    p.accuracy = aggregate(p.choices, p.choiceWeights) ?? aggregate(p.scores.Accuracy, p.weights)
  return [players.w, players.b]
}
export function average(values) {
  if (!values.length) return '—'
  return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) + '%'
}
