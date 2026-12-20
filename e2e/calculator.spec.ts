import { changeCurrency } from './preferences'
import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test as base, type Locator, type Page } from '@playwright/test'

// Run the same suite against the static build, preview, or public release.
// The financial references below come from closed-form annuities, not app code.
const defaultBalance = '€462,290.03'
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const balance = (page: Page) => page.getByTestId('balance')

async function settleAssets(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(Array.from(document.images, (image) => image.decode()))
  })
  expect(
    await page.evaluate(() => Array.from(document.fonts).some((font) => font.status === 'loaded')),
  ).toBe(true)
}

async function leaveCalculator(page: Page) {
  // WebKit cancels an in-flight service worker request on deliberate navigation.
  // Wait for installation so the fixture still fails on any actual asset error.
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  await page.goto('about:blank')
}

const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('requestfailed', (request) =>
      errors.push(`Failed ${request.resourceType()} ${new URL(request.url()).pathname}`),
    )
    page.on('response', (response) => {
      if (response.status() >= 400)
        errors.push(`${response.status()} ${new URL(response.url()).pathname}`)
    })

    const url = new URL('/', baseURL)
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
      expect(url.protocol).toBe('https:')
      if (process.env.PREVIEW !== '1') {
        expect((await page.context().cookies()).length).toBe(0)
      }
    }
    const response = await page.goto('/')
    expect(response?.status()).toBe(200)
    expect(response?.url()).toBe(url.href)
    await expect(page).toHaveTitle(/Compound/)
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    await expect(balance(page)).toHaveText(defaultBalance)
    await settleAssets(page)
    await use(page)
    expect(errors).toEqual([])
  },
})

async function flows(page: Page, value: 'none' | 'deposit' | 'withdrawal' | 'both') {
  await button(page, 'Cash flows').click()
  await field(page, 'Flow type').selectOption(value)
}

async function fits(page: Page) {
  const fields = await page.locator('.dial input:not(:focus)').evaluateAll((inputs) =>
    inputs.map((input) => ({
      name: input.getAttribute('aria-label'),
      value: (input as HTMLInputElement).value,
      clientWidth: input.clientWidth,
      scrollWidth: input.scrollWidth,
    })),
  )
  expect(fields.length).toBeGreaterThan(0)
  expect
    .soft(
      fields.filter((f) => f.scrollWidth > f.clientWidth + 1),
      'Clipped calculator fields',
    )
    .toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const chart = page.getByTestId('growth-chart')
  await expect(chart).toBeVisible()
  expect(await chart.evaluate((svg) => svg.getBoundingClientRect().width)).toBeGreaterThan(150)
  await expect(chart.locator('path, polyline').first()).toBeAttached()
}

test('recalculates immediately and preserves amount, currency and theme through reload', async ({
  page,
}) => {
  const initial = field(page, 'Initial investment')
  await initial.fill('20000')
  await expect(initial).toBeFocused()
  await expect(balance(page)).toHaveText('€519,544.21')
  await changeCurrency(page, 'USD')
  await expect(balance(page)).toHaveText('$519,544.21')
  await button(page, 'Switch to dark mode').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(balance(page)).toHaveText('$519,544.21')
  await button(page, 'Switch to light mode').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await changeCurrency(page, 'EUR')
  await button(page, 'Reset').click()
  await expect(balance(page)).toHaveText(defaultBalance)
})

test('shows only meaningful earnings shares and holds the chart steady across zero', async ({
  page,
}) => {
  const share = page.locator('.earnings-share')
  const plot = page.getByTestId('growth-chart')
  const position = await plot.boundingBox()
  expect(await balance(page).innerText()).toBe(defaultBalance)
  await expect(share).toHaveAccessibleName('65.4% of the projected balance comes from net earnings')
  await field(page, 'Interest rate').fill('-1')
  await expect(share).toHaveCount(0)
  await expect(plot.locator('polygon')).toHaveCount(0)
  expect(await plot.boundingBox()).toEqual(position)
  await field(page, 'Interest rate').fill('0')
  await expect(share).toContainText('0.0%')
  await field(page, 'Initial investment').fill('0')
  await field(page, 'Deposit amount').fill('0')
  await expect(balance(page)).toHaveText('€0.00')
  await expect(share).toHaveCount(0)
})

