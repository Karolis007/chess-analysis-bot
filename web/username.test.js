import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const offline = (route) => route.fulfill({ status: 503, json: {} })
const reachable = (route) =>
  route.fulfill({ json: route.request().url().endsWith('archives') ? { archives: ['2023/11'] } : { games: [] } })

// The desktop app gets its window and engine from Tauri, so stand in for both.
const desktop = () => {
  const window = { getCurrentWindow: () => ({ isMaximized: async () => false }) }
  const core = { Channel: class {}, invoke: async () => {} }
  Object.assign(globalThis, { isTauri: true, __TAURI__: { window, core } })
}

async function remembers({ setup, api, respond }) {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const context = await browser.newContext()
    if (setup) await context.addInitScript(setup)
    await context.route(api, respond)
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:4321')
    await page.fill('#username', 'Alice')
    await page.press('#username', 'Enter')
    await page.waitForFunction(() => /0 games|unavailable/.test(document.querySelector('#status').textContent))
    await page.close()

    const asked = []
    context.on('request', (request) => asked.push(request.url()))
    const reopened = await context.newPage()
    await reopened.goto('http://127.0.0.1:4321')
    await reopened.waitForFunction(() => document.querySelector('#username').value)
    assert.equal(await reopened.inputValue('#username'), 'alice')
    await reopened.waitForFunction(() => /0 games|unavailable/.test(document.querySelector('#status').textContent))
    assert.ok(asked.some((url) => url.includes('/alice/games/archives')), 'games load again on their own')
  } finally {
    await browser.close()
  }
}

test('the browser version remembers the username', () => remembers({ api: '**/api/**', respond: reachable }))
test('the username survives Chess.com being unavailable', () => remembers({ api: '**/api/**', respond: offline }))
test('the desktop version remembers the username', () =>
  remembers({ setup: desktop, api: 'https://api.chess.com/**', respond: reachable }))
test('the desktop version remembers the username when Chess.com is unavailable', () =>
  remembers({ setup: desktop, api: 'https://api.chess.com/**', respond: offline }))
