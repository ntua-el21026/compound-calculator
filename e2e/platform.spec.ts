import { changeLanguage } from './preferences'
import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })
async function save(page: Page, name: string) {
  await field(page, 'Plan name').fill(name)
  await page.getByRole('dialog').getByRole('button', { name: 'Save a copy', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Compare ' + name, exact: true })).toBeVisible()
}
const testWidths = [320, 390, 768, 1024, 1440, 1920]

test('manages independent named plans, compares them and restores backups without overwriting', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'My plans').click()
  await save(page, 'Alpha')
  await button(page, 'Duplicate Alpha').click()
  await button(page, 'Rename Alpha (2)').click()
  await field(page, 'New name').fill('Ταξίδι')
  await button(page, 'Confirm').click()
  await button(page, 'Close').click()
  await field(page, 'Initial investment').fill('5000')
  await button(page, 'My plans').click()
  await button(page, 'Update Ταξίδι').click()
  await button(page, 'Confirm').click()
  const download = page.waitForEvent('download')
  await button(page, 'Export all').click()
  const file = await download
  const backup = await readFile(await file.path())
  expect(JSON.parse(backup.toString()).entries).toHaveLength(2)
  await button(page, 'Delete Alpha').click()
  await button(page, 'Confirm').click()
  await expect(button(page, 'Rename Alpha')).toHaveCount(0)
  const input = page.locator('dialog input[type=file]')
  await input.setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await expect(page.getByText('Invalid JSON backup. No plans changed.')).toBeVisible()
  await input.setInputFiles({ name: 'plans.json', mimeType: 'application/json', buffer: backup })
  await expect(button(page, 'Rename Ταξίδι (2)')).toBeVisible()
  await field(page, 'Compare Alpha').check()
  await field(page, 'Compare Ταξίδι').check()
  const table = page.getByRole('region', { name: 'Saved comparison' })
  await expect(table).toContainText('€462,290.03')
  await expect(table).toContainText('€433,662.94')
  await button(page, 'Compare in calculator').click()
  await expect(page.getByTestId('balance')).toHaveText('€462,290.03')
  await button(page, 'Plan B').click()
  await expect(page.getByTestId('balance')).toHaveText('€433,662.94')
  await page.reload()
  await button(page, 'My plans').click()
  await page
    .locator('.saved-entry')
    .filter({ has: button(page, 'Rename Alpha') })
    .getByRole('button', { name: 'Open', exact: true })
    .click()
  await expect(page.getByTestId('balance')).toHaveText('€462,290.03')
  await expect(button(page, 'Plan B')).toHaveCount(0)
})
test('restores a shared workspace without disclosing other models, preferences or names', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Retirement').click()
  await field(page, 'Monthly savings').fill('1001')
  await button(page, 'Goal Planner').click()
  await field(page, 'Target amount').fill('550000')
  await expect(page.getByTestId('goal-answer')).toBeVisible()
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw new Error('denied')
        },
      },
    }),
  )
  await button(page, 'Share').click()
  await button(page, 'Copy link').click()
  const link = await page.getByRole('textbox', { name: 'Copy manually' }).inputValue()
  expect(new URL(link).hash).toMatch(/^#plan=3\./)
  const parsed = JSON.parse(Buffer.from(new URL(link).hash.slice(8), 'base64url').toString())
  expect(Object.keys(parsed).sort()).toEqual(['currency', 'goals', 'plan', 'tab', 'version'])
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await page.goto('about:blank')
  await page.goto(link)
  await expect(field(page, 'Target amount')).toHaveValue('550,000')
  await button(page, 'Return to draft').click()
  await button(page, 'Retirement').click()
  await expect(field(page, 'Monthly savings')).toHaveValue('1,001')
})
async function openSharedTab(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => localStorage.getItem('compound:v1') !== null)
  const calculator = await page.evaluate(() => JSON.parse(localStorage.getItem('compound:v1')!))
  calculator.plans[0].initial = 8888
  const preview = await page.context().newPage()
  await preview.goto('/#plan=' + Buffer.from(JSON.stringify(calculator)).toString('base64url'))
  await expect(preview.locator('#initial')).toHaveValue('8,888')
  return preview
}

const readInitial = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('compound:v1')!).plans[0].initial)

test('returning from a shared tab reads both current draft records and blocks subsequent stale writes', async ({
  page,
}) => {
  const preview = await openSharedTab(page)
  await page.locator('#initial').fill('24680')
  await button(page, 'Retirement').click()
  await field(page, 'Monthly savings').fill('1234')
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem('compound:draft:v2')!).models.retirement.saving === 1234,
  )
  await button(preview, 'Return to draft').click()
  await expect(field(preview, 'Monthly savings')).toHaveValue('1,234')
  await button(preview, 'Calculator').click()
  await expect(preview.locator('#initial')).toHaveValue('24,680')
  await preview.locator('#initial').fill('35791')
  await expect.poll(() => readInitial(preview)).toBe(35791)
  await field(page, 'Monthly savings').fill('999')
  await expect(
    page.getByText('Draft changed in another tab. Reload to use the latest version.'),
  ).toBeVisible()
  await page.reload()
  await expect(page.locator('#initial')).toHaveValue('35,791')
  await button(page, 'Retirement').click()
  await expect(field(page, 'Monthly savings')).toHaveValue('1,234')
})