test('handles nominal annual, effective annual and monthly interest with no cash flows', async ({
  page,
}) => {
  await flows(page, 'none')
  await field(page, 'Initial investment').fill('5000')
  await field(page, 'Interest rate').fill('5')
  await field(page, 'Years').fill('5')
  await expect(balance(page)).toHaveText('€6,416.79')
  await field(page, 'Compounding').selectOption('1')
  await expect(balance(page)).toHaveText('€6,381.41')
  await field(page, 'Rate convention').selectOption('apy')
  await expect(balance(page)).toHaveText('€6,381.41')
  await field(page, 'Rate convention').selectOption('monthly')
  await expect(balance(page)).toHaveText('€93,395.93')
  await field(page, 'Interest rate').fill('-100')
  await expect(field(page, 'Interest rate')).toHaveAttribute('aria-invalid', 'true')
  await expect(balance(page)).toHaveCount(0)
  await field(page, 'Interest rate').fill('0')
  await expect(balance(page)).toHaveText('€5,000.00')
})

test('schedules independent flows and reports unfunded withdrawals without borrowing', async ({
  page,
}) => {
  await field(page, 'Years').fill('1')
  await field(page, 'Interest rate').fill('0')
  await flows(page, 'both')
  await field(page, 'Deposit amount').fill('500')
  await field(page, 'Deposit frequency').selectOption('4')
  await field(page, 'Deposit timing').selectOption('begin')
  await field(page, 'Withdrawal amount').fill('100')
  await field(page, 'Withdrawal frequency').selectOption('12')
  await expect(balance(page)).toHaveText('€10,800.00')
  await field(page, 'Withdrawal amount').fill('2500')
  await expect(balance(page)).toHaveText('€0.00')
  await expect(page.locator('main')).toContainText(/deplet|shortfall/i)
  await page.locator('.breakdown summary').click()
  const closing = page.getByRole('row').filter({ hasText: 'Year 1' })
  for (const amount of ['€30,000.00', '€12,000.00', '€18,000.00']) {
    await expect(closing).toContainText(amount)
  }
  await fits(page)
})

test('distinguishes fees, inflation and goal attainment', async ({ page }) => {
  await flows(page, 'none')
  await field(page, 'Years').fill('1')
  await field(page, 'Rate convention').selectOption('apy')
  await field(page, 'Interest rate').fill('10')
  await button(page, 'Advanced settings').click()
  await field(page, 'Management fee').fill('2')
  await expect(balance(page)).toHaveText('€10,780.00')
  await field(page, 'Adjust for inflation').check()
  await field(page, 'Annual inflation').fill('10')
  await expect(page.locator('main')).toContainText('€9,800.00')
  await field(page, 'Set a goal').check()
  await field(page, 'Target value').fill('10500')
  await expect(page.locator('main')).toContainText(/reached|achieved/i)
  await field(page, 'Target value').fill('11000')
  await expect(page.locator('main')).toContainText('€220.00')
})

test('reports consistent goals at decimal payment boundaries', async ({ page }) => {
  await field(page, 'Initial investment').fill('0')
  await field(page, 'Interest rate').fill('0')
  await field(page, 'Years').fill('1')
  await button(page, 'Cash flows').click()
  await field(page, 'Deposit amount').fill('100.60')
  await button(page, 'Advanced settings').click()
  await field(page, 'Set a goal').check()
  await field(page, 'Target value').fill('1207.20')
  await expect(page.locator('.outcomes')).toHaveText('Goal reached after 1 year')
  await field(page, 'Target value').fill('1207.21')
  await expect(page.locator('.outcomes')).toHaveText('Goal shortfall €0.01')
  await changeCurrency(page, 'JPY')
  await expect(page.locator('.outcomes')).toHaveText('Goal shortfall ¥1')
})

test('compares and restores independently editable plans', async ({ page }) => {
  await button(page, 'Compare').click()
  await field(page, 'Interest rate').fill('0')
  await expect(balance(page)).toHaveText('€160,000.00')
  await button(page, 'Add plan').click()
  await field(page, 'Years').fill('0')
  await expect(balance(page)).toHaveText('€10,000.00')
  await button(page, 'Plan A').click()
  await expect(balance(page)).toHaveText(defaultBalance)
  await page.reload()
  await button(page, 'Plan B').click()
  await expect(balance(page)).toHaveText('€160,000.00')
  await button(page, 'Plan C').click()
  await expect(balance(page)).toHaveText('€10,000.00')
  await fits(page)
})

