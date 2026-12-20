import { changeLanguage } from './preferences'
import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Risk Analysis').click()
  await expect(page.getByTestId('risk-median')).toHaveText('€383,621.10')
})

test('replays a seed, cancels stale samples, and exports the converged zero-risk projection', async ({
  page,
}) => {
  const median = page.getByTestId('risk-median')
  await button(page, 'Run with next seed').click()
  await expect(median).toHaveText(/^€/u)
  expect(await median.textContent()).not.toBe('€383,621.10')
  const replay = await median.textContent()
  await page.reload()
  await expect(median).toHaveText(replay!)
  await field(page, 'Random seed').fill('1729')
  await expect(median).toHaveText('€383,621.10')
  await field(page, 'Annual log volatility').fill('101')
  await expect(median).toHaveCount(0)
  await expect(field(page, 'Annual log volatility')).toHaveAttribute('aria-invalid', 'true')
  await expect(button(page, 'Share')).toBeDisabled()
  await page.getByRole('combobox', { name: 'Paths' }).selectOption('10000')
  await field(page, 'Annual log volatility').fill('18')
  await field(page, 'Annual log volatility').fill('0')
  await expect(median).toHaveText('€462,290.03')
  await expect(page.locator('.risk-main dd')).toHaveText(['100.00%', '100.00%', '0.00%', '0.00%'])
  await button(page, 'Share').click()
  const download = page.waitForEvent('download')
  await button(page, 'Download CSV').click()
  const rows = (await readFile(await (await download).path(), 'utf8')).trim().split('\r\n')
  expect(rows).toHaveLength(27)
  const [month, ...percentiles] = rows.at(-1)!.split(',').map(Number)
  expect(month).toEqual(300)
  const factor = 1 + 0.07 / 12
  const exact = 10000 * factor ** month + (500 * (factor ** month - 1)) / (factor - 1)
  expect(percentiles).toHaveLength(5)
  for (const amount of percentiles) expect(amount).toBeCloseTo(exact, 6)
})

test('inspects percentile boundaries, distribution, stress scenarios and return sensitivity by keyboard', async ({
  page,
}) => {
  const slider = page.getByRole('slider', { name: 'Inspect percentiles' })
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuetext', /P50 €10,000.00/u)
  await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', /^1 year,/)
  await slider.press('End')
  await expect(slider).toHaveAttribute('aria-valuetext', /P50 €383,621.10/u)
  await button(page, 'Distribution').click()
  const distribution = page.getByRole('slider', { name: 'Inspect balance distribution' })
  await distribution.press('Home')
  await expect(distribution).toHaveAttribute('aria-valuetext', /844 paths, 42.20%/)
  await distribution.press('End')
  await expect(distribution).toHaveAttribute('aria-valuenow', '10')
  const heatmap = page.getByRole('table', { name: /Sensitivity heatmap/ })
  const cells = heatmap.getByRole('radio')
  await expect(cells).toHaveCount(25)
  await expect(cells.nth(12)).toBeChecked()
  await cells.nth(12).press('ArrowRight')
  await expect(cells.nth(13)).toBeChecked()
  await expect(page.locator('.risk-difference').first()).toContainText('30 years')
  await expect(page.locator('.risk-difference').last()).toContainText('€115,669.96')
  await field(page, 'Expected annual return').fill('0')
  await field(page, 'Annual log volatility').fill('0')
  await expect(page.getByTestId('risk-median')).toHaveText('€160,000.00')
  await expect(page.locator('.risk-main dd').first()).toHaveText('0.00%')

  await button(page, 'Calculator').click()
  await button(page, 'Cash flows').click()
  await field(page, 'Flow type').selectOption('none')
  await button(page, 'Risk Analysis').click()
  await page.setViewportSize({ width: 320, height: 760 })
  await field(page, 'Expected annual return').fill('-90')
  await expect(page.getByTestId('risk-median')).toHaveText('€0.00')
  await expect(heatmap.locator('td span').first()).toHaveText('<0.01')
  expect(
    await page.locator('.risk-map-wrap').evaluate((e) => e.scrollWidth - e.clientWidth),
  ).toBeLessThanOrEqual(1)
})

test('keeps Greek and English risk views navigable in light and dark themes', async ({ page }) => {
  for (const lang of ['en', 'el']) {
    if (lang === 'el') {
      await button(page, 'Switch to dark mode').click()
      await changeLanguage(page, 'el')
      await expect(page.getByRole('heading', { name: 'Διάμεσο τελικό υπόλοιπο' })).toBeVisible()
      await expect(page.getByTestId('risk-median')).toContainText('383.621,10')
      await button(page, 'Κατανομή').click()
    }
    await page.evaluate(() => document.fonts.ready)
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      const map = page.locator('.risk-map-wrap')
      expect(await map.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
      await expect(page.locator('.risk-plot')).toBeVisible()
    }
    if (lang === 'el') await page.setViewportSize({ width: 390, height: 844 })
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    const issues = violations.map(({ id, nodes }) => [
      id,
      nodes.map((n) => [n.target, n.failureSummary]),
    ])
    expect(issues).toEqual([])
  }
})

