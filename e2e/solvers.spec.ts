import { changeLanguage } from './preferences'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })

test('solves all five goals and applies a payment to the active projection', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await button(page, 'Goal Planner').click()
  const answer = page.getByTestId('goal-answer')
  const solve = page.getByRole('combobox', { name: 'Solve for', exact: true })
  await expect(answer).toHaveText('€546.56')
  const chart = page.getByRole('slider', { name: 'Inspect funding by month' })
  await chart.press('Home')
  await expect(chart).toHaveAttribute('aria-valuetext', /Start.*€10,000.00/)
  await chart.press('PageUp')
  await expect(chart).toHaveAttribute('aria-valuenow', '12')
  for (const [mode, expected] of [
    ['initial', '€16,586.42'],
    ['duration', '26 years'],
    ['rate', '7.459838% APR'],
    ['withdrawal', '€570.67'],
  ]) {
    await solve.selectOption(mode)
    await expect(answer).toHaveText(expected)
  }
  await field(page, 'Ending reserve').fill('500000')
  await expect(page.getByText(/No solution within/)).toBeVisible()
  await expect(button(page, 'Apply to Calculator')).toBeDisabled()
  await solve.selectOption('contribution')
  await page.getByRole('combobox', { name: 'Target basis', exact: true }).selectOption('real')
  await expect(answer).toHaveText('€941.96')
  await field(page, 'Annual inflation').fill('-100')
  await expect(field(page, 'Annual inflation')).toHaveAttribute('aria-invalid', 'true')
  await page.getByRole('combobox', { name: 'Target basis', exact: true }).selectOption('nominal')
  await expect(answer).toHaveText('€546.56')
  await button(page, 'Apply to Calculator').click()
  await expect(page.getByTestId('balance')).toHaveText('€500,006.97')
  await button(page, 'Undo').click()
  await expect(answer).toHaveText('€546.56')
  expect(errors).toEqual([])
})

test('quotes sufficient starting capital and distinguishes a one-cent funding gap', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Retirement').click()
  await field(page, 'Current age').fill('65')
  await field(page, 'Existing investments').fill('356207.14')
  await expect(page.getByTestId('retirement-required')).toHaveText('€356,207.15')
  await expect(page.locator('.funding-readout')).toContainText('€356,207.15')
  await expect(page.getByTestId('retirement-status')).toContainText('First spending gap')
  await expect(page.getByText('Funding gap', { exact: true })).toBeVisible()
  await field(page, 'Existing investments').fill('356207.15')
  await expect(page.getByTestId('retirement-status')).toContainText('Spending covered')
  await expect(page.locator('.age-note')).toHaveText('65 years')
})

test('distinguishes sustainable retirement from unfunded expenses and validates ages', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Retirement').click()
  const required = page.getByTestId('retirement-required')
  await expect(required).toHaveText('€645,219.94')
  await field(page, 'Life expectancy').fill('65')
  await expect(field(page, 'Life expectancy')).toHaveAttribute('aria-invalid', 'true')
  await expect(required).toHaveCount(0)
  for (const [name, value] of [
    ['Life expectancy', '66'],
    ['Current age', '65'],
    ['Existing investments', '15000'],
    ['Monthly expenses', '1300'],
    ['Net monthly pension', '300'],
    ['In retirement', '0'],
    ['Inflation', '0'],
    ['Withdrawal tax', '20'],
  ]) {
    await field(page, name).fill(value)
  }
  await expect(required).toHaveText('€15,000.00')
  await expect(page.getByTestId('retirement-status')).toContainText('Spending covered')
  await expect(page.getByText('€3,000.00', { exact: true })).toBeVisible()
  await field(page, 'Existing investments').fill('1000')
  await expect(page.getByTestId('retirement-status')).toContainText('First spending gap')
  await expect(page.getByText('€11,200.00', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('retirement-balance')).toHaveText('€1,000.00')
})

test('keeps mobile fields in place during validation and charts accessible in both languages', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  for (const [tab, name, next] of [
    ['Goal Planner', 'Target amount', '600000'],
    ['Retirement', 'Current age', '40'],
  ]) {
    await button(page, tab).click()
    await expect(page.locator('.funding-plot')).toBeVisible()
    const input = field(page, name)
    await input.click()
    const height = await page.locator('.planner-main').evaluate((e) => e.clientHeight)
    await input.fill('')
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(
      await page.locator('.planner-main').evaluate((e) => e.clientHeight),
    ).toBeGreaterThanOrEqual(height - 1)
    await input.fill(next)
    await expect(input).toHaveAttribute('aria-invalid', 'false')
    await expect(page.locator('.funding-plot')).toBeVisible()
    if (tab === 'Retirement') {
      await button(page, 'Switch to dark mode').click()
      await changeLanguage(page, 'el')
      await expect(page.getByRole('slider', { name: 'Εξέταση κεφαλαίου ανά μήνα' })).toBeVisible()
    }
    await page.setViewportSize({ width: 320, height: 680 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(violations.map(({ id, nodes }) => [id, nodes.map((n) => n.target)])).toEqual([])
  }
})
