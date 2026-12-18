import test from 'node:test'
import assert from 'node:assert/strict'
import { accuracyFor, chance, performance } from './public/accuracy.js'
import { parse } from './public/chesslogic.js'
import { parseInfo, positionCommand, reconcile } from './public/engine.js'
import { annotate } from './public/motifs.js'
import { assessment, evaluate } from './public/stats.js'

const players = [
  { accuracy: 76.37, decisions: 35 },
  { accuracy: 83.34, decisions: 36 },
]
const line = (uci, cp) => ({ pv: [uci], cp })

test('archive accuracy retains precision for estimates and truncates only for display', () => {
  const game = { accuracies: { white: 77.18, black: 82.95 } }
  const values = accuracyFor(game, players)
  assert.deepEqual(
    values.map((v) => v.text),
    ['77.1%', '82.9%'],
  )
  assert.deepEqual(
    values.map((v) => v.value),
    [77.18, 82.95],
  )
  assert.deepEqual(
    accuracyFor({}, players).map((v) => v.text),
    ['76.4%', '83.3%'],
  )
  for (const black of [undefined, null, -1, 101, NaN, '89']) {
    const [a, b] = accuracyFor({ accuracies: { white: 0, black } }, players)
    assert.equal(a.text, '0.0%')
    assert.equal(b.archived, false)
    assert.equal(b.text, '83.3%')
  }
})

test('game estimates respond to the player’s own accuracy and the time control', () => {
  const game = {
    white: { rating: 565, result: 'checkmated' },
    black: { rating: 640, result: 'win' },
    time_class: 'blitz',
    time_control: '180+2',
    accuracies: { white: 77.18, black: 82.95 },
  }
  const [white, black] = performance(game, players)
  assert.ok(white < 565 && black > 1000)
  assert.ok(performance({ ...game, time_control: '180' }, players)[1] > black)
  assert.ok(
    performance({ ...game, accuracies: { ...game.accuracies, white: 85 } }, players)[0] > white,
  )
})

test('search history ends at the selected ply, including a drawn repetition', () => {
  const positions = parse('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2')
  const start = 'position fen ' + positions[0].fen
  assert.equal(positionCommand(positions, 0), start)
  assert.equal(positionCommand(positions, 3), start + ' moves g1f3 g8f6 f3g1')
  assert.ok(positions[4].count > 0)
  assert.equal(positions.at(-1).count, 0)
  assert.equal(positions.at(-1).terminal, 'threefold repetition')
})

test('a drawn terminal position overrides an optimistic evaluation', () => {
  const pgn = '[SetUp "1"]\n[FEN "k7/8/2K5/1Q6/8/8/8/8 w - - 0 1"]\n\n1. Qb6 1/2-1/2'
  const position = parse(pgn).at(-1)
  assert.equal(position.terminal, 'stalemate')
  const root = [line('b5a5', 1000), line('b5b6', 999)]
  assert.equal(evaluate(position.move, root, { cp: 0, terminal: true }).label, 'Blunder')
})

test('a tied line scores Best while a search bound supplies no exact score', () => {
  const move = parse('1. e4')[1].move
  const lines = [line('d2d4', 27), line(move.lan, 27)]
  assert.equal(evaluate(move, lines, { cp: 18 }).label, 'Best')
  assert.equal(
    parseInfo('info depth 12 seldepth 16 multipv 1 score cp 30 upperbound nodes 10 pv e2e4', 1),
    undefined,
  )
})

test('equivalent mates count even outside MultiPV, but a slower mate is distinct', () => {
  const move = { color: 'b', lan: 'f6g5', san: 'fxg5+' }
  const lines = ['h1c1', 'h1h4', 'h1h3'].map((m) => ({ ...line(m, -99998), mate: -2 }))
  const reply = { ...line('f4f5', -99999), mate: -1 }
  assert.equal(evaluate(move, lines, reply).label, 'Best')
  assert.equal(evaluate(move, lines, { ...reply, cp: -99998, mate: -2 }).label, 'Excellent')
  const results = [lines, [reply]]
  reconcile([{}, { move }], results, 1)
  assert.equal(results[0].length, 3)
  assert.ok(results[0].some((l) => l.pv[0] === move.lan && l.mate === -2))
})

test('an avoidable short mate is highlighted without inflating expected loss', () => {
  const move = { color: 'w', lan: 'b1a3', san: 'Na3' }
  const lines = [line('b1c3', -1800), line('b1a3', -1900)]
  const after = { cp: -99998, mate: -2 }
  const grade = evaluate(move, lines, after)
  assert.equal(grade.label, 'Mistake')
  assert.ok(grade.accuracy > 95)
  assert.equal(evaluate(move, [lines[1]], after).label, 'Best')
  assert.equal(evaluate(move, [line('b1c3', 0)], after).label, 'Blunder')
})

test('rating changes the conversion of small advantages without changing the evaluation sign', () => {
  assert.ok(chance(100, 600) < chance(100, 2200))
  assert.ok(Math.abs(chance(250, 600) + chance(-250, 600) - 1) < 1e-12)
  assert.equal(chance(0, 1000), 0.5)
  assert.equal(chance(99998, 600), 1)
  const quiet = annotate(parse('1. e4 Nc6 2. Nf3 Ne5 3. Nxe5'))
  assert.equal(quiet.at(-1).features.recapture, false)
  const exchange = annotate(parse('1. e4 d5 2. exd5 Qxd5'))
  assert.equal(exchange.at(-1).features.recapture, true)
})

test('a tactical reply to a blunder can earn Great from Black’s perspective', () => {
  const pgn =
    '[SetUp "1"]\n[FEN "3rr1k1/p3qppp/1p6/1R1pP3/P1p1nB2/2P1Q1P1/2P2P1P/5RK1 w - - 2 20"]\n\n20. a5 g5'
  const positions = annotate(parse(pgn), { white: { rating: 565 }, black: { rating: 640 } })
  const results = [
    [line('f1d1', -40), line('f2f3', -47)],
    [line('g7g5', -427), line('e7a3', -278)],
    [line('f4g5', -475)],
  ]
  assert.equal(assessment(positions, results, 1).label, 'Blunder')
  assert.equal(assessment(positions, results, 2).label, 'Great')
})
