import { Chess } from 'chess.js'
import { Search, positionCommand, rootMate } from './engine.js'
import { parse } from './chesslogic.js'
import { decision, impact, matingMoves } from './trainingSkills.js'
import { reviewKey, loadReview } from './reviewCache.js'
import { reviewSettings } from './reviewEngine.js'

const screen = 'go depth 8 nodes 5000'
const verify = 'go depth 14 nodes 75000'

// One serial worker, independent of a live game review. Reuse it between games.
export class TrainingSearch {
  async run(position, fen, options = {}) {
    const board = new Chess(fen)
    const count = options.only ? 1 : Math.min(3, board.moves().length)
    if (!count) return []
    const limit =
      (options.fast ? screen : verify) + (options.only ? ' searchmoves ' + options.only : '')
    const sign = board.turn() === 'w' ? 1 : -1
    this.worker ??= new Search(() => this.failed(), 3, this.full ? '/fish.js' : '/fish-lite.js')
    return new Promise((resolve, reject) => {
      this.reject = reject
      this.request = { position, sign, limit, count }
      this.done = (lines) => {
        this.reject = null
        resolve(lines)
      }
      this.worker.search(this.request, this.done)
    })
  }
  failed() {
    // Older running Tempo servers only expose the full engine.
    if (this.full || !this.worker) return this.stop('Engine interrupted')
    this.full = true
    this.worker.stop()
    this.worker = new Search(() => this.failed(), 3)
    this.worker.search(this.request, this.done)
  }
  stop(reason = 'Paused') {
    this.worker?.stop()
    this.worker = null
    this.reject?.(Error(reason))
    this.reject = null
  }
}

export async function assessPosition(engine, position, fen, played) {
  const lines = await engine.run(position, fen)
  if (played && !lines.some((l) => l.pv[0] === played)) {
    const [line] = await engine.run(position, fen, { only: played })
    if (!line) return []
    lines.push(line)
  }
  return lines
}

function withReply(move, reply) {
  if (!reply) return
  return { ...reply, mate: rootMate(move, reply), pv: [move.lan, ...(reply.pv || [])] }
}

async function inspect(ctx, i) {
  const { positions, saved, engine } = ctx
  const { fen } = positions[i - 1],
    played = positions[i].move.lan
  const position = positionCommand(positions, i - 1)
  const lines = saved?.[i - 1] ?? (await engine.run(position, fen, { fast: true }))
  const actual =
    lines.find((l) => l.pv[0] === played) ?? withReply(positions[i].move, saved?.[i]?.[0])
  if (!lines.length) return
  const pick = actual && impact(fen, lines[0], actual) > 0.03 ? actual : lines.at(-1)
  if (actual && impact(fen, lines[0], pick) < 0.035 && !lines[0].mate) return
  const deep = saved ? [...lines] : await assessPosition(engine, position, fen, played)
  if (saved && !deep.includes(actual) && actual) deep.push(actual)
  const event = decision(fen, deep, played)
  if (!event) return
  // A quiet plan must survive the deeper search. Discard an unstable recommendation.
  if (
    !saved &&
    event.missed &&
    ['develop', 'castle', 'king', 'race', 'file', 'outpost', 'break', 'convert'].includes(
      event.skill,
    ) &&
    lines[0].pv[0] !== event.good.pv[0]
  )
    return
  if (!event.missed) return { skill: event.skill, missed: false, ply: i }
  return { ...event, ply: i, position, previous: i > 1 ? positions[i - 2].fen : null }
}

export async function scanGame(entry, engine, checkpoint) {
  const positions = parse(entry.game.pgn)
  const saved = await loadReview(reviewKey(positions, reviewSettings()), positions)
  const events = []
  for (let i = 1; i < positions.length; i++) {
    if (positions[i].move.color !== entry.side || positions[i - 1].count < 2) continue
    await checkpoint()
    const event = await inspect({ positions, saved, engine }, i)
    if (event) events.push(event)
  }
  return events
}

// Grade against current analysis, including moves outside the three displayed choices.
export async function gradeMove(item, move, engine) {
  const { fen, skill, good } = item
  if (skill === 'mate') return { correct: move.san.endsWith('#'), line: { pv: [move.lan] } }
  if (move.lan === good.pv[0]) return { correct: true, line: good }
  const lines = await assessPosition(engine, item.position || 'position fen ' + fen, fen, move.lan)
  const actual = lines.find((l) => l.pv[0] === move.lan)
  if (!actual || !lines[0] || impact(fen, lines[0], good) > 0.04) return
  const loss = impact(fen, lines[0], actual)
  if (loss > 0.025 && loss < 0.055) return
  return { correct: loss <= 0.025, line: actual }
}

export function directMate(fen) {
  const moves = matingMoves(fen)
  if (!moves.length) return
  return { fen, skill: 'mate', good: { pv: [moves[0].lan], mate: moves[0].color === 'w' ? 1 : -1 } }
}
