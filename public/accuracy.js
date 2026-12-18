// Win chances and move curve adapted from lichess.org/page/accuracy.
export function chance(cp) {
  return 1 / (1 + Math.exp(-0.0043 * cp))
}
export function moveScore(loss) {
  if (loss <= 0) return 100
  return Math.max(0, 103.1668 * Math.exp(-4.354 * loss) - 3.1669)
}
function volatility(window) {
  const mean = window.reduce((a, b) => a + b, 0) / window.length
  const variance = window.reduce((a, b) => a + (b - mean) ** 2, 0) / window.length
  return Math.max(0.025, Math.min(0.12, Math.sqrt(variance)))
}
export function aggregate(scores, weights) {
  if (!scores.length) return null
  const total = weights.reduce((a, b) => a + b, 0)
  const weighted = scores.reduce((sum, s, i) => sum + s * weights[i], 0) / total
  // Smooth near-zero scores so one missed mate cannot zero out a long game.
  const harmonic = scores.length / scores.reduce((sum, s) => sum + 1 / Math.max(5, s), 0)
  return Math.min(100, Math.max(0, (weighted + harmonic) / 2))
}
export function weightsFor(results) {
  const values = results.map((lines) => chance(lines[0].cp))
  const width = Math.max(3, Math.min(12, Math.round(results.length / 10)))
  return values.map((_, i) =>
    volatility(values.slice(Math.max(0, i - width + 1), i + 1).filter(Number.isFinite)),
  )
}
// A regularized one-game performance estimate, anchored to the opponent.
export function performance(game, players) {
  const people = [game.white, game.black]
  if (people.some((p) => !Number.isFinite(p.rating)) || players.some((p) => p.decisions < 10))
    return null
  const quality = players.map((p) => p.accuracy)
  return people.map((p, i) => {
    const opponent = people[1 - i]
    const result = p.result === 'win' ? 1 : opponent.result === 'win' ? 0 : 0.5
    const edge = 1 / (1 + Math.exp((quality[1 - i] - quality[i]) / 10))
    const expected = 1 / (1 + 10 ** ((opponent.rating - p.rating) / 400))
    const score = 0.5 * result + 0.35 * edge + 0.15 * expected
    const estimate = opponent.rating + 400 * Math.log10(score / (1 - score))
    return Math.max(100, Math.round(estimate / 50) * 50)
  })
}
