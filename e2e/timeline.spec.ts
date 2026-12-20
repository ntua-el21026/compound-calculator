import { changeLanguage } from './preferences'
import { strFromU8, unzipSync } from 'fflate'
import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Investment Timeline').click()
  await expect(page.getByTestId('timeline-balance')).toBeVisible()
})

test('applies independent phase changes and exports correctly ordered one-time cash flows', async ({
  page,
}) => {
  const balance = page.getByTestId('timeline-balance')
  await button(page, 'Remove transaction 2').click()
  await button(page, 'Remove transaction 1').click()
  for (const index of ['0', '1']) {
    await page.getByRole('combobox', { name: 'Edit phase', exact: true }).selectOption(index)
    await field(page, 'Duration (months)').fill('12')
    await field(page, 'Annual return (APY)').fill('0')
    await field(page, 'Annual fee').fill('0')
  }
  await field(page, 'Withdrawal').fill('500')
  await expect(balance).toHaveText('€10,000.00')
  await button(page, 'Add transaction').click()
  await expect(balance).toHaveText('€11,000.00')
  await page.getByRole('combobox', { name: 'Type', exact: true }).selectOption('withdrawal')
  await expect(balance).toHaveText('€9,000.00')
  await field(page, 'Month').fill('25')
  await expect(balance).toHaveCount(0)
  await expect(button(page, 'Share')).toBeDisabled()
  await field(page, 'Month').fill('13')
  await field(page, 'Amount').fill('20000')
  await expect(balance).toHaveText('€0.00')
  await expect(page.getByText('First depletion at month 13.', { exact: false })).toContainText(
    '€10,000.00',
  )
  await page.reload()
  await expect(balance).toHaveText('€0.00')
  await button(page, 'Share').click()
  const pending = page.waitForEvent('download')
  await button(page, 'Download CSV').click()
  const file = await pending
  const lines = (await readFile(await file.path(), 'utf8')).trim().split(/\r?\n/)
  expect(lines).toHaveLength(26)
  const crossing = lines[14].split(',').map(Number)
  expect(crossing).toEqual([13, 2, 16000, 0, 20500, 16000, 4500, 0, 0, 0, 0, 0, 20000])
})

test('inspects exact boundaries and transaction months with the keyboard, pointer, and jump controls', async ({
  page,
}) => {
  const slider = page.getByRole('slider', { name: 'Inspect timeline by month' })
  await expect(slider.locator('[data-event-month]')).toHaveCount(2)
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuenow', '0')
  await slider.press('PageUp')
  await expect(slider).toHaveAttribute('aria-valuenow', '12')
  await button(page, 'Next transaction').click()
  await expect(slider).toHaveAttribute(
    'aria-valuetext',
    /Phase 1 · Month 96.*One-time deposit €5,000.00/,
  )
  await button(page, 'Next transaction').click()
  await expect(slider).toHaveAttribute('aria-valuetext', /One-time request €12,000.00/)
  await slider.press('End')
  await expect(slider).toHaveAttribute('aria-valuetext', /Phase 2 · Month 360/)
  await slider.click({ position: { x: 1, y: 50 } })
  await expect(slider).toHaveAttribute('aria-valuenow', '0')
  await button(page, 'Add phase').click()
  await expect(slider).toHaveAttribute('aria-valuemax', '420')
  await expect(page.getByRole('combobox', { name: 'Edit phase', exact: true })).toHaveValue('2')
  await button(page, 'Remove phase').click()
  await expect(slider).toHaveAttribute('aria-valuemax', '360')
})

test('distinguishes no depletion from missing cash flows in Greek results and exports', async ({
  page,
}) => {
  await changeLanguage(page, 'el')
  const share = button(page, 'Κοινοποίηση')
  await share.click()
  const download = page.waitForEvent('download')
  await button(page, 'Λήψη XLSX').click()
  const workbook = unzipSync(await readFile(await (await download).path()))
  const results = strFromU8(workbook['xl/worksheets/sheet2.xml'])
  expect(results).toContain('Δεν εξαντλήθηκε')
  expect(results).not.toContain('Χωρίς ροές')
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.report-results')).toContainText('Δεν εξαντλήθηκε')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await button(page, 'Σύνταξη').click()
  await expect(page.getByText('Δεν εξαντλήθηκε', { exact: true })).toBeVisible()
  await expect(share).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.report-results')).toContainText('Δεν υπήρξε έλλειμμα')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
})

test('keeps the timeline readable in Greek at narrow widths and in dark mode', async ({ page }) => {
  await button(page, 'Switch to dark mode').click()
  await changeLanguage(page, 'el')
  await expect(page.getByRole('heading', { name: 'Χρονοδιάγραμμα', exact: true })).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Εξέταση ανά μήνα' })).toHaveAttribute(
    'aria-valuetext',
    /Φάση 2 · Μήνας 360/,
  )
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 })
    await page.evaluate(() => document.fonts.ready)
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
  }
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
})
test('keeps the active mobile field and scroll position stable through incomplete input', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => document.fonts.ready)
  const rate = field(page, 'Annual return (APY)')
  await rate.scrollIntoViewIfNeeded()
  await rate.click()
  const top = () => rate.evaluate((element) => element.getBoundingClientRect().top)
  const start = await top()
  await rate.fill('')
  await expect(page.getByTestId('timeline-balance')).toHaveCount(0)
  await expect(rate).toBeFocused()
  expect(Math.abs((await top()) - start)).toBeLessThan(3)
  await rate.fill('12')
  await expect(page.getByTestId('timeline-balance')).toBeVisible()
  expect(Math.abs((await top()) - start)).toBeLessThan(3)
})