test('exports every monthly row and reconciles the last page to the headline', async ({ page }) => {
  const panel = page.locator('.breakdown')
  await panel.locator('summary').click()
  await expect(page.getByRole('table', { name: 'Yearly growth in EUR' })).toBeVisible()
  await panel.getByRole('button', { name: 'Monthly' }).click()
  await expect(page.getByRole('table', { name: 'Monthly growth in EUR' })).toBeVisible()
  await expect(panel.locator('tbody tr')).toHaveCount(12)
  await field(page, 'Go to page').selectOption('26')
  await expect(panel.locator('tbody tr').last()).toContainText(defaultBalance)
  const pending = page.waitForEvent('download')
  await button(page, 'Export CSV').click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('compound-monthly-EUR.csv')
  const rows = (await readFile(await file.path(), 'utf8')).trim().split(/\r?\n/)
  expect(rows).toHaveLength(302)
  expect(rows[0]).toContain('Closing balance (EUR)')
  expect(rows[1]).toMatch(/^Start,0,/)
  expect(rows.at(-1)).toMatch(/^Month 300,300,.*?,462290\.03$/)
  await fits(page)
})

test('copies a summary and restores a shared plan independently of browser storage', async ({
  page,
  browserName,
}) => {
  if (browserName === 'chromium') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: new URL(page.url()).origin,
    })
  } else {
    // WebKit does not expose Chromium clipboard permission grants.
    await page.evaluate(() => {
      let value = ''
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (s: string) => {
            value = s
          },
          readText: async () => value,
        },
      })
    })
  }
  await field(page, 'Initial investment').fill('5000')
  await expect(balance(page)).toHaveText('€433,662.94')
  await button(page, 'Share').click()
  await button(page, 'Copy summary').click()
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
  await expect.poll(clipboard).toContain('433,662.94')
  if (!(await button(page, 'Copy link').isVisible())) await button(page, 'Share').click()
  await button(page, 'Copy link').click()
  await expect.poll(clipboard).toContain('#plan=')
  const url = new URL(await clipboard())
  expect(url.origin).toBe(new URL(page.url()).origin)
  expect(url.search).toBe('')
  await page.evaluate(() => localStorage.clear())
  await leaveCalculator(page)
  await page.goto(url.href)
  await expect(page.getByText('Shared preview')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('compound:v1'))).toBeNull()
  await button(page, 'Replace current plan').click()
  await expect(balance(page)).toHaveText('€433,662.94')
  // A restored document starts its own requests. The stylesheet can also
  // load resources outside document.images after the first balance appears.
  await settleAssets(page)
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect(balance(page)).toHaveText('€433,662.94')
})

test('rejects broken imports and recovers from incomplete editing without stale results', async ({
  page,
}) => {
  await leaveCalculator(page)
  await page.goto('/#plan=invalid!')
  await expect(balance(page)).toHaveText(defaultBalance)
  const years = field(page, 'Years')
  await years.clear()
  await expect(years).toBeFocused()
  await expect(years).toHaveAttribute('aria-invalid', 'true')
  await expect(balance(page)).toHaveCount(0)
  await years.fill('101')
  await expect(years).toHaveAccessibleDescription(/100/)
  await years.fill('0')
  await field(page, 'Months').fill('1')
  await expect(balance(page)).toHaveText('€10,558.33')
})

test('uses glass in both themes and removes the backdrop from print', async ({ page }) => {
  const materials = () =>
    page.evaluate(() =>
      ['.utilities', '.results', '.editor', '.details'].map((selector) => {
        const panel = document.querySelector(selector)!
        return getComputedStyle(panel, '::before').backdropFilter
      }),
    )
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await button(page, 'Switch to dark mode').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const filter of await materials()) expect(filter).toContain('blur(')
  }
  await page.emulateMedia({ media: 'print' })
  for (const filter of await materials()) expect(filter).toBe('none')
})

