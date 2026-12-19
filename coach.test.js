import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { coach, parse } from './public/chesslogic.js'
import { sample } from './public/archive.js'
import { targets } from './public/tactics.js'

function moves(pgn) {
  return parse(pgn)
    .slice(1)
    .map((pos) => pos.move)
}

test('opening tips explain the plan without pretending the engine reply was played', () => {
  const [move, c6, push, d5, capture, reply] = moves('1. e4 c6 2. e5 d5 3. exd6 exd6')
  const [, c5, nf3] = moves('1. e4 c5 2. Nf3')
  const tip = coach({ move, label: 'Book', top: [move], after: [c5, nf3] })
  assert.match(tip, /center.*bishop on f1/)
  assert.doesNotMatch(tip, /helps control|c5|Nf3/)
  assert.match(coach({ move: c6, after: [push] }), /prepares d5/)
  assert.match(coach({ move: push, after: [d5] }), /f6.*knight/)
  assert.match(coach({ move: capture, after: [reply] }), /d5 en passant/)
  assert.match(coach({ move: reply, previous: capture }), /recaptures.*d6/)
})

test('forks require real capture threats and pins identify the king', () => {
  const fork = new Chess('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1').move('Nc7+')
  const pinned = new Chess('4r2k/8/8/8/2q3r1/8/8/3NK3 w - - 0 1').move('Ne3')
  assert.match(coach({ move: fork }), /forks/)
  assert.deepEqual(targets(pinned, new Chess(pinned.after)), [])
  const blocked = moves('1. e4 e5 2. Nf3 Nc6 3. Nc3 Bb4').at(-1)
  assert.doesNotMatch(coach({ move: blocked }), /pins/)
  const pin = moves('1. e4 e5 2. d4 Nc6 3. Nc3 Bb4').at(-1)
  assert.match(coach({ move: pin }), /pins the knight on c3 to the king/)
})

test('errors explain the consequence, then name the better move and its idea', () => {
  const [, , move, reply] = moves('1. e4 e5 2. Qg4 Nf6')
  const best = new Chess(move.before).move('Nf3')
  const options = { move, top: [best], after: [reply] }
  const tip = coach({ ...options, label: 'Mistake' })
  assert.match(tip, /Nf6.*queen on g4.*Nf3 was better: it develops the knight/)
  assert.doesNotMatch(coach({ ...options, label: 'Excellent' }), /Instead|better move/)
})

