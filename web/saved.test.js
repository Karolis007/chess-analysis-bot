import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const now = new Date()
const month = (back) => {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1))
  return date.getUTCFullYear() + '/' + String(date.getUTCMonth() + 1).padStart(2, '0')
}
const game = (id, back) => ({
  white: { username: 'Alice', result: 'win' },
  black: { username: 'Bob', result: 'resigned' },
  url: 'https://www.chess.com/game/live/' + id,
  end_time: back ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 10) / 1000 : Math.floor(now / 1000) + id,
  time_class: 'rapid',
  rules: 'chess',
  pgn: '[SetUp "1"]\n[FEN "6k1/5ppp/8/8/8/8/6PP/4R1K1 w - - 0 1"]\n\n1. Rc1 h6 2. Rc8+ Kh7 1-0',
})

// The desktop app gets its window and engine from Tauri, so stand in for both.
const desktop = () => {
  const window = { getCurrentWindow: () => ({ isMaximized: async () => false }) }
  const core = { Channel: class {}, invoke: async () => {} }
  Object.assign(globalThis, { isTauri: true, __TAURI__: { window, core } })
  // The scan waits for game reviews, so keep the sample game's review short.
  localStorage.setItem('tempo.settings', JSON.stringify({ reviewEngine: 'lite', strength: 'fast', depth: '12' }))
}

// Opens Tempo in a new browser process on the same data folder, like restarting the app.
async function launch(folder, archive, run) {
  const context = await chromium.launchPersistentContext(folder, { channel: 'chrome', headless: true })
  try {
    await context.addInitScript(desktop)
    const asked = []
    await context.route('https://api.chess.com/**', (route) => {
      const path = route.request().url().split('/games/')[1]
      if (!archive) return route.fulfill({ status: 503, json: {} })
      if (path) asked.push(path)
      if (path === 'archives') return route.fulfill({ json: { archives: Object.keys(archive).map((m) => 'x/' + m) } })
      return route.fulfill({ json: { games: archive[path] || [] } })
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://127.0.0.1:4321')
    await run(page, asked)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
}
const says = (page, target, text) =>
  page.waitForFunction(([t, s]) => document.querySelector(t)?.innerText.includes(s), [target, text], { timeout: 60000 })

test('games and finished scans survive closing and reopening the app', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'tempo-saved-'))
  const archive = { [month(3)]: [game(1, 3)], [month(2)]: [game(2, 2)], [month(0)]: [game(3, 0)] }
  try {
    await launch(folder, archive, async (page, asked) => {
      await page.fill('#username', 'alice')
      await page.press('#username', 'Enter')
      await says(page, '#status', 'alice · 3 games')
      assert.equal(asked.length, 4)
      await page.click('#train')
      assert.equal(await page.isVisible('#trainingStatus'), false)
      await page.getByRole('button', { name: 'Begin scan' }).click()
      await says(page, '#trainingStatus', 'Up to date')
      await says(page, '#trainingStatus', '3 of 3 games saved')
    })

    archive[month(0)].unshift(game(4, 0))
    await launch(folder, archive, async (page, asked) => {
      await says(page, '#status', 'alice · 4 games')
      assert.deepEqual(asked, ['archives', month(0)], 'finished months are not downloaded again')
      assert.equal(await page.locator('#list > *').count(), 4)
      await page.click('#train')
      await says(page, '#trainingStatus', '3 of 4 games saved')
      assert.equal(await page.isVisible('.scan-badge'), false, 'nothing scans until asked')
      await page.getByRole('button', { name: 'Continue scan' }).click()
      await says(page, '#trainingStatus', '4 of 4 games saved')
    })

    await launch(folder, null, async (page) => {
      await says(page, '#status', '4 games loaded. Chess.com is unavailable')
      assert.equal(await page.locator('#list > *').count(), 4)
      await page.click('#train')
      await says(page, '#trainingStatus', '4 of 4 games saved')
      assert.match(await page.innerText('#trainingContent'), /Seen in 4 games/)

      // Refresh finishes an import that stopped early.
      const asked = []
      await page.route('https://api.chess.com/**', (route) => {
        const path = route.request().url().split('/games/')[1]
        if (path) asked.push(path)
        const json = path === 'archives' ? { archives: Object.keys(archive).map((m) => 'x/' + m) } : { games: archive[path] || [] }
        return route.fulfill({ json })
      })
      await page.click('#library')
      await page.click('#refresh')
      await says(page, '#status', 'alice · 4 games')
      assert.deepEqual(asked, ['archives', month(0)])
    })
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})

test('the sidebar shows a running scan on every page, collapsed or not', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'tempo-badge-'))
  const many = Array.from({ length: 90 }, (_, i) => game(i, 0))
  try {
    await launch(folder, { [month(0)]: many }, async (page) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.fill('#username', 'alice')
      await page.press('#username', 'Enter')
      await says(page, '#status', 'alice · 90 games')
      await page.click('#train')
      // Hovering enlarges an icon, so measure with the pointer away and that settled.
      const icon = async () => {
        await page.mouse.move(700, 450)
        await page.waitForTimeout(400)
        return page.locator('#train svg').boundingBox()
      }
      const still = await icon()
      await page.getByRole('button', { name: 'Begin scan' }).click()
      await says(page, '#trainingStatus', 'Scanning your games')
      const loader = await page.$('.scan-loader')
      await page.click('#library')
      await page.waitForSelector('.scan-badge', { state: 'visible' })
      await page.waitForSelector('.scan-badge[data-state=active]')
      await page.waitForFunction(() => parseInt(document.querySelector('.scan-amount').textContent) > 0)
      assert.deepEqual(await icon(), still, 'the icon does not move')
      await page.click('#collapse')
      await page.waitForFunction(() => document.querySelector('#sidebar').offsetWidth === 76)
      assert.equal(await page.isVisible('.scan-badge'), true)
      assert.equal(await page.isVisible('.scan-amount'), false)
      assert.deepEqual(await icon(), still)
      await page.hover('#train')
      assert.match(await page.innerText('.rail-tip.on'), /^Training · Scanning \d+%$/)
      await page.click('#train')
      assert.equal(await loader.evaluate((n) => n.isConnected), true, 'the loading icon is never rebuilt')
    })
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})