test('passes automated WCAG checks in light and expanded dark states', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await button(page, 'Switch to dark mode').click()
      await button(page, 'Advanced settings').click()
      await page.locator('.breakdown summary').click()
    }
    await page.evaluate(() => document.fonts.ready)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    const findings = violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    }))
    expect.soft(findings, theme).toEqual([])
  }
})

// Keep the pointer path fixed across digit boundaries. Recomputing it on
// every update would hide a track jumping under the pointer.
async function dragPastMidpoint(page: Page, slider: Locator, middle: string, touch: boolean) {
  await slider.scrollIntoViewIfNeeded()
  const box = (await slider.boundingBox())!
  const y = box.y + box.height / 2
  const x = (fraction: number) => box.x + box.width * fraction
  const geometry = () =>
    slider.evaluate((track) => {
      const knob = track.closest('.knob')!
      return [track, ...knob.querySelectorAll('select, .numeric span')].flatMap((node) => {
        const rect = node.getBoundingClientRect()
        return [rect.x, rect.y, rect.width]
      })
    })
  const before = await geometry()
  // Playwright's cross-browser Touchscreen supports taps only. Chromium can
  // also exercise a continuous touch drag on emulated phones.
  const session = touch ? await page.context().newCDPSession(page) : null
  const move = (at: number) =>
    session
      ? session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x(at), y }],
        })
      : page.mouse.move(x(at), y, { steps: 3 })
  if (session) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: x(0.15), y }],
    })
  } else {
    await page.mouse.move(x(0.15), y)
    await page.mouse.down()
  }
  try {
    let previous = -Infinity
    for (const fraction of [0.35, 0.46, 0.49, 0.5, 0.51, 0.54, 0.6]) {
      await move(fraction)
      const current = Number(await slider.inputValue())
      expect(current).toBeGreaterThanOrEqual(previous)
      previous = current
      const next = await geometry()
      const shifts = next.map((n, i) => Math.abs(n - before[i]))
      expect(Math.max(...shifts), 'Track, selector or unit shifted').toBeLessThanOrEqual(1)
    }
    await move(0.5)
  } finally {
    if (session) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await session.detach()
    } else await page.mouse.up()
  }
  await expect(slider).toHaveValue(middle)
}

