// Keep rating pools and score sources separate.
export function playerStats(games, speed, scores) {
  const pool = games.filter(g => g.rules === 'chess' && g.time_class === speed)
    .sort((a,b) => a.end_time - b.end_time)
  const ratings = [], tempo = [], archived = []
  const openings = new Map()
  const outcomes = { Win: 0, Draw: 0, Loss: 0 }
  for (const game of pool) {
    const side = game.flip ? 'black' : 'white'
    const date = game.end_time
    const rating = game[side].rating
    if (game.rated && Number.isFinite(rating)) ratings.push({ date, value: rating })
    const local = parseFloat(scores[game.url]?.[game.flip ? 1 : 0])
    if (Number.isFinite(local)) tempo.push({ date, value: local })
    const accuracy = game.accuracies?.[side]
    if (Number.isFinite(accuracy)) archived.push({ date, value: accuracy })
    outcomes[game.outcome]++
    const group = openings.get(game.title) || { title: game.title, count: 0, wins: 0 }
    group.count++
    if (game.outcome === 'Win') group.wins++
    openings.set(game.title, group)
  }
  return {
    count: pool.length, outcomes, ratings, tempo, archived,
    top: [...openings.values()].sort((a,b) => b.count - a.count).slice(0, 5),
  }
}
