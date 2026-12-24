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
    await page.addInitScript(monitorPlayback)
    await page.goto('http://127.0.0.1:4321/')
    assert.equal(await page.isVisible('#start'), false)
    await checkGraph(page)
    await page.waitForFunction(() => document.querySelector('#summaryProgress').textContent.includes('Refining'))
    assert.equal(await page.isVisible('#start'), false)
    await page.waitForSelector('#start', { timeout: 60000 })
    assert.match(await page.evaluate(() => window.engineName), /^id name Stockfish 19\b/)
    assert.equal(await page.locator('#board [data-square=e4] img').count(), 1)
    assert.equal(await page.isVisible('#start'), true)
    await checkTrendNavigation(page)
    await checkSavedReview(page)
    await checkSummary(page)
    await checkAnnotations(page)
    await checkPractice(page)
    await checkPlayback(page)
    // Number of Lines defaults to 3 in the analysis settings.
    await page.waitForSelector('#lines button:nth-child(3)')
    await page.click('#lines button:nth-child(3)')
    await page.click('#moves .turn .current')
    await page.click('#ply30')
    assert.match(await page.innerText('#tip'), /mate in 2/)
    assert.match(await page.innerText('#grade'), /Mistake|Blunder/)
    // Mako names the reply that starts the mate rather than listing alternatives.
    assert.match(await page.innerText('#tip'), /starting with \S+/)
    assert.doesNotMatch(await page.innerText('#tip'), /instead/i)
    await page.click('#ply29')
    assert.doesNotMatch(await page.innerText('#grade'), /Blunder/)
    await page.locator('#lines button').nth(1).click()
    await page.click('#next')
    await page.click('#moves .turn .current')
    await page.click('#last')
    assert.match(await page.innerText('#tip'), /checkmate/)
    assert.equal(await page.innerText('#score'), '1-0')
    assert.equal(await page.locator('#white').evaluate((n) => n.style.height), '100%')
    await page.click('#flip')
    await page.setViewportSize({ width: 375, height: 812 })
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 375)
    await checkArchive(page)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
