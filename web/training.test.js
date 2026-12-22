import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { matingMoves, decision, classifyDecision } from './public/trainingSkills.js'
import {
  groupSkills,
  period,
  progress,
  archiveEntry,
  inRange,
  planFor,
} from './public/trainingHistory.js'
import { examples } from './public/trainingExamples.js'

const fen = '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1'
const good = { pv: ['f7e8'], mate: 1, cp: 99999 }
const weak = { pv: ['f7e6'], cp: 0 }
test('every legal mate earns credit, an ordinary move does not', () => {
  assert.deepEqual(
    matingMoves(fen).map((m) => m.san),
    ['Qe8#', 'Qf8#', 'Qg7#', 'Qh7#'],
  )
  assert.equal(decision(fen, [good, weak], 'f7e6').skill, 'mate')
  assert.equal(decision(fen, [good, weak], 'f7e8').missed, false)
  assert.equal(matingMoves(new Chess().fen()).length, 0)
  assert.equal(matingMoves('8/8/8/8/8/6k1/5q2/7K b - - 0 1').length, 4)
})
test('the selected player determines color, independent of orientation', () => {
  const g = { white: { username: 'Alice' }, black: { username: 'Bob' }, pgn: '1. e4', end_time: 1 }
  assert.equal(archiveEntry(g, 'bob').side, 'b')
  assert.equal(archiveEntry(g, 'alice').side, 'w')
  assert.equal(archiveEntry({ ...g, rules: 'bughouse' }, 'bob'), undefined)
  assert.equal(archiveEntry(g, 'someone'), undefined)
})
test('one vote per game with older examples retained', () => {
  const range = period({ index: 2 })
  const games = Array.from({ length: 43 }, (_, i) => ({
    id: i,
    time: range.start + (i < 3 ? 1 : -1),
    events: [0.1, 0.3].map((impact) => ({ skill: 'fork', missed: true, impact })),
  }))
  const [fork] = groupSkills(games, range)
  assert.equal(fork.current.length, 3)
  assert.equal(fork.examples.length, 86)
  assert.equal(fork.current[0].impact, 0.3)
  assert.equal(groupSkills(games.slice(0, 1), range)[0].recurring, false)
})
test('hints, retries and absent opportunities do not inflate progress', () => {
  const attempts = [false, true].map((correct) => ({
    skill: 'mate',
    key: 'a',
    fresh: true,
    time: 2,
    correct,
  }))
  attempts.push({ ...attempts[1], key: 'b', hint: true })
  const games = [1, 3, 4].map((time) => ({
    time,
    speed: 'rapid',
    events: [{ skill: 'mate', missed: true }],
  }))
  const stats = progress('mate', attempts, [...games, { time: 5, events: [] }])
  assert.equal(stats.solved, 0)
  assert.equal(stats.total, 2)
  assert.equal(stats.results[0].after.length, 2)
  assert.ok(stats.returning)
})

test('local ranges include their first day and stop at the following midnight', () => {
  const now = new Date(2026, 2, 12, 15, 4)
  const week = period({ index: 1 }, now)
  assert.equal(week.start, +new Date(2026, 2, 6))
  assert.equal(week.end, +new Date(2026, 2, 13))
  assert.ok(inRange({ time: week.start }, week))
  assert.ok(!inRange({ time: week.end }, week))
})
test('later games cannot change the priorities inside a past period', () => {
  const games = [10, 20, 100, 110].map((time) => ({
    id: time,
    time,
    events: [{ skill: 'mate', missed: true, impact: 0.2 }],
  }))
  const range = { start: 0, end: 90 }
  const [row] = planFor(groupSkills(games, range), [{ skill: 'mate', time: 95 }], games, range)
  assert.equal(row.stats.returning, false)
  assert.equal(row.examples.length, 4)
  assert.equal(row.current.length, 2)
})
test('recent misses outweigh equally costly older misses', () => {
  const games = ['mate', 'mate', 'fork', 'fork'].map((skill, i) => ({
    id: i,
    time: i * 86400000 * 90,
    events: [{ skill, missed: true, impact: 0.2 }],
  }))
  const groups = groupSkills(games, { start: 0, end: 365 * 86400000 })
  assert.equal(groups[0].id, 'fork')
  assert.equal(groups[0].score, 4 * groups[1].score)
})
test('a fork needs a payoff and preventing one is a distinct lesson', () => {
  const winning = { cp: 650, pv: ['e5f7', 'h8g7', 'f7d8'] }
  const quiet = { cp: 0, pv: ['h2h3'] }
  assert.equal(classifyDecision(examples.fork[0], winning, quiet), 'fork')
  assert.notEqual(classifyDecision(examples.fork[0], { ...winning, pv: ['e5f7'] }, quiet), 'fork')
  const allow = { cp: -100, pv: ['h2h3', 'b4c2', 'e1d2', 'c2a1'] }
  assert.equal(classifyDecision(examples.prevent[0], { cp: 380, pv: ['e1e2'] }, allow), 'prevent')
})
test('being outside the opening book alone is not a weakness', () => {
  const lines = [
    { cp: 25, pv: ['e2e4'] },
    { cp: 20, pv: ['b2b3'] },
  ]
  assert.equal(decision(new Chess().fen(), lines, 'b2b3'), undefined)
})
test('only distinct unaided first attempts promote a skill', () => {
  const answers = [0, 1, 2, 3].map((key) => ({
    key,
    skill: 'king',
    time: key,
    correct: true,
    fresh: true,
  }))
  assert.equal(progress('king', answers, []).ready, true)
  assert.equal(
    progress(
      'king',
      answers.map((a) => ({ ...a, key: 0 })),
      [],
    ).ready,
    false,
  )
})