for (const width of [320, 390, 768, 1024, 1440, 1920]) {
  test.describe(`at ${width}px`, () => {
    const mobile = width < 768
    test.use({
      viewport: { width, height: mobile ? 844 : 960 },
      isMobile: mobile,
      hasTouch: mobile,
    })
    if (mobile) {
      test('opens readable rate and fee hints and dismisses each with a second tap', async ({
        page,
      }) => {
        for (const label of ['About interest rates', 'About fees']) {
          if (label === 'About fees') await button(page, 'Advanced settings').tap()
          const help = button(page, label)
          await help.tap()
          const tooltip = page.getByRole('tooltip')
          await expect(tooltip).toBeVisible()
          const box = await tooltip.boundingBox()
          expect(box!.x).toBeGreaterThanOrEqual(0)
          expect(box!.x + box!.width).toBeLessThanOrEqual(width)
          await help.tap()
          await expect(tooltip).toBeHidden()
        }
      })
    }
    if ([390, 768, 1440].includes(width)) {
      test('expands plan settings in place and preserves each section independently', async ({
        page,
      }) => {
        const cash = button(page, 'Cash flows')
        const advanced = button(page, 'Advanced settings')
        const flowsPanel = page.locator('.editor .cash')
        const advancedPanel = page.locator('.editor .advanced')
        const fee = field(page, 'Management fee')
        await cash.click()
        await expect(flowsPanel.getByRole('combobox', { name: 'Flow type' })).toBeVisible()
        await expect(advancedPanel).toBeHidden()
        await field(page, 'Flow type').selectOption('both')
        await field(page, 'Withdrawal amount').fill('125')
        await advanced.click()
        await fee.fill('0.75')

        for (const [toggle, panel] of [
          [cash, flowsPanel],
          [advanced, advancedPanel],
        ]) {
          await expect(panel).toBeVisible()
          await expect(toggle).toHaveAttribute('aria-expanded', 'true')
          await expect(toggle).toHaveAttribute('aria-controls', (await panel.getAttribute('id'))!)
        }
        // Check both reading order and placement, including the next toggle.
        const sections = [cash, flowsPanel, advanced, advancedPanel]
        for (let i = 1; i < sections.length; i++) {
          const previous = await sections[i - 1].elementHandle()
          const inOrder = await sections[i].evaluate(
            (current, above) =>
              Boolean(above.compareDocumentPosition(current) & Node.DOCUMENT_POSITION_FOLLOWING) &&
              above.getBoundingClientRect().bottom <= current.getBoundingClientRect().top,
            previous,
          )
          expect(inOrder).toBe(true)
        }

        await cash.click()
        await expect(flowsPanel).toBeHidden()
        await expect(fee).toBeVisible()
        await cash.click()
        await advanced.click()
        await expect(advancedPanel).toBeHidden()
        await expect(field(page, 'Withdrawal amount')).toHaveValue('125')
        await advanced.click()
        await expect(fee).toHaveValue('0.75')

        await button(page, 'Compare').click()
        const report = page.locator('.details .plan-report')
        await expect(report).toBeVisible()
        const inset = await report.evaluate(
          (heading) =>
            heading.getBoundingClientRect().top -
            heading.closest('.details')!.getBoundingClientRect().top,
        )
        expect(inset).toBeGreaterThanOrEqual(16)
      })
    }
    if (width === 390 || width === 1440) {
      test('inspects exact months and synchronizes the chart and breakdown', async ({ page }) => {
        const chart = page.getByRole('region', { name: 'Growth chart' })
        const axis = page.getByTestId('growth-chart').locator('text[text-anchor]')
        const plot = chart.getByRole('slider')
        const monthly = chart.getByRole('button', { name: 'Monthly' })
        if (mobile) await monthly.tap()
        else await monthly.click()
        await expect(plot).toHaveAttribute('aria-valuemax', '300')

        for (const style of ['Area chart', 'Bar chart']) {
          await button(page, style).click()
          await expect(axis.first()).toHaveText('0 mo')
          await expect(axis.last()).toHaveText('300 mo')
          if (!mobile) {
            await expect(axis).toHaveText(['0 mo', '60 mo', '120 mo', '180 mo', '240 mo', '300 mo'])
          }
          // Monthly bars can be sampled. Keys must still reach unsampled observations.
          for (const [keys, label, amount] of [
            ['Home', 'Month 0 (Start)', '€10,000.00'],
            ['ArrowRight', 'Month 1', '€10,558.33'],
            ['PageUp ArrowRight', 'Month 12 (1 year)', '€16,919.19'],
            ['End', 'Month 300 (25 years)', defaultBalance],
          ]) {
            for (const key of keys.split(' ')) await plot.press(key)
            await expect(plot.locator('.readout strong')).toHaveText(label)
            await expect(plot.locator('.readout')).toContainText(amount)
            expect(await plot.getAttribute('aria-valuetext')).toContain(
              `${label}, Portfolio value ${amount}`,
            )
          }
        }

        const panel = page.locator('.breakdown')
        await panel.locator('summary').click()
        await expect(panel.getByRole('button', { name: 'Monthly' })).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        await expect(
          panel
            .getByRole('row')
            .filter({ has: page.getByRole('rowheader', { name: 'Month 1', exact: true }) }),
        ).toContainText('€10,558.33')
        await panel.getByRole('button', { name: 'Yearly' }).click()
        await expect(chart.getByRole('button', { name: 'Yearly' })).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        await expect(plot).toHaveAttribute('aria-valuemax', '25')
        await expect(axis.first()).toHaveText('Start')
        await expect(axis.last()).toHaveText('25y')
        await plot.press('Home')
        await plot.press('ArrowRight')
        await expect(plot.locator('.readout strong')).toHaveText('1 year')
        await expect(plot.locator('.readout')).toContainText('€16,919.19')
        await expect(balance(page)).toHaveText(defaultBalance)
      })
    }
    if (mobile || width === 1024 || width === 1440) {
      test('keeps slider tracks stable across four-digit deposits and decimal rates', async ({
        page,
        browserName,
      }) => {
        const touch = mobile && browserName === 'chromium'
        const deposit = page.getByRole('slider', { name: 'Adjust deposit amount' })
        await dragPastMidpoint(page, deposit, '1000', touch)
        await expect(field(page, 'Deposit amount')).toHaveValue('1,000')
        await expect(balance(page)).toHaveText('€867,325.88')
        await deposit.press('ArrowLeft')
        await expect(field(page, 'Deposit amount')).toHaveValue('990')
        await deposit.press('ArrowRight')
        await expect(field(page, 'Deposit amount')).toHaveValue('1,000')

        const rate = page.getByRole('slider', { name: 'Adjust interest rate' })
        await dragPastMidpoint(page, rate, '10', touch)
        await rate.press('ArrowLeft')
        await expect(field(page, 'Interest rate')).toHaveValue('9.9')
        await rate.press('ArrowRight')
        await expect(field(page, 'Interest rate')).toHaveValue('10')
        await rate.press('ArrowRight')
        await expect(field(page, 'Interest rate')).toHaveValue('10.1')
      })
    }
    test('fits the chart, editable controls and scrollable breakdown', async ({ page }) => {
      await fits(page)
      const rate = field(page, 'Interest rate')
      if (mobile) await rate.tap()
      await rate.fill('0')
      await expect(balance(page)).toHaveText('€160,000.00')
      const initial = field(page, 'Initial investment')
      await initial.fill('1000000000000')
      await expect(balance(page)).toHaveText('€1,000,000,150,000.00')
      await button(page, 'Advanced settings').click()
      await initial.blur()
      await expect(initial).not.toBeFocused()
      await expect(initial).toHaveValue('1,000,000,000,000')
      await page.locator('.breakdown summary').click()
      await expect(page.getByRole('table')).toBeVisible()
      await fits(page)
    })
  })
}

