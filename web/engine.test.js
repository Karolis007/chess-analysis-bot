import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

// Runs in the page: collect one fixed-size search from an engine.
async function search(lean) {
  const { openEngine } = await import('/engineLoader.js')
  const worker = lean ? openEngine('/fish.js') : new Worker('/fish.js')
  const lines = []
  await new Promise((resolve, reject) => {
    worker.onerror = reject
    worker.onmessage = ({ data }) => {
      if (data === 'uciok') worker.postMessage('go depth 12 nodes 40000')
      if (/^(info depth|bestmove)/.test(data)) lines.push(data.replace(/ (time|nps) \d+/g, ''))
      if (data.startsWith('bestmove')) resolve()
    }
    worker.postMessage('uci')
  })
  worker.terminate()
  return lines
}
test('the low-memory engine searches exactly like the stock one', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    await page.goto('http://127.0.0.1:4321/')
    const stock = await page.evaluate(search, false)
    assert.ok(stock.length > 5)
    assert.deepEqual(await page.evaluate(search, true), stock)
  } finally {
    await browser.close()
  }
})
