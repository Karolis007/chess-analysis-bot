import { Chess } from 'chess.js'
import { examples } from './trainingExamples.js'
import { classifyDecision, impact, lineMoves, strategic, tactic } from './trainingSkills.js'
import { assessPosition, directMate } from './trainingSearch.js'
import { positionKey } from './trainingHistory.js'

// A plausible mistake is needed to test a defensive threat.
const tempting = { guard: 'c1c7', protect: 'h2h3', prevent: 'h2h3' }
const intended = { convert: 'e1e8', break: 'e3e4', pin: 'a1e1', outpost: 'c3d5', castle: 'e1g1' }

function fenFor(source) {
  if (!source.startsWith('1.')) return source
  const game = new Chess()
  game.loadPgn(source)
  return game.fen()
}

function fits(skill, fen, line, weak) {
  const m = new Chess(fen).move(line.pv[0])
  if (skill === 'mate') return m.san.endsWith('#')
  if (['guard', 'prevent', 'protect'].includes(skill)) {
    return weak && impact(fen, line, weak) > 0.075 && classifyDecision(fen, line, weak) === skill
  }
  if (['fork', 'convert', 'take'].includes(skill))
    return classifyDecision(fen, line, line) === skill
  if (skill === 'pin') return tactic(m) === 'pin'
  return strategic(m) === skill
}

async function verify(engine, fen, skill, original) {
  if (skill === 'mate') return directMate(fen)
  const suggested =
    skill === 'break' && !new Chess(fen).get('e3') ? 'd3d4' : intended[skill] || tempting[skill]
  const target = original || suggested
  const only = new Chess(fen).moves({ verbose: true }).some((m) => m.lan === target) ? target : null
  const lines = await assessPosition(engine, 'position fen ' + fen, fen, only)
  const weak = tempting[skill] && lines.find((l) => l.pv[0] === target)
  const good = lines.find((l) => impact(fen, lines[0], l) <= 0.025 && fits(skill, fen, l, weak))
  if (!good) return
  lineMoves(fen, good.pv)
  return { skill, fen, good, weak }
}

// Vary a legal reply immediately before a real mistake. Never rearrange pieces.
function branches(example) {
  if (!example?.previous) return []
  const game = new Chess(example.previous)
  return game
    .moves({ verbose: true })
    .filter(
      (m) => m.after !== example.fen && !m.san.endsWith('#') && !new Chess(m.after).isGameOver(),
    )
    .slice(0, 4)
    .map((m) => [m.after, example.played])
}

export async function freshPuzzle(group, engine, used) {
  const known = new Set(group.examples.map((e) => positionKey(e.fen)))
  const catalog = examples[group.id].map((source) => [fenFor(source)])
  const offset = group.stats?.first.length || 0
  const start = group.examples.length ? offset % group.examples.length : 0
  const alternatives = [...group.examples.slice(start), ...group.examples.slice(0, start)]
    .slice(0, 3)
    .flatMap(branches)
  for (const [fen, original] of [...catalog, ...alternatives]) {
    const key = positionKey(fen)
    if (known.has(key) || used.has(key)) continue
    const item = await verify(engine, fen, group.id, original)
    if (item)
      return { ...item, fresh: true, source: original ? 'Game variation' : 'Practice position' }
  }
}

export async function nextPuzzle(group, engine, used) {
  const unseen = group.examples.find((e) => !used.has(positionKey(e.fen)))
  const { ready, first, returning } = group.stats
  const preferFresh = ready || returning || first.length % 2 === 1 || !unseen
  if (preferFresh) {
    const fresh = await freshPuzzle(group, engine, used)
    if (fresh) return fresh
  }
  if (unseen) return unseen
  const lastSeen = new Map(group.stats.log.map((a) => [a.key, a.time]))
  const seenAt = (e) => lastSeen.get(positionKey(e.fen)) ?? 0
  const review = group.examples.reduce((oldest, e) => (seenAt(e) < seenAt(oldest) ? e : oldest))
  return { ...review, source: 'Review' }
}