test('navigates the chart by keyboard and handles a partial last period', async ({ page }) => {
  await field(page, 'Months').fill('7')
  const plot = page.getByRole('slider', { name: 'Inspect portfolio by period' })
  await plot.focus()
  await plot.press('Home')
  await expect(plot).toHaveAttribute('aria-valuetext', /Start, Portfolio value €10,000.00/)
  await plot.press('ArrowRight')
  await expect(plot).toHaveAttribute('aria-valuetext', /1 year,/)
  await plot.press('End')
  await expect(plot).toHaveAttribute('aria-valuetext', /25 years 7 months,/)
  await expect(page.locator('.readout')).toContainText((await balance(page).textContent())!)
  await plot.press('Escape')
  await expect(page.locator('.readout')).toHaveCount(0)
})

test('custom compounding, continuous growth, escalation and undo work together', async ({
  page,
}) => {
  await field(page, 'Years').fill('2')
  await field(page, 'Compounding').selectOption('custom')
  await field(page, 'Periods per year').fill('366')
  await expect(balance(page)).toHaveCount(0)
  await field(page, 'Periods per year').fill('17')
  await expect(balance(page)).toBeVisible()
  await field(page, 'Compounding').selectOption('continuous')
  await field(page, 'Interest rate').fill('0')
  await button(page, 'Cash flows').click()
  await field(page, 'Deposit change type').selectOption('fixed')
  await field(page, 'Annual deposit change').fill('-100')
  await expect(balance(page)).toHaveText('€20,800.00')
  await button(page, 'Reset').click()
  await expect(balance(page)).toHaveText(defaultBalance)
  await button(page, 'Undo').click()
  await expect(balance(page)).toHaveText('€20,800.00')
})

