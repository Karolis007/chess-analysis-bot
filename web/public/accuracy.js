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
// Always Tempo's own accuracy, never chess.com's archived score, so the two can be compared.
export function accuracyFor(game, players) {
  return players.map(({ accuracy: value }) => ({
    value,
    text: value == null ? '—' : value.toFixed(1) + '%',
  }))
}
export function moveScore(loss) {
  if (loss <= 0) return 100
  return Math.max(0, 103.1668 * Math.exp(-4.7894 * loss) - 3.1669)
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
  // The harmonic mean makes several bad moves add up. Its floor of 20 stops one
  // disaster from sinking a whole game. Both numbers, and the slope in moveScore,
  // were fitted to chess.com's accuracy over 20 games and checked on held-out ones.
  const harmonic = scores.length / scores.reduce((sum, s) => sum + 1 / Math.max(20, s), 0)
  return Math.min(100, Math.max(0, 0.15 * weighted + 0.85 * harmonic))
}
export function weightsFor(results) {
  const values = results.map((lines) => chance(lines[0].cp))
  const width = Math.max(3, Math.min(12, Math.round(results.length / 10)))
  return values.map((_, i) =>
    volatility(values.slice(Math.max(0, i - width + 1), i + 1).filter(Number.isFinite)),
  )
}
// Approximate population trends from Larry Kaufman's blitz and rapid study:
// expected accuracy rises by one point per `slope` rating points. The blitz base is set
// from chess.com's Game Ratings for eight players, against Tempo's accuracy for them.
function trend(game) {
  if (game.time_class !== 'blitz') return { base: 64, slope: 100 }
  const [seconds, increment] = (game.time_control || '').split('+').map(Number)
  const clock = increment >= 2 ? 1 : seconds && seconds <= 180 ? -1 : 0
  return { base: 64 + clock, slope: 128 }
}
export function performance(game, players) {
  const people = [game.white, game.black]
  const quality = accuracyFor(game, players).map((p) => p.value)
  if (people.some((p) => !Number.isFinite(p.rating)) || players.some((p) => p.decisions < 10))
    return null
  if (!quality.every(Number.isFinite)) return null
  return people.map((p, i) => {
    // Allow half an accuracy point each way for White's first-move advantage.
    const { base, slope } = trend(game)
    const personal = quality[i] - (base + p.rating / slope) - (i === 0 ? 0.5 : -0.5)
    // One game is noisy, so land halfway between the player's rating and the
    // rating their accuracy implies. The result and the opponent's accuracy are
    // left out: both already show in this accuracy, and counting them again
    // sank the loser's estimate far below chess.com's.
    const change = Math.min(800, Math.max(-800, 0.5 * slope * personal))
    return Math.max(100, Math.round((p.rating + change) / 50) * 50)
  })
}
