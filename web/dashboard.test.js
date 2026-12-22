import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { playerStats } from './public/playerStats.js'

const game = {
  url: 'https://www.chess.com/game/live/123',
  white: { username: 'alice', rating: 920, result: 'checkmated' },
  black: { username: 'bob', rating: 890, result: 'win' },
  rated: true, rules: 'chess', time_class: 'rapid', outcome: 'Loss',
  title: 'Fool’s Mate', end_time: 1700000000, accuracies: { white: 50, black: 100 },
  pgn: '1. f3 e5 2. g4 Qh4# 0-1',
}

test('dashboard separates rating pools, score sources and player colors', () => {
  const win = { ...game, url: 'win', flip: true, outcome: 'Win', end_time: 1600000000 }
  const all = [game, win, { ...game, time_class: 'bullet' }, { ...game, rated: false, url: 'casual' }]
  const stats = playerStats(all, 'rapid', { win: ['18', '97.1'] })
  assert.deepEqual(stats.outcomes, { Win: 1, Draw: 0, Loss: 2 })
  assert.deepEqual(stats.ratings.map(p => p.value), [890, 920])
  assert.deepEqual(stats.tempo.map(p => p.value), [97.1])
  assert.deepEqual(stats.archived.map(p => p.value), [100, 50, 50])
  assert.equal(stats.top[0].wins, 1)
})

test('opponent dashboards work on a phone without switching accounts', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/api/**', route => {
      const path = route.request().url()
      const json = path.endsWith('archives') ? { archives: ['2023/11'] } :
        path.endsWith('2023/11') ? { games: [game] } : {}
      return route.fulfill({ json })
    })
    await page.goto('http://127.0.0.1:4321/')
    await page.fill('#username', 'alice')
    await page.press('#username', 'Enter')
    await page.click('.record b[data-profile="bob"]')
    await page.waitForSelector('#dashboard .resultsPanel')
    assert.match(await page.innerText('#dashboard'), /100.0% wins/)
    await page.keyboard.press('Escape')
    await page.waitForSelector('#dashboard', { state: 'hidden' })
    assert.equal(await page.evaluate(() => localStorage.getItem('tempo.name')), 'alice')
    assert.deepEqual(await page.locator('nav button').allTextContents(), ['Analysis', 'Games', 'Training'])
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
