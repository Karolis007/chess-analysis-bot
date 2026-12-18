// Lichess's empirical curve is the neutral reference. For grades, use a
// shallower curve for beginners, who convert small advantages less reliably.
export function chance(cp, rating) {
  const adjustment = Number.isFinite(rating)
    ? Math.max(-0.25, Math.min(0.25, (rating - 1500) / 5000))
    : 0
  // Taper the rating adjustment in decisive positions. A rook's worth of
  // advantage halves the adjustment, and forced mates are certain for both sides.
  const scale = 1 + adjustment / (1 + (cp / 500) ** 4)
  return 1 / (1 + Math.exp(-0.00368208 * scale * cp))
}
export function accuracyFor(game, players) {
  return ['white', 'black'].map((color, i) => {
    const score = game.accuracies?.[color]
    const archived = Number.isFinite(score) && score >= 0 && score <= 100
    const value = archived ? score : players[i].accuracy
    // Game Review displays one decimal without rounding up the archive score.
    const display = archived ? Math.trunc(value * 10) / 10 : value
    return { archived, value, text: display == null ? '—' : display.toFixed(1) + '%' }
  })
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
// Approximate population trends from Larry Kaufman's blitz and rapid study.
// One game is noisy, so temper the accuracy estimate with the opponent's
// play in the same positions and a conventional +/-400 result performance.
function baseline(game, rating) {
  if (game.time_class !== 'blitz') return 64 + rating / 100
  const [seconds, increment] = (game.time_control || '').split('+').map(Number)
  const clock = increment >= 2 ? 1 : seconds && seconds <= 180 ? -1 : 0
  return 68 + clock + rating / 128
}
export function performance(game, players) {
  const people = [game.white, game.black]
  const quality = accuracyFor(game, players).map((p) => p.value)
  if (people.some((p) => !Number.isFinite(p.rating)) || players.some((p) => p.decisions < 10))
    return null
  if (!quality.every(Number.isFinite)) return null
  return people.map((p, i) => {
    const opponent = people[1 - i]
    const result =
      opponent.rating + (p.result === 'win' ? 400 : opponent.result === 'win' ? -400 : 0)
    // Allow half an accuracy point each way for White's first-move advantage.
    const personal = quality[i] - baseline(game, p.rating) - (i === 0 ? 0.5 : -0.5)
    const relative = quality[i] - quality[1 - i]
    const change = Math.min(800, Math.max(-800, 30 * personal + 35 * relative))
    const estimate = p.rating + change + 0.35 * (result - p.rating)
    return Math.max(100, Math.round(estimate / 50) * 50)
  })
}
