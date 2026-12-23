import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const names = ['Analysis', 'Games', 'Training', 'Chess.com account', 'Expand sidebar', 'Settings']
const targets = ['#review', '#library', '#train', '#openAccount', '#collapse', '#gear']

// Records every icon's center on each frame while the sidebar animates.
const trackIcons = () =>
  new Promise((done) => {
    const frames = []
    const icons = () =>
      ['.brand img', '#review svg', '#library svg', '#train svg', '#account > svg', '#collapse svg', '#gear svg'].map((s) => {
        const icon = [...document.querySelectorAll('#sidebar ' + s)].find((n) => n.getClientRects().length)
        const box = icon.getBoundingClientRect()
        return [box.x + box.width / 2, box.y + box.height / 2]
      })
    frames.push({ width: document.querySelector('#sidebar').offsetWidth, at: icons() })
    document.querySelector('#collapse').click()
    const start = performance.now()
    const step = () => {
      frames.push({ width: document.querySelector('#sidebar').offsetWidth, at: icons() })
      if (performance.now() - start < 500) requestAnimationFrame(step)
      else done(frames)
    }
    requestAnimationFrame(step)
  })

test('collapsing keeps icons still, names them on hover and opens the account modal', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const requests = []
    await page.route('**/api/**', (route) => {
      requests.push(route.request().url())
      return route.fulfill({ json: { archives: [] } })
    })
    await page.goto('http://127.0.0.1:4321')

    for (const [from, to] of [[236, 76], [76, 236]]) {
      const frames = await page.evaluate(trackIcons)
      assert.equal(frames[0].width, from)
      assert.equal(frames.at(-1).width, to)
      assert.ok(frames.some((f) => f.width > 76 && f.width < 236), 'the width animates')
      for (const frame of frames)
        frame.at.forEach((point, i) =>
          point.forEach((value, axis) =>
            assert.ok(Math.abs(value - frames[0].at[i][axis]) < 0.6, 'icon ' + i + ' moved to ' + point),
          ),
        )
    }

    await page.hover('#library')
    assert.equal(await page.locator('.rail-tip.on').count(), 0)
    await page.click('#collapse')
    for (const [i, target] of targets.entries()) {
      await page.mouse.move(700, 450)
      await page.hover(target)
      assert.equal(await page.innerText('.rail-tip.on'), names[i])
    }

    await page.click('#openAccount')
    assert.equal(await page.isVisible('#accountDialog'), true)
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('rail')), true)
    await page.fill('#accountName', 'not a name!')
    await page.press('#accountName', 'Enter')
    assert.match(await page.innerText('#accountError'), /valid Chess\.com username/)
    await page.fill('#accountName', 'Alice')
    await page.click('#accountForm .accent')
    await page.waitForFunction(() => !document.querySelector('#accountDialog').open)
    assert.equal(await page.inputValue('#username'), 'alice')
    assert.ok(requests.some((url) => url.includes('/api/alice/')))
    assert.equal(await page.locator('#sidebar').evaluate((n) => n.offsetWidth), 76)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
