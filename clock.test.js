import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from './public/chesslogic.js'
import { formatClock } from './public/moveTimes.js'

test('both clocks follow recorded positions without adding the increment twice', () => {
  const positions = parse('[TimeControl "180+2"]\n\n1. e4 {[%clk 0:03:01.5]} e5 {[%clk 0:02:59]} 2. Nf3 {[%clk 0:02:58]}')
  assert.deepEqual(positions.map(p => p.remaining), [
    { w: 180, b: 180 }, { w: 181.5, b: 180 }, { w: 181.5, b: 179 }, { w: 178, b: 179 },
  ])
  assert.deepEqual(positions.map(p => p.spent), [null, 0.5, 3, 5.5])
})

test('missing timestamps do not shift times onto other moves', () => {
  const positions = parse('1. e4 {[%clk 0:01:00]} e5 2. Nf3 {[%clk 0:00:57.3]} Nc6 {[%clk 0:00:00]}')
  assert.equal(positions[2].remaining.b, undefined)
  assert.deepEqual(positions[4].remaining, { w: 57.3, b: 0 })
  assert.equal(parse('1. d4')[1].remaining, undefined)
})

test('clock handles hours, low time and zero', () => {
  assert.deepEqual([3601, 180, 59.7, 0].map(formatClock), ['1:00:01', '3:00', '0:59.7', '0:00.0'])
})