test('replays consecutive synthetic annual factors locally and exports balances', async ({
  page,
}) => {
  const replay = page.locator('.replay')
  await replay.locator('summary').click()
  const csv = (text: string) =>
    field(page, 'Annual factors CSV').setInputFiles({
      name: 'synthetic.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(text),
    })
  const rates = Array.from({ length: 26 }, (_, i) => (i === 0 ? 8 : i === 25 ? -12 : 0))
  const raw = [
    'Annual Factors: January-December',
    ',Mkt-RF,SMB,HML,RF',
    ...rates.map((rate, i) => [2000 + i, rate - 1, 0, 0, 1].join(',')),
  ].join('\r\n')
  await csv(raw)
  // Rebuild the balances directly from monthly growth and end deposits.
  const oracle = (offset: number) => {
    let value = 10000
    return rates.slice(offset, offset + 25).map((rate) => {
      const multiplier = (1 + rate / 100) ** (1 / 12)
      for (let m = 0; m < 12; m++) value = value * multiplier + 500
      return value
    })
  }
  const format = (values: number[]) =>
    values.at(-1)!.toLocaleString('en-US', { style: 'currency', currency: 'EUR' })
  const total = replay.locator('dd').first()
  await expect(total).toHaveText(format(oracle(0)))
  await page.getByRole('combobox', { name: 'Starting year' }).selectOption('2001')
  const expected = oracle(1)
  await expect(total).toHaveText(format(expected))
  await expect(replay.locator('tbody tr')).toHaveCount(25)
  const download = page.waitForEvent('download')
  await button(page, 'Export replay CSV').click()
  const rows = (await readFile(await (await download).path(), 'utf8')).trim().split('\r\n')
  expect(rows).toHaveLength(26)
  rows.slice(1).forEach((line, i) => {
    const cells = line.split(',').map(Number)
    expect(cells).toHaveLength(2)
    expect(cells[0]).toBe(2001 + i)
    expect(cells[1]).toBeCloseTo(expected[i], 6)
  })
  await csv(raw.replace('2004,', '2007,'))
  await expect(replay.getByRole('alert')).toBeVisible()
  await expect(total).toHaveCount(0)
})

test('links each source, varies axes and restores source-specific heatmap choices', async ({
  page,
}) => {
  const select = (name: string) => page.getByRole('combobox', { name })
  const value = page.locator('.risk-difference').first()
  const median = page.getByTestId('risk-median')
  await field(page, 'Annual log volatility').fill('0')
  await select('Projection source').selectOption('timeline')
  await expect(median).toHaveText('€142,280.57')
  await expect(value).toContainText('€142,280.57')
  await select('Horizontal axis').selectOption('return')
  await expect(select('Vertical axis')).toHaveValue('duration')
  await select('Horizontal axis').selectOption('fee')
  await select('Vertical axis').selectOption('inflation')
  await select('Outcome').selectOption('real')
  await select('Phase').selectOption({ value: '1' })
  await expect(page.locator('.risk-map').getByRole('radio')).toHaveCount(25)
  await expect(median).toHaveText('€142,280.57')
  await select('Projection source').selectOption('retirement')
  await expect(median).toHaveText('€1,004,432.54')
  await expect(value).toContainText('€376,779.52')
  await select('Outcome').selectOption('required')
  await expect(value).toContainText('€645,219.94')
  await select('Projection source').selectOption('timeline')
  await page.reload()
  await expect(median).toHaveText('€142,280.57')
  await expect(select('Horizontal axis')).toHaveValue('fee')
  await expect(select('Vertical axis')).toHaveValue('inflation')
  await expect(select('Outcome')).toHaveValue('real')
  await expect(select('Phase')).toHaveValue('1')
  await button(page, 'Edit source').click()
  await expect(page.getByTestId('risk-median')).toHaveCount(0)
  await button(page, 'Risk Analysis').click()
  await select('Projection source').selectOption('calculator')
  await expect(median).toHaveText('€462,290.03')
})

test('leaving Calculator discards only an invalid hidden return override', async ({ page }) => {
  const source = page.getByRole('combobox', { name: 'Projection source' })
  const rate = field(page, 'Expected annual return')
  const median = page.getByTestId('risk-median')
  await field(page, 'Annual log volatility').fill('0')
  for (const [invalid, next, value, id] of [
    ['', 'timeline', '€142,280.57', 'timeline-balance'],
    ['101', 'retirement', '€1,004,432.54', 'retirement-balance'],
  ]) {
    await rate.fill(invalid)
    await expect(rate).toHaveAttribute('aria-invalid', 'true')
    await expect(median).toHaveCount(0)
    await source.selectOption(next)
    await expect(rate).toHaveCount(0)
    await expect(median).toHaveText(value)
    await expect(button(page, 'Share')).toBeEnabled()
    await button(page, 'Edit source').click()
    await expect(page.getByTestId(id)).toBeVisible()
    await button(page, 'Risk Analysis').click()
    await source.selectOption('calculator')
    await expect(median).toHaveText('€462,290.03')
  }
  await rate.fill('0')
  await source.selectOption('timeline')
  await expect(median).toHaveText('€142,280.57')
  await source.selectOption('calculator')
  await expect(rate).toHaveValue('0')
  await expect(median).toHaveText('€160,000.00')
})
