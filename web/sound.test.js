import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { cueFor } from './public/sound.js'

const examples = [
  [{ san: 'e4', color: 'w' }, 'move-self'],
  [{ san: 'e5', color: 'b' }, 'move-opponent'],
  [{ san: 'exd6', captured: 'p' }, 'capture'],
  [{ san: 'O-O-O' }, 'castle'],
  [{ san: 'axb8=N', promotion: 'n', captured: 'r' }, 'promote'],
  [{ san: 'Bxf7+', captured: 'p' }, 'move-check'],
]

test('selects one clip, with check taking priority over other actions', () => {
  for (const [move, name] of examples) assert.equal(cueFor(move), name)
  assert.equal(cueFor({ san: 'O-O' }), 'castle')
  assert.equal(cueFor({ san: 'O-O+' }), 'move-check')
  assert.equal(cueFor({ san: 'a8=Q#', promotion: 'q' }), 'move-check')
  assert.equal(cueFor({ san: 'e5', color: 'b' }, 'b'), 'move-self')
  assert.equal(cueFor({ san: 'e4', color: 'w' }, 'b'), 'move-opponent')
  assert.equal(cueFor(null), null)
})

// Render in memory and compare the output against each original decoded MP3.
async function render([move, name]) {
  let context
  window.AudioContext = class extends OfflineAudioContext {
    constructor() {
      super(2, 48000, 48000)
      context = this
    }
    async resume() {}
  }
  const { playMove, playStart } = await import('./sound.js?test=' + name)
  if (move) await playMove(move)
  else await playStart()
  const response = await fetch('/sounds/' + name + '.mp3')
  const expected = await context.decodeAudioData(await response.arrayBuffer())
  let offset = 0
  if (name === 'game-end') {
    const check = await fetch('/sounds/move-check.mp3')
    offset = (await context.decodeAudioData(await check.arrayBuffer())).length
  }
  const output = (await context.startRendering()).getChannelData(0).subarray(offset)
  const reference = expected.getChannelData(0)
  return {
    type: response.headers.get('Content-Type'),
    audible: output.some((x) => Math.abs(x) > 0.01),
    matches: reference.every((x, i) => Math.abs(output[i] - x) < 0.00001),
  }
}

test('all eight MP3s play at original speed and volume, with game-end after checkmate', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    await page.route('http://127.0.0.1:4321/', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('http://127.0.0.1:4321/')
    for (const example of [...examples, [null, 'game-start'], [{ san: 'Rd8#' }, 'game-end']]) {
      const result = await page.evaluate(render, example)
      assert.deepEqual(result, { type: 'audio/mpeg', audible: true, matches: true }, example[1])
    }
  } finally {
    await browser.close()
  }
})
