import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const now = Math.floor(Date.now() / 1000)
function game(i) {
  return {
    white: { username: 'Test', result: 'win' },
    black: { username: 'Bob', result: 'resigned' },
    url: 'game' + i,
    end_time: now - [1000, 5000, 86400 * 50][i],
    time_class: 'rapid',
    rules: 'chess',
    pgn: '[SetUp "1"]\n[FEN "6k1/5ppp/8/8/8/8/6PP/4R1K1 w - - 0 1"]\n\n1. Rc1 h6 2. Rc8+ Kh7 1-0',
  }
}

async function account(page) {
  const games = [game(0), game(1), game(2), game(0)]
  await page.route('**/api/**', (route) => {
    const path = route.request().url()
    const data = path.endsWith('archives')
      ? { archives: ['x/2026/12'] }
      : { games: path.includes('/bob/') ? [] : games }
    return route.fulfill({ json: data })
  })
  await page.fill('#username', 'test')
  await page.press('#username', 'Enter')
  await page.click('#train')
  await onboarding(page)
  await page.waitForFunction(
    () => document.querySelector('#trainingStatus').innerText.includes('3 of 3'),
    null,
    { timeout: 90000 },
  )
  assert.match(await page.innerText('#trainingContent'), /Seen in 3 games/)
}

async function onboarding(page) {
  const start = page.getByRole('button', { name: 'Begin scan' })
  await page.getByText('test · 3 games available').waitFor()
  assert.equal(await page.isVisible('#trainingTabs'), false)
  await page.click('#trainingDates > button')
  await page.getByText('Last 30 days', { exact: true }).click()
  await page.getByText(/test · 2 games in range/).waitFor()
  await page.getByText('Try a sample', { exact: true }).click()
  await page.click('#lessonBack')
  await page.reload()
  await page.click('#train')
  await page.getByText(/test · 2 games in range/).waitFor()
  await page.click('#trainingDates > button')
  await page.getByText('All time', { exact: true }).click()
  await start.click()
  assert.equal(await start.count(), 0)
}

async function lesson(page) {
  const click = (target) => page.click('#practiceBoard [data-square=' + target + ']')
  await page.click('.training-hero button')
  await click('e1')
  await click('c1')
  await page.waitForSelector('#lessonPanel:has-text("Try another move")')
  await page.locator('#lessonPanel button').filter({ hasText: 'Try again' }).click()
  await click('e1')
  await click('e8')
  await page.waitForSelector('#lessonPanel:has-text("Well played")')
  await page.getByText('Next puzzle', { exact: true }).click()
  await page.waitForSelector('#lessonPanel:has-text("Practice position")')
  assert.equal(await page.locator('#practiceBoard .engine, #practiceBoard .lit').count(), 0)
  await click('f7')
  await click('h7')
  await page.waitForSelector('#lessonPanel:has-text("Well played")')
  await page.click('#lessonBack')
  await page.getByText('Progress', { exact: true }).click()
  assert.match(await page.innerText('#trainingContent'), /1 of 1 solved/)
}

async function ranges(page) {
  await page.click('#trainingDates > button')
  await page.getByText('Custom dates', { exact: true }).click()
  const day = page.locator('.date-days button:enabled').first()
  await day.click()
  await day.click()
  await page.click('#trainingDates > button')
  await page.getByText('Last 30 days', { exact: true }).click()
  assert.match(await page.innerText('#trainingStatus'), /2 of 2/)
  await page.reload()
  await page.click('#train')
  await page.waitForFunction(() =>
    document.querySelector('#trainingStatus').innerText.includes('2 of 2'),
  )
  assert.match(await page.innerText('#trainingContent'), /Seen in 2 games/)
}

async function recovery(page) {
  const result = await page.evaluate(async (fixture) => {
    const { TrainingQueue } = await import('./trainingQueue.js')
    const { records } = await import('./trainingStore.js')
    const user = 'test'
    const batch = Array.from({ length: 65 }, (_, i) => ({ ...fixture, url: 'game' + i }))
    const first = new TrainingQueue(user, () => {})
    await first.ready
    first.busy = () => true
    first.add(batch)
    if (first.running || first.engine.worker) throw Error('Archive import started the scanner')
    first.begin()
    const deadline = Date.now() + 5000
    while (!first.waiting && !first.error && Date.now() < deadline)
      await new Promise((r) => setTimeout(r, 25))
    if (!first.waiting) throw Error('Did not yield to foreground analysis')
    const paused = first.completed.size
    first.dispose()
    const next = new TrainingQueue(user, () => {})
    await next.ready
    next.add(batch)
    const resumed = next.next().id
    if (next.running) throw Error('Reopening resumed analysis before the user requested it')
    next.begin()
    const limit = Date.now() + 15000
    while (next.completed.size === paused && Date.now() < limit)
      await new Promise((r) => setTimeout(r, 25))
    next.dispose()
    const saved = await records('games', user)
    return [
      paused,
      resumed,
      saved.some((g) => g.id === 'game3'),
      new Set(saved.map((g) => g.id)).size === saved.length,
    ]
  }, game(0))
  assert.deepEqual(result, [3, 'game3', true, true])
}

test('personal training, local history, mobile layout and account separation', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() =>
      localStorage.setItem('tempo.settings', JSON.stringify({ strength: 'fast', depth: '12' })),
    )
    await page.goto('http://127.0.0.1:4321/')
    await account(page)
    await ranges(page)
    await page.setViewportSize({ width: 375, height: 812 })
    await lesson(page)
    await recovery(page)
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 375)
    await page.fill('#username', 'bob')
    await page.press('#username', 'Enter')
    await page.click('#train')
    await page.getByText(/No games in this range/).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Begin scan' }).isDisabled(), true)
    assert.equal(await page.isVisible('#trainingTabs'), false)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})

test('a verified fresh position for every skill with the bundled lite engine', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    await page.route('**/fish-lite.*', (r) =>
      r.fulfill({
        path:
          'node_modules/stockfish/bin/stockfish-19-lite-single.' +
          r.request().url().split('.').at(-1),
      }),
    )
    await page.addInitScript(() =>
      localStorage.setItem(
        'tempo.settings',
        JSON.stringify({ reviewEngine: 'lite', strength: 'fast', depth: '12' }),
      ),
    )
    await page.goto('http://127.0.0.1:4321/')
    const missing = await page.evaluate(async () => {
      const { TrainingSearch, gradeMove } = await import('./trainingSearch.js')
      const { freshPuzzle } = await import('./trainingPuzzles.js')
      const { skills, lineMoves } = await import('./trainingSkills.js')
      const { teachingPoint } = await import('./trainingCoach.js')
      const engine = new TrainingSearch()
      const failed = []
      for (const id of Object.keys(skills)) {
        const item = await freshPuzzle({ id, examples: [] }, engine, new Set())
        if (!item) {
          failed.push(id)
          continue
        }
        const [move] = lineMoves(item.fen, item.good.pv)
        if (teachingPoint(item)?.includes('undefined')) failed.push(id)
        if (!(await gradeMove(item, move, engine))?.correct) failed.push(id)
      }
      engine.stop()
      return failed
    })
    assert.deepEqual(missing, [])
  } finally {
    await browser.close()
  }
})