test('prints all reporting rows and fits the chart before the next resize callback', async ({
  page,
}) => {
  const result = await page.evaluate(() => {
    // Print pagination can change the containing box without allowing an
    // intervening ResizeObserver callback. Measure in the same frame.
    const plot = document.querySelector<HTMLElement>('.plot')!
    plot.style.cssText = 'flex:none;width:590px;height:210px;min-height:0'
    window.dispatchEvent(new Event('beforeprint'))
    const svg = plot.querySelector('svg')!
    const area = svg.getBoundingClientRect()
    const dot = svg.querySelector('circle')!.getBoundingClientRect()
    const labels = Array.from(svg.querySelectorAll('text'), (t) => t.getBoundingClientRect())
    return {
      endOffset: Math.abs(dot.x + dot.width / 2 - area.right),
      lastLabel: Math.max(...labels.map((t) => t.bottom)),
      firstLabel: Math.min(...labels.map((t) => t.left)),
      legend: document.querySelector('.legend')!.getBoundingClientRect().top,
    }
  })
  expect(result.endOffset).toBeLessThan(1)
  expect(result.firstLabel).toBeGreaterThan(0)
  expect(result.lastLabel).toBeLessThan(result.legend)
  const closes = page.locator('.breakdown-print [data-column="closing"]')
  await expect(closes).toHaveCount(26)
  await expect(closes.last()).toHaveText(defaultBalance)
  await page.emulateMedia({ media: 'print' })
  const printSheet = page.locator('.print-model')
  await expect(printSheet).toBeVisible()
  await expect(page.locator('.workspace')).toBeHidden()
  const printedCloses = printSheet.locator('td[data-index="10"]')
  await expect(printedCloses).toHaveCount(26)
  expect(Number((await printedCloses.last().innerText()).replaceAll(',', ''))).toBeCloseTo(
    462290.0286045664,
    5,
  )
  await expect(printSheet.locator('.report-results')).toContainText(defaultBalance)
  const chartFits = await printSheet.locator('.print-chart > svg').evaluate((svg) => {
    const area = svg.getBoundingClientRect()
    return Array.from(svg.querySelectorAll('text,polyline')).every((el) => {
      const r = el.getBoundingClientRect()
      return (
        r.left >= area.left - 1 &&
        r.right <= area.right + 1 &&
        r.top >= area.top - 1 &&
        r.bottom <= area.bottom + 1
      )
    })
  })
  expect(chartFits).toBe(true)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(closes).toHaveCount(0)
})

test('edits the contribution slider by keyboard and updates its amount and balance', async ({
  page,
}) => {
  const deposit = page.getByRole('slider', { name: 'Adjust deposit amount' })
  await deposit.press('ArrowRight')
  await expect(deposit).toHaveValue('510')
  await expect(field(page, 'Deposit amount')).toHaveValue('510')
  await expect(balance(page)).toHaveText('€470,390.75')
  await deposit.press('ArrowLeft')
  await expect(balance(page)).toHaveText(defaultBalance)
})

test('keeps goal and purchasing power overlays in both chart styles', async ({ page }) => {
  await button(page, 'Advanced settings').click()
  await field(page, 'Adjust for inflation').check()
  await field(page, 'Annual inflation').fill('2')
  await field(page, 'Set a goal').check()
  await field(page, 'Target value').fill('500000')
  const chart = page.getByTestId('growth-chart')
  const cursor = page.getByRole('slider', { name: 'Inspect portfolio by period' })
  for (const style of ['Bar chart', 'Area chart']) {
    await button(page, style).click()
    await expect(button(page, style)).toHaveAttribute('aria-pressed', 'true')
    if (style === 'Bar chart') {
      // Two filled bar series and two independent reference lines.
      await expect(chart.locator('path')).toHaveCount(2)
      await expect(chart.locator('polyline')).toHaveCount(2)
    } else {
      await expect(chart.locator('polygon')).toHaveCount(2)
      await expect(chart.locator('polyline')).toHaveCount(4)
    }
    await cursor.press('End')
    await expect(cursor).toHaveAttribute(
      'aria-valuetext',
      /Purchasing power €281,780\.04, Goal €500,000\.00/,
    )
    await expect(page.locator('.readout')).toContainText('€281,780.04')
    await expect(page.locator('.readout')).toContainText('€500,000.00')
    await expect(balance(page)).toHaveText(defaultBalance)
  }
})

test('exports all yearly rows with the breakdown closed', async ({ page }) => {
  const panel = page.locator('.breakdown')
  await expect(panel.locator('details')).toHaveJSProperty('open', false)
  const pending = page.waitForEvent('download')
  await panel.getByRole('button', { name: 'Export CSV' }).click()
  const file = await pending
  await expect(page.getByText('CSV download started.', { exact: true })).toBeVisible()
  expect(file.suggestedFilename()).toBe('compound-yearly-EUR.csv')
  const lines = (await readFile(await file.path(), 'utf8')).trim().split(/\r?\n/)
  expect(lines).toHaveLength(27)
  expect(lines.at(-1)).toMatch(/^Year 25,300,.*?,462290\.03$/)
  await expect(panel.locator('details')).toHaveJSProperty('open', false)
})