test('a missed immediate mate explains the lost opportunity', () => {
  const [, , , move] = moves('1. f3 e5 2. g4 Nc6')
  const mate = new Chess(move.before).move('Qh4#')
  assert.match(coach({ move, top: [mate] }), /Black missed an immediate checkmate with Qh4#\.$/)
})

test('the Opera Game finish explains a forced queen sacrifice and the mating rook’s protection', () => {
  const [offer, take, mate] = moves(sample.pgn).slice(-3)
  const evaluation = { cp: 99999, mate: 1 }
  const tip = coach({ move: offer, after: [take, mate], evaluation })
  assert.match(tip, /queen sacrifice.*mate in 1/)
  assert.match(coach({ move: take, after: [mate], evaluation }), /only legal move/)
  assert.match(coach({ move: mate }), /bishop on g5.*rook on d8.*checkmate/)
})

test('a missing line is not evidence of stalemate or a forced reply', () => {
  const [move] = moves('1. e4')
  assert.doesNotMatch(coach({ move, after: [] }), /stalemate|forced/i)
  const stalemate = new Chess('k7/8/2K5/1Q6/8/8/8/8 w - - 0 1').move('Qb6')
  assert.match(coach({ move: stalemate }), /Stalemate.*Black/)
  assert.match(coach({ start: stalemate.after }), /Black to move/)
})

test('a knight fork matters more than the pawn taken along the way', () => {
  const board = new Chess('r3k2r/pp2qppp/8/2ppP3/4nB2/2P5/P1P1QPPP/R4RK1 w kq - 1 15')
  const move = board.move('Rab1')
  const top = [new Chess(move.before).move('Qd3')]
  const after = [board.move('Nxc3')]
  const tip = coach({ move, top, after, label: 'Blunder' })
  assert.match(tip, /Nxc3.*forks the queen on e2 and the rook on b1\. Qd3 was better/)
  const miss = new Chess(move.after).move('c4')
  const winning = [...after, board.move('Qg4'), board.move('Nxb1')]
  const opportunity = coach({ move: miss, top: winning, label: 'Miss' })
  assert.match(opportunity, /misses Nxc3, which forks the queen on e2 and the rook on b1\.$/)
})

test('a bishop with an equal exchange available is not trapped', () => {
  const board = new Chess('r4rk1/p3qppp/1p6/3pP3/P1p1nB2/2P1Q3/2P2PPP/1R3RK1 w - - 0 18')
  const move = board.move('g3')
  const g5 = board.move('g5')
  const top = [new Chess(move.before).move('f3')]
  const tip = coach({ move, top, after: [g5], label: 'Blunder' })
  assert.match(tip, /g5.*traps the bishop on f4/)
  assert.match(coach({ move: g5 }), /traps the bishop on f4/)

  const open = new Chess(move.before)
  open.move('a5')
  const push = open.move('g5')
  assert.doesNotMatch(coach({ move: push }), /traps/)
  const escape = open.move('Bg3')
  assert.ok(escape)
})

test('a queen recapture can lead to a queen trade, not the loss of a queen for a bishop', () => {
  const board = new Chess('3rr1k1/p3qp1p/1p6/PR1pP1B1/2p1n3/2P1Q1P1/2P2P1P/5RK1 b - - 0 21')
  const move = board.move('Qxg5')
  const after = [board.move('Qxg5+'), board.move('Nxg5')]
  const tip = coach({ move, after, label: 'Best' })
  assert.match(tip, /takes the bishop.*trade of queens\.$/)
  assert.doesNotMatch(tip, /queen for a bishop/)
})
import { tacticalArrows } from './public/tacticalArrows.js'

test('pin arrows run through the pinned piece in either direction of play', () => {
  const bishop = moves('1. e4 e5 2. d4 Nc6 3. Nc3 Bb4').at(-1)
  const knight = new Chess('4k3/4q3/5n2/3p4/3P4/2PB1N2/2P5/4K3 w - - 0 1').move('Ne5')
  const arrows = (m) => tacticalArrows(new Chess(m.after), m)
  assert.deepEqual(arrows(bishop), [{ from: 'b4', to: 'e1', highlights: ['c3'] }])
  assert.deepEqual(arrows(knight), [{ from: 'e7', to: 'e1', highlights: ['e5'] }])
  const blocked = moves('1. e4 e5 2. Nf3 Nc6 3. Nc3 Bb4').at(-1)
  assert.deepEqual(arrows(blocked), [{ from: 'b4', to: 'c3', highlights: ['c3'] }])
})

test('a checking capture shows the legal pawn recapture and doubled pawns', () => {
  const board = new Chess('4k3/8/5n2/3p4/1b1P4/2NB1N2/1PP5/4K3 b - - 0 1')
  const move = board.move('Bxc3+')
  assert.deepEqual(tacticalArrows(board, move), [
    { from: 'b2', to: 'c3', highlights: ['c3', 'c2'] },
  ])
})

test('show both fork targets, and leave quiet moves clear', () => {
  const board = new Chess('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1')
  const move = board.move('Nc7+')
  assert.deepEqual(tacticalArrows(board, move).map((a) => a.to), ['e8', 'a8'])
  const start = new Chess()
  assert.deepEqual(tacticalArrows(start, start.move('e4')), [])
})

test('a pawn pin that a rook recapture makes harmless is not the reason a move is bad', () => {
  const start = 'r2q1rk1/ppp2ppp/b1np1n2/2b1p3/P3P3/2NP1NPP/1PP2PB1/R1BQR1K1 w - - 1 11'
  const move = new Chess(start).move('Be3')
  const board = new Chess(move.after)
  const after = [board.move('Bxe3'), board.move('Rxe3')]
  const top = [new Chess(start).move('Nd5')]
  const best = { cp: 336, pv: ['c3d5', 'f6d5', 'e4d5'] }
  const tip = coach({ move, top, after, best, evaluation: { cp: 19 }, label: 'Mistake' })
  assert.doesNotMatch(tip, /pins/)
  assert.match(tip, /Nd5 was better: after Nxd5, exd5 .*knight on c6/)
})

test('a move that lets the side ahead in material force a queen trade says so', () => {
  const start = 'r4rk1/p1pq2pp/3b2p1/8/3P4/1P2P1P1/P1P3QP/R1B1R1K1 b - - 0 18'
  const move = new Chess(start).move('c5')
  const board = new Chess(move.after)
  const after = ['Qd5+', 'Qf7', 'Qxf7+', 'Rxf7'].map((san) => board.move(san))
  const tip = coach({ move, after, label: 'Blunder', best: { cp: 209 }, evaluation: { cp: 611 } })
  assert.match(tip, /force a queen trade \(Qd5\+, Qf7, Qxf7\+\)\. Black is behind in material/)
  assert.doesNotMatch(tip, /\+6|winning \(/)
  assert.doesNotMatch(tip, /rook/)
})

test('a rook defended only by a pinned bishop is the reason, even after a pawn trade', () => {
  const start = '2rqr1k1/6pp/3b2p1/p1p5/P2P3P/1P2PRP1/1BP3Q1/3R2K1 b - - 0 25'
  const move = new Chess(start).move('g5')
  const board = new Chess(move.after)
  const after = ['dxc5', 'Rxc5', 'Ba3', 'Qb6'].map((san) => board.move(san))
  const tip = coach({ move, after, label: 'Blunder', best: { cp: 129 }, evaluation: { cp: 514 } })
  assert.match(tip, /dxc5 Rxc5, then Ba3 attacks the rook on c5/)
  assert.match(tip, /bishop on d6, is pinned to the queen by the rook on d1/)
})
