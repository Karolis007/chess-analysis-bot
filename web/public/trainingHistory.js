import { skills } from './trainingSkills.js'

export const ranges = [
  'All time',
  'Last 7 days',
  'Last 30 days',
  'Last 90 days',
  'Last year',
  'Custom dates',
]
export function period(range = {}, now = new Date()) {
  const end = new Date(now)
  end.setHours(24, 0, 0, 0)
  const start = new Date(end)
  const days = [0, 7, 30, 90, 365][range.index]
  if (range.index === 5) return { start: range.start, end: range.end }
  start.setDate(start.getDate() - days)
  return { start: days ? +start : 0, end: +end }
}
export function inRange(game, range) {
  return game.time >= range.start && game.time < range.end
}
export function archiveEntry(g, user) {
  const white = g.white?.username?.toLowerCase() === user
  if (!white && g.black?.username?.toLowerCase() !== user) return
  if (
    g.demo ||
    !g.pgn ||
    !g.end_time ||
    (g.rules && g.rules !== 'chess') ||
    /\[Result "\*"\]/.test(g.pgn)
  )
    return
  const side = white ? 'w' : 'b'
  const opponent = (white ? g.black : g.white).username
  return {
    id: g.url || g.uuid || [g.end_time, opponent, g.pgn].join('|'),
    side,
    opponent,
    time: g.end_time * 1000,
    speed: g.time_class || 'Other',
    game: g,
  }
}
export const positionKey = (fen) => fen.split(' ').slice(0, 4).join(' ')
export function groupSkills(games, range) {
  const groups = new Map()
  for (const g of games) {
    const worst = new Map()
    for (const e of g.events || []) {
      if (!skills[e.skill] || !e.missed) continue
      if (!groups.has(e.skill))
        groups.set(e.skill, { id: e.skill, examples: [], current: [], score: 0 })
      const item = { ...e, time: g.time, opponent: g.opponent, gameId: g.id }
      groups.get(e.skill).examples.push(item)
      if (inRange(g, range) && !(worst.get(e.skill)?.impact >= e.impact)) worst.set(e.skill, item)
    }
    for (const [skill, item] of worst) {
      const group = groups.get(skill)
      group.current.push(item)
      group.score += item.impact * 2 ** ((item.time - range.end) / (90 * 86400000))
    }
  }
  return [...groups.values()]
    .filter((g) => g.current.length)
    .map((g) => {
      g.current.sort((a, b) => b.time - a.time)
      return { ...g, recurring: g.current.length >= 2 }
    })
    .sort((a, b) => Number(b.recurring) - Number(a.recurring) || b.score - a.score)
}

export function progress(id, history, games) {
  const log = history.filter((a) => a.skill === id).sort((a, b) => a.time - b.time)
  const seen = new Set()
  const first = log.filter((a) => {
    if (a.lesson || seen.has(a.key)) return false
    seen.add(a.key)
    return true
  })
  const solved = (a) => a.correct && !a.hint
  const fresh = first.filter((a) => a.fresh)
  const recent = first.slice(-4)
  const speeds = new Map()
  for (const g of games) {
    const matching = g.events?.filter((e) => e.skill === id)
    if (!matching?.length) continue
    if (!speeds.has(g.speed)) speeds.set(g.speed, { speed: g.speed, before: [], after: [] })
    const pair = speeds.get(g.speed)
    const target = g.time >= log[0]?.time ? pair.after : pair.before
    target.push({ time: g.time, miss: matching.some((e) => e.missed) })
  }
  const results = [...speeds.values()]
  const last = results
    .flatMap((p) => p.after)
    .sort((a, b) => b.time - a.time)
    .slice(0, 4)
  const returning = last.filter((g) => g.miss).length >= 2
  const ready = recent.length === 4 && recent.filter(solved).length >= 3
  return {
    first,
    log,
    results,
    ready,
    returning,
    solved: fresh.filter(solved).length,
    total: fresh.length,
    revisit: recent.length >= 2 && recent.slice(-2).every((a) => !solved(a)),
  }
}

export function planFor(groups, attempts, games, range) {
  const selected = games.filter((g) => inRange(g, range))
  return groups
    .map((g) => {
      const stats = progress(g.id, attempts, selected)
      const recent = stats.log.at(-1)
      const weight = stats.returning ? 1.6 : stats.ready ? 0.35 : 1
      return { ...g, stats, priority: g.score * weight * (recent?.lesson || !recent ? 1 : 0.8) }
    })
    .sort((a, b) => Number(b.recurring) - Number(a.recurring) || b.priority - a.priority)
}