test('explicit replacement in a shared tab can undo to the latest draft without changing named copies', async ({
  page,
}) => {
  const preview = await openSharedTab(page)
  await button(preview, 'Save a copy').click()
  await save(preview, 'Shared snapshot')
  await button(preview, 'Close').click()
  await page.locator('#initial').fill('43210')
  await expect.poll(() => readInitial(page)).toBe(43210)
  await button(preview, 'Replace current plan').click()
  await expect.poll(() => readInitial(page)).toBe(8888)
  await button(preview, 'Undo').click()
  await expect.poll(() => readInitial(page)).toBe(43210)
  await button(preview, 'My plans').click()
  await button(preview, 'Open').click()
  await expect(preview.locator('#initial')).toHaveValue('8,888')
})

test('returning from a shared tab validates each record and does not rewrite malformed storage', async ({
  page,
}) => {
  const preview = await openSharedTab(page)
  await page.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem('compound:draft:v2')!)
    draft.tab = 'retirement'
    draft.models.retirement.age = 120
    localStorage.setItem('compound:draft:v2', JSON.stringify(draft))
    const settings = JSON.parse(localStorage.getItem('compound:v1')!)
    settings.plans[0].initial = 7800
    localStorage.setItem('compound:v1', JSON.stringify(settings))
  })
  await button(preview, 'Return to draft').click()
  await expect(preview.locator('#initial')).toHaveValue('7,800')
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('compound:draft:v2')!).models.retirement.age,
    ),
  ).toBe(120)
})

test('installs the complete static shell and opens new workspaces offline', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.getByTestId('balance')).toBeVisible()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  expect(
    await page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith('compound-'))),
  ).toBeTruthy()
  await context.setOffline(true)
  try {
    await page.reload()
    await button(page, 'Goal Planner').click()
    await expect(page.getByTestId('goal-answer')).toHaveText('€546.56')
    await button(page, 'Investment Timeline').click()
    await expect(page.getByTestId('timeline-balance')).toBeVisible()
    await button(page, 'Retirement').click()
    await expect(field(page, 'Current age')).toBeVisible()
    await button(page, 'Risk Analysis').click()
    await expect(page.getByTestId('risk-median')).toHaveText('€383,621.10')
    await changeLanguage(page, 'el')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'el')
    await expect(page.getByTestId('risk-median')).toContainText('383.621,10')
  } finally {
    await context.setOffline(false)
  }
})
test('localizes Greek inputs, manages templates and keeps every workspace in reach on mobile', async ({
  page,
}) => {
  await page.goto('/')
  await changeLanguage(page, 'el')
  await field(page, 'Αρχικό κεφάλαιο').fill('10.000,50')
  await field(page, 'Επιτόκιο').fill('7,5')
  await field(page, 'Επιτόκιο').blur()
  await page.reload()
  await expect(field(page, 'Αρχικό κεφάλαιο')).toHaveValue('10.000,5')
  await expect(field(page, 'Επιτόκιο')).toHaveValue('7,5')
  for (const width of testWidths) {
    await page.setViewportSize({ width, height: 844 })
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    expect(
      await page.locator('nav').evaluate((n) => n.scrollWidth - n.clientWidth),
    ).toBeLessThanOrEqual(1)
  }
  await page.setViewportSize({ width: 320, height: 760 })
  await button(page, 'Τα πλάνα μου').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await dialog.locator('select').selectOption({ index: 1 })
  await button(page, 'Νέο πλάνο').click()
  await expect(page.getByTestId('goal-answer')).toBeVisible()
  await expect(field(page, 'Ποσό στόχου')).toHaveValue('25.000')
})
test('writes precise numeric XLSX rows and complete printable workspace reports', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Monthly').first().click()
  await button(page, 'Share').click()
  const download = page.waitForEvent('download')
  const selection = page.getByRole('combobox', { name: 'Report detail' })
  await expect(selection).toHaveValue('annual')
  await selection.selectOption('monthly')
  await button(page, 'Download XLSX').click()
  const bytes = await readFile(await (await download).path())
  const archive = unzipSync(bytes)
  expect(strFromU8(archive['xl/worksheets/sheet1.xml'])).toContain('APR')
  expect(strFromU8(archive['xl/worksheets/sheet2.xml'])).toContain('€462,290.03')
  const sheet = strFromU8(archive['xl/worksheets/sheet3.xml'])
  expect(sheet).toContain('Closing balance (EUR)')
  expect(sheet.match(/<row /g)).toHaveLength(302)
  const last = sheet.split('<row ').at(-1)!
  expect(last).toContain('Month 300')
  const monthlyRate = 0.07 / 12
  const growth = (1 + monthlyRate) ** 300
  const expected = 10000 * growth + (500 * (growth - 1)) / monthlyRate
  const value = Number(last.match(/r="K302"[^>]*><v>([^<]+)/)?.[1])
  expect(value).toBeCloseTo(expected, 6)
  expect(value.toFixed(2)).toBe('462290.03')
  await button(page, 'Investment Timeline').click()
  await expect(page.getByTestId('timeline-balance')).toBeVisible()
  await expect(button(page, 'Share')).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  const tables = page.locator('.print-model table')
  expect(await tables.count()).toBeGreaterThan(1)
  await expect(page.locator('.print-model tbody tr')).toHaveCount(722)
  await expect(page.locator('.report-results')).toContainText('€142,280.57')
  await expect(page.locator('.report-inputs')).toContainText('Month 96 · One-time deposit')
  await expect(page.locator('.report-inputs')).toContainText('Month 180 · One-time withdrawal')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(tables).toHaveCount(0)
  await button(page, 'Share').click()
  await selection.selectOption('annual')
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.print-model td[data-index="9"]')).toHaveCount(31)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await selection.selectOption('summary')
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.print-chart polyline')).toHaveCount(2)
  await expect(tables).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
})