async function checkAnnotations(page) {
  const square = (name) => page.locator(`#board [data-square="${name}"]`)
  const arrows = page.locator('#board .annotations path')
  async function draw(from, to) {
    const before = await arrows.count()
    await square(from).hover()
    await page.mouse.down({ button: 'right' })
    await square(to).hover()
    assert.equal(await arrows.count(), before)
    await page.mouse.up({ button: 'right' })
  }
  for (const [from, to] of [['g1', 'f3'], ['c4', 'e3']]) {
    await draw(from, to)
    const tip = await arrows.evaluate((path) => {
      const point = path.getPointAtLength(path.getTotalLength() / 2)
      const { x, y } = point.matrixTransform(path.getScreenCTM())
      return document.elementFromPoint(x, y).closest('[data-square]').dataset.square
    })
    assert.equal(tip, to)
    assert.match(await arrows.getAttribute('d'), /H 2\.1 V/)
    await draw('a2', 'a4')
    assert.equal(await arrows.count(), 2)
    await draw(from, to)
    assert.equal(await arrows.count(), 1)
    await square('d5').click({ button: 'right' })
    assert.equal(await page.locator('#board .marked').count(), 1)
    await square('d5').click()
    assert.equal(await page.locator('#board .marked, #board .annotations').count(), 0)
    await page.click('#flip')
  }
}
async function checkTrendNavigation(page) {
  const chart = page.locator('#trend')
  const { width } = await chart.boundingBox()
  const position = { x: (width * 10) / 33, y: 8 }
  await chart.hover({ position })
  assert.match(await page.innerText('#trendMove'), /^5\.\.\. /)
  assert.match(await page.innerText('#trendScore'), /^[+-]?\d+\.\d{2}$/)
  assert.equal(await page.isVisible('#summary'), true)
  await chart.click({ position })
  await page.waitForSelector('#ply10.current')
  await checkCaptures(page)
  await page.click('#overview')
  await chart.hover({ position: { x: width - 1, y: 10 } })
  assert.equal(await page.innerText('#trendScore'), '1-0')
  await page.mouse.move(0, 0)
  assert.equal(await page.isVisible('#trendTip'), false)
}
async function checkCaptures(page) {
  const taken = (id) => page.locator('#' + id + ' .captures img')
    .evaluateAll((images) => images.map((image) => image.dataset.piece))
  assert.deepEqual(await taken('north'), ['wP', 'wN'])
  assert.deepEqual(await taken('south'), ['bP', 'bB'])
  await page.click('#flip')
  assert.deepEqual(await taken('north'), ['bP', 'bB'])
  await page.click('#prev')
  assert.deepEqual(await taken('south'), ['wN'])
  await page.click('#flip')
  await page.click('#first')
  assert.equal(await page.locator('.captures img').count(), 0)
}
async function checkSavedReview(page) {
  const grades = () => page.locator('#moves button').evaluateAll((buttons) => buttons.map((b) => b.title))
  const original = await grades()
  await page.reload()
  await page.waitForSelector('#start', { timeout: 5000 })
  assert.equal(await page.isVisible('#summaryProgress'), false)
  assert.equal(await page.isVisible('#openAnalysis'), true)
  assert.equal(await page.evaluate(() => window.workerCount), 0)
  assert.deepEqual(await grades(), original)
}
function monitorPlayback() {
  window.workerCount = 0
  window.Worker = class extends Worker {
    constructor(...args) {
      super(...args)
      window.workerCount++
      this.addEventListener('message', ({ data }) => {
        if (data.startsWith('id name ')) window.engineName = data
      })
    }
  }
  window.strikes = 0
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.strikes++
    return start.apply(this, args)
  }
}
async function checkSummary(page) {
  assert.equal(await page.isVisible('#summary'), true)
  assert.equal(await page.isVisible('#moves'), false)
  assert.equal(await page.locator('#counts .stat').count(), 11)
  assert.match(await page.innerText('#story button'), /^\d+\.+\S+$/)
  assert.match(await page.innerText('#skills'), /^Skills\s+\+?\d+\s+\+?\d+$/)
  assert.equal(await page.locator('#ply1').getAttribute('title'), 'Book')
  const counts = await page.locator('#counts b').allTextContents()
  assert.equal(
    counts.reduce((sum, n) => sum + Number(n), 0),
    33,
  )
  assert.equal(await page.locator('#advanced b').count(), 8)
  assert.match(await page.innerText('#accuracy'), /^Accuracy\s+\d+\.\d/)
  const board = page.locator('#board')
  const geometry = () => board.evaluate(async (el) => {
    await Promise.all(el.closest('#studio').getAnimations().map((animation) => animation.finished))
    const rect = el.getBoundingClientRect()
    return [rect.width, rect.height, rect.x, rect.y + window.scrollY]
  })
  const size = await geometry()
  await page.click('#start')
  assert.deepEqual(await geometry(), size)
  assert.equal(await page.locator('.history .transport button').count(), 5)
  assert.equal(await page.isVisible('header #gear'), true)
  assert.equal(await page.isVisible('.reviewTools #flip'), true)
  assert.equal(await page.isVisible('#analysis'), false)
  const badges = await page.locator('#moves .symbol:not(:empty)').count()
  assert.ok(badges > 0 && badges < 17)
  assert.equal(await page.locator('#moves button[title]').count(), 33)
  assert.equal(await page.locator('#moves [title="Book"] .symbol:not(:empty)').count(), 1)
  assert.equal(
    await page
      .locator(
        '#moves :is([title="Excellent"],[title="Good"],[title="Inaccuracy"]) .symbol:not(:empty)',
      )
      .count(),
    0,
  )
  assert.match(await page.innerText('#tip'), /center/)
}
async function checkPlayback(page) {
  const strikes = () => page.evaluate(() => window.strikes)
  assert.equal(await strikes(), 1)
  await page.click('#next')
  const forward = await strikes()
  await page.click('#prev')
  assert.equal(await strikes(), forward + 1)
  await page.click('#next')
  const first = await strikes()
  assert.ok(first > 0)
  await toggleSound(page)
  await page.keyboard.press('ArrowRight')
  assert.equal(await strikes(), first)
  assert.equal(await page.evaluate(() => localStorage.getItem('tempo.sound')), 'off')
  await toggleSound(page)
  const unmuted = await strikes()
  await page.click('#toggleAnalysis')
  await page.locator('#lines button').first().click()
  assert.ok((await strikes()) > unmuted)
  await page.click('#moves .turn .current')
  const before = await strikes()
  await page.click('#play')
  await page.waitForSelector('#ply4.current')
  await page.click('#play')
  assert.ok((await strikes()) > before)
}
async function checkArchive(page) {
  const game = {
    rules: 'chess',
    accuracies: { white: 77.18, black: 82.95 },
    eco: 'https://example.org/openings/Very-Long-Chess-Opening-Name-With-Many-Variations-And-More-Details-Than-Fit-On-One-Line',
    white: { username: 'alice', rating: 565, result: 'win' },
    black: { username: 'bob', rating: 640, result: 'resigned' },
    pgn: '1. e4 e5 2. Nf3 1-0',
    end_time: 1700000000,
    time_class: 'rapid',
  }
  await page.route('https://images.chesscomfiles.com/test-avatar.svg', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"/>' }),
  )
  const seen = []
  await page.route('**/api/**', (route) => {
    const user = route.request().url().split('/').pop()
    if (['alice', 'bob'].includes(user))
      return route.fulfill({
        json: {
          country: 'https://api.chess.com/pub/country/' + (user === 'alice' ? 'NO' : 'FR'),
          avatar: user === 'alice' ? 'https://images.chesscomfiles.com/test-avatar.svg' : null,
        },
      })
    const path = route.request().url().slice(-7)
    seen.push(path)
    const json = path === 'rchives' ? { archives: ['2023/10', '2023/11'] } : { games: [{ ...game, url: 'https://www.chess.com/game/live/' + path }] }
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
  await page.waitForSelector('#players .portrait')
  assert.deepEqual(await page.locator('#players b').allTextContents(), ['alice', 'bob'])
  assert.equal(await page.innerText('#players .avatar.dark'), 'B')
  assert.equal(await page.innerText('#performance span'), 'Game Rating')
  assert.equal(await page.locator('#performance b').count(), 2)
  assert.equal(await page.locator('#accuracy .stat').count(), 1)
  assert.equal(await page.innerText('#accuracy span'), 'Accuracy')
  // Chess.com's archived accuracy is ignored; Tempo shows its own.
  assert.notDeepEqual(await page.locator('#accuracy b').allTextContents(), ['77.1', '82.9'])
  assert.equal(await page.locator('#accuracy [title="Tempo estimate from Stockfish 19"]').count(), 2)
  assert.doesNotMatch(
    await page.innerText('#summary'),
    /Account rating|Chess.com accuracy|77.18%|82.95%/,
  )
  await page.click('#openAnalysis')
  await page.waitForSelector('#lines button')
  assert.match(await page.innerText('#played'), /e4/)
  await page.click('#toggleAnalysis')
  assert.equal(await page.isVisible('#analysis'), false)
  await page.click('#overview')
  assert.equal(await page.isVisible('#summary'), true)
  await page.click('#start')
  assert.match(await page.innerText('#south'), /bob/)
  await page.waitForSelector('#south .flag')
  assert.equal(await page.getAttribute('#south .flag', 'alt'), '🇫🇷')
  assert.equal(await page.innerText('#south .elo'), '640')
  await page.click('#flip')
  assert.equal(await page.getAttribute('#south .flag', 'alt'), '🇳🇴')
  assert.equal(await page.innerText('#south .elo'), '565')
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 375)
}

import { evaluate, average, summarize } from './public/stats.js'
test('accuracy is symmetric for equivalent losses and excludes unscored moves', () => {
  const value = (color, cp) =>
    evaluate({ color, lan: 'a', san: 'a' }, [{ pv: ['b'], cp: 0 }], { cp })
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

import { aggregate, performance } from './public/accuracy.js'
test('all eleven grades reflect tactical context and expected loss', () => {
  const move = { color: 'w', lan: 'a', san: 'Nf3' }
  const grade = (cp, features = {}, best = 0, optimal = false) => {
    const lines = [
      { pv: [optimal ? 'a' : 'b'], cp: best },
      { pv: ['c'], cp: optimal ? cp : best - 1 },
    ]
    return evaluate(move, lines, { cp }, features).label
  }
  assert.equal(grade(-100, { sacrifice: true }, 0, true), 'Brilliant')
  assert.equal(grade(-300, {}, 0, true), 'Great')
  assert.equal(grade(-40, { distinct: true }), 'Good')
  assert.equal(grade(-40, { distinct: true, narrowReply: true }), 'Tricky')
  assert.equal(grade(-40, { distinct: true, narrowReply: true, retreat: true }), 'Good')
  assert.equal(grade(-10, { book: true }), 'Book')
  assert.equal(grade(-10, {}, 0, true), 'Best')
  assert.equal(grade(-10), 'Excellent')
  assert.equal(grade(-40), 'Good')
  assert.equal(grade(-80), 'Inaccuracy')
  assert.equal(grade(-160), 'Mistake')
  assert.equal(grade(0, { opportunity: true }, 300), 'Miss')
  assert.equal(grade(-300), 'Blunder')
})
test('accuracy and rating estimates use local analysis', () => {
  const game = { white: { rating: 800, result: 'win' }, black: { rating: 800, result: 'resigned' } }
  const players = [
    { decisions: 12, accuracy: 85 },
    { decisions: 12, accuracy: 65 },
  ]
  const [white, black] = performance(game, players)
  assert.ok(white > 800 && black < 800)
  players[0].decisions = 2
  assert.equal(performance(game, players), null)
  assert.equal(aggregate([], []), null)
  assert.ok(aggregate([100, 40], [1, 3]) < aggregate([100, 40], [3, 1]))
})
import { candidates } from './public/engine.js'
test('a partial search with duplicated moves cannot replace a full set', () => {
  const first = { pv: ['e2e4'] },
    second = { pv: ['d2d4'] },
    third = { pv: ['g1f3'] }
  const batch = new Map([
    [9, [first, second, third]],
    [10, [second, second, third]],
  ])
  assert.deepEqual(candidates(batch, 3), [first, second, third])
})

async function checkPractice(page) {
  const tile = (s) => page.locator('[data-square="' + s + '"]')
  const board = page.locator('#board')
  const start = await board.getAttribute('aria-label')
  await toggleSound(page)
  await tile('e7').dragTo(tile('e4'))
  assert.equal(await board.getAttribute('aria-label'), start)
  await tile('c7').dragTo(tile('c5'))
  await tile('g1').dragTo(tile('f3'))
  await page.waitForSelector('#board.trial')
  await page.waitForSelector('#board [data-square=f3] .symbol')
  assert.match(await page.innerText('#grade'), /^Nf3 · (?!Analyzing)/)
  // Mako explains a tried move too, once the engine has graded it.
  await page.waitForFunction(() => /^Nf3 /.test(document.querySelector('#tip').textContent))
  assert.equal(await page.innerText('.branch .current'), '2. Nf3')
  await page.click('#prev')
  assert.match(await page.innerText('.branch .current'), /c5/)
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.innerText('.branch .current'), '2. Nf3')
  await page.click('#ply1')
  assert.equal(await board.getAttribute('aria-label'), start)
  await page.locator('.branch button').first().click()
  await tile('d2').click()
  await tile('d4').click()
  assert.equal(await page.locator('.branch button').count(), 3)
  await page.getByText('2. Nf3', { exact: true }).click()
  assert.equal(await tile('f3').locator('img').count(), 1)
  await page.click('#prev')
  await page.click('#prev')
  assert.equal(await board.getAttribute('aria-label'), start)
  await page.click('#first')
  for (const [a, b] of [
    ['f2', 'f3'],
    ['e7', 'e5'],
    ['g2', 'g4'],
  ]) {
    await tile(a).dragTo(tile(b))
  }
  await page.waitForSelector('#board [data-square=g4] .symbol')
  assert.match(await page.innerText('#grade'), /g4 · Blunder/)
  await tile('d8').dragTo(tile('h4'))
  await page.waitForSelector('#board [data-square=h4] .symbol')
  assert.match(await page.innerText('#grade'), /Qh4# · (Best|Great)/)
  assert.equal(await page.innerText('#score'), '0-1')
  assert.equal(await page.locator('#white').evaluate((n) => n.style.height), '0%')
  await page.click('#ply1')
  await toggleSound(page)
}

test('promotion options and board orientation on a touch screen', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 375, height: 812 } })
    await page.goto('http://127.0.0.1:4321/')
    await page.evaluate(async () => {
      const { open } = await import('/studio.js')
      const { sample } = await import('/archive.js')
      open({ ...sample, pgn: '[SetUp "1"]\n[FEN "7k/P7/8/8/8/8/8/7K w - - 0 1"]\n\n1. a8=Q+ *' })
    })
    await page.tap('#start')
    await page.tap('#first')
    await page.tap('#flip')
    await page.tap('[data-square="a7"]')
    await page.tap('[data-square="a8"]')
    await page.tap('#promotions [title="Promote to Knight"]')
    await page.waitForFunction(() => /a8=N|enough material/.test(document.querySelector('#tip').textContent))
    await page.tap('#prev')
    assert.equal(await page.locator('[data-square="a7"] img').count(), 1)
  } finally {
    await browser.close()
  }
})

async function checkGraph(page) {
  const initial = await page.locator('#board').getAttribute('aria-label')
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#trend')
    const ctx = canvas.getContext('2d')
    const filled = (x) => ctx.getImageData(x, canvas.height - 2, 1, 1).data[3] > 0
    return filled(80) && !filled(810)
  })
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#trend')
    return canvas.getContext('2d').getImageData(898, canvas.height - 2, 1, 1).data[3] > 0
  })
  assert.equal(await page.locator('#board').getAttribute('aria-label'), initial)
}

// Sound lives in the header gear menu, so open it, flip the switch and close it again.
async function toggleSound(page) {
  await page.click('#gear')
  await page.click('#sound')
  await page.click('#gear')
}
