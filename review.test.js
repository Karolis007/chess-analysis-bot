import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { normalize } from './public/archive.js'
import { parseInfo, reconcile, score } from './public/engine.js'

test('archive accepts a username only', () => {
  assert.equal(normalize('  Test_Name-1 '), 'test_name-1')
  assert.throws(() => normalize('../games'))
})
test('engine converts black scores and mate signs to White’s perspective', () => {
  const line = parseInfo('info depth 9 seldepth 12 multipv 2 score cp 123 nodes 99 pv e7e5', -1)
  assert.equal(score(line), '-1.23')
  assert.equal(
    score(parseInfo('info depth 9 seldepth 12 multipv 1 score mate -2 nodes 99 pv e7e5', -1)),
    'M2',
  )
})
test('a forced mate supersedes an optimistic estimate for the played reply', () => {
  const data = [
    [
      { pv: ['f6d7'], cp: 170 },
      { pv: ['e6d7'], cp: 650 },
    ],
    [{ pv: ['b3b8'], mate: 2, cp: 99998 }],
  ]
  reconcile([{}, { move: { lan: 'f6d7', color: 'b' } }], data, 1)
  assert.equal(data[0][0].pv[0], 'e6d7')
  assert.equal(data[0][1].mate, 2)
})
test('review, mobile navigation and archive', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://127.0.0.1:4321/')
    await page.waitForFunction(
      () => document.querySelector('#progress').textContent.includes('complete'),
      null,
      { timeout: 60000 },
    )
    assert.equal(await page.isVisible('#summary'), true)
    assert.equal(await page.isVisible('#moves'), false)
    const counts = await page.locator('#counts b').allTextContents()
    assert.equal(
      counts.reduce((sum, n) => sum + Number(n), 0),
      33,
    )
    assert.equal(await page.locator('#advanced b').count(), 8)
    assert.match(await page.innerText('#accuracy'), /\d+\.\d%/)
    await page.click('#start')
    assert.equal(await page.locator('#moves .symbol:not(:empty)').count(), 33)
    assert.equal(await page.locator('#moves [title]').count(), 33)
    assert.equal(await page.locator('#lines button').count(), 3)
    await page.click('#ply30')
    assert.match(await page.innerText('#tip'), /mate in 2/)
    assert.doesNotMatch(await page.innerText('#grade'), /Best/)
    await page.click('#ply29')
    assert.doesNotMatch(await page.innerText('#grade'), /Blunder/)
    await page.locator('#lines button').nth(1).click()
    await page.click('#next')
    await page.click('#back')
    await page.click('#last')
    assert.match(await page.innerText('#tip'), /checkmate/)
    await page.click('#flip')
    await page.setViewportSize({ width: 375, height: 812 })
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 375)
    await checkArchive(page)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
async function checkArchive(page) {
  const game = {
    rules: 'chess',
    eco: 'https://example.org/openings/Very-Long-Chess-Opening-Name-With-Many-Variations-And-More-Details-Than-Fit-On-One-Line',
    white: { username: 'alice', result: 'win' },
    black: { username: 'bob', result: 'resigned' },
    pgn: '1. e4 e5 2. Nf3 1-0',
    end_time: 1700000000,
    time_class: 'rapid',
  }
  const seen = []
  await page.route('**/api/**', (route) => {
    const path = route.request().url().slice(-7)
    seen.push(path)
    const json = path === 'rchives' ? { archives: ['2023/10', '2023/11'] } : { games: [game] }
    return route.fulfill({ json })
  })
  await page.fill('#username', 'bob')
  await page.press('#username', 'Enter')
  await page.waitForSelector('.record:nth-child(2)')
  assert.deepEqual(seen, ['rchives', '2023/11', '2023/10'])
  await page.getByText('Win', { exact: true }).click()
  assert.equal(await page.locator('.record').count(), 0)
  await page.locator('#results button').last().click()
  await page.locator('.record').first().click()
  await page.click('#start')
  await page.waitForSelector('#lines button')
  assert.equal(
    await page.locator('#title').evaluate((n) => n.scrollWidth === n.clientWidth && n.clientHeight > 30),
    true,
  )
  await page.click('#overview')
  assert.equal(await page.isVisible('#summary'), true)
  await page.click('#start')
  assert.match(await page.innerText('#south'), /bob/)
}

import { evaluate, average, summarize } from './public/stats.js'
test('accuracy is symmetric for equivalent losses and excludes unscored moves', () => {
  const value = (color, cp) => evaluate({ color, lan: 'a', san: 'a' }, [{ pv: ['b'], cp: 0 }], { cp })
  assert.equal(value('w', -100).accuracy, value('b', 100).accuracy)
  assert.ok(value('w', -200).accuracy < value('w', -50).accuracy)
  assert.equal(average([]), '—')
  const move = { color: 'w', lan: 'a', san: 'a', before: '8/8/8/8/8/8/8/8 w - - 0 32' }
  const positions = [{}, { move }]
  const root = [{ pv: ['a'], cp: 0 }]
  assert.equal(summarize(positions, [root])[0].scores.Accuracy.length, 0)
  const [white, black] = summarize(positions, [root, [{ cp: 0 }]])
  assert.equal(average(white.scores.Endgame), '100.0%')
  assert.equal(average(white.scores.Opening), '—')
  assert.equal(average(black.scores.Accuracy), '—')
})
