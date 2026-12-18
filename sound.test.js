import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

// Render into memory so the test exercises Web Audio without playing on the user's speakers.
async function render(move) {
  let context
  window.AudioContext = class extends OfflineAudioContext {
    constructor() {
      super(1, 48000, 48000)
      context = this
    }
    async resume() {}
  }
  const { playMove } = await import('./sound.js?' + encodeURIComponent(move.san))
  playMove(move)
  const samples = (await context.startRendering()).getChannelData(0)
  const peak = (start, end) =>
    samples.subarray(start * 48, end * 48).reduce((max, value) => Math.max(max, Math.abs(value)), 0)
  return {
    peak: peak(0, 1000),
    earlyTap: peak(35, 70),
    lateTap: peak(80, 110),
    ring: peak(115, 145),
    finish: peak(190, 230),
  }
}

test('wooden taps, captures, castling and check signals are audible and distinct', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    await page.route('http://localhost/', (route) => route.fulfill({ body: '<!doctype html>' }))
    await page.route('**/sound.js*', (route) => route.fulfill({ path: 'public/sound.js' }))
    await page.goto('http://localhost/')
    const move = await page.evaluate(render, { san: 'e4', piece: 'p' })
    const capture = await page.evaluate(render, { san: 'exd5', captured: 'p' })
    const castle = await page.evaluate(render, { san: 'O-O' })
    const check = await page.evaluate(render, { san: 'Bxf7+', captured: 'p' })
    const mate = await page.evaluate(render, { san: 'Rd8#' })
    const promotion = await page.evaluate(render, { san: 'a8=Q', promotion: 'q' })
    for (const cue of [move, capture, castle, check, mate, promotion])
      assert.ok(cue.peak > 0.1 && cue.peak < 1)
    assert.ok(capture.earlyTap > move.earlyTap * 2)
    assert.ok(castle.lateTap > capture.lateTap * 2)
    assert.ok(check.ring > capture.ring * 2)
    assert.ok(mate.finish > check.finish * 2)
    assert.ok(promotion.finish > check.finish)
  } finally {
    await browser.close()
  }
})
