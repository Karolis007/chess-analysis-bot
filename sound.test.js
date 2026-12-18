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
  const { playMove } = await import('./sound.js?test=' + name)
  await playMove(move)
  const response = await fetch('/sounds/' + name + '.mp3')
  const expected = await context.decodeAudioData(await response.arrayBuffer())
  const output = (await context.startRendering()).getChannelData(0)
  const reference = expected.getChannelData(0)
  return {
    type: response.headers.get('Content-Type'),
    audible: output.some((x) => Math.abs(x) > 0.01),
    matches: reference.every((x, i) => Math.abs(output[i] - x) < 0.00001),
  }
}

test('all six MP3s decode and play at original speed and volume', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    await page.route('http://127.0.0.1:4321/', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('http://127.0.0.1:4321/')
    for (const example of examples) {
      const result = await page.evaluate(render, example)
      assert.deepEqual(result, { type: 'audio/mpeg', audible: true, matches: true }, example[1])
    }
  } finally {
    await browser.close()
  }
})
