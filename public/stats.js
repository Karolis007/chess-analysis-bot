export const grades = {
  Best: '★',
  Excellent: '↑',
  Good: '✓',
  Inaccuracy: '?!',
  Mistake: '?',
  Blunder: '??',
}
export const phases = ['Opening', 'Tactics', 'Strategy', 'Endgame']

export function evaluate(move, lines, after) {
  if (!move || !lines || !after) return
  const best = lines[0],
    same = lines.find((line) => line.pv[0] === move.lan)
  const sign = move.color === 'w' ? 1 : -1
  const missedMate = after.mate && Math.sign(after.cp) !== sign && best.mate == null
  const loss = sign * (Math.tanh(best.cp / 450) - Math.tanh((same || after).cp / 450))
  const optimal = best === same || move.san.endsWith('#')
  const penalty = optimal ? 0 : Math.max(missedMate ? 0.45 : 0, loss)
  const label = optimal ? 'Best' : classify(penalty)
  return { label, accuracy: 100 * Math.exp(-2 * penalty) }
}
function classify(loss) {
  if (loss < 0.045) return 'Excellent'
  if (loss < 0.11) return 'Good'
  if (loss < 0.23) return 'Inaccuracy'
  if (loss < 0.45) return 'Mistake'
  return 'Blunder'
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
  return { counts: {}, scores: { Accuracy: [], Opening: [], Tactics: [], Strategy: [], Endgame: [] } }
}
export function summarize(positions, results) {
  const players = { w: side(), b: side() }
  for (let i = 1; i < positions.length; i++) {
    const move = positions[i].move
    const value = evaluate(move, results[i - 1], results[i]?.[0])
    if (!value) continue
    const { counts, scores } = players[move.color]
    counts[value.label] = (counts[value.label] || 0) + 1
    scores.Accuracy.push(value.accuracy)
    matches(move, results[i - 1]).forEach((match, j) => {
      if (match) scores[phases[j]].push(value.accuracy)
    })
  }
  return [players.w, players.b]
}
export function average(values) {
  if (!values.length) return '—'
  return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) + '%'
}
