import { createHash } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

// Synthetic comparison saved and shared by the public 1.0 release. Keep this
// fixture independent of the current defaults, serializer, and finance engine.
const planA = {
  initial: 4321.5,
  years: 3,
  months: 4,
  rate: 6.25,
  convention: 'apr',
  compound: 17,
  deposit: { amount: 210, frequency: 4, timing: 'begin', adjustment: 'fixed', change: -5 },
  withdrawal: { amount: 13, frequency: 26, timing: 'end', adjustment: 'percent', change: 2 },
  fee: 0.5,
  inflation: 2.25,
  goal: 6500,
}
const saved = {
  version: 1,
  currency: 'GBP',
  plans: [
    planA,
    { ...planA, rate: -1, convention: 'apy' },
    { ...planA, years: 2, rate: 0.6, convention: 'monthly' },
  ],
  active: 1,
  mode: 'monthly',
}
const payload = JSON.stringify(saved)
const fragment = '#plan=' + Buffer.from(payload).toString('base64url')

async function expectComparison(page: Page) {
  // Each balance was independently checked by summing the future value of
  // each individual payment, using rational dates and decimal arithmetic.
  const balance = page.getByTestId('balance')
  await expect(balance).toHaveText('£5,769.85')
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('compound:v1')!)))
    .toEqual(saved)
  for (const [name, amount] of [
    ['Plan A', '£7,125.62'],
    ['Plan C', '£6,432.50'],
    ['Plan B', '£5,769.85'],
  ]) {
    await page.getByRole('button', { name, exact: true }).press('Enter')
    await expect(balance).toHaveText(amount)
  }
  await page.reload()
  await expect(balance).toHaveText('£5,769.85')
}

test('retains the V1 local comparison, monthly reporting, and dark preference', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByTestId('balance')).toBeVisible()
  await page.evaluate((value) => {
    localStorage.setItem('compound:v1', value)
    localStorage.setItem('compound:theme:v1', 'dark')
  }, payload)
  await page.reload()
  await expectComparison(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(
    page.getByRole('button', { name: 'Monthly', pressed: true, exact: true }).first(),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Cash flows', exact: true }).click()
  await expect(page.getByLabel('Deposit timing', { exact: true })).toHaveValue('begin')
  await expect(page.getByLabel('Withdrawal frequency', { exact: true })).toHaveValue('26')
})

test('loads a V1 shared comparison without importing the sender’s theme', async ({
  page,
  baseURL,
}) => {
  // Verify byte-for-byte compatibility with the actual V1 Copy link fragment.
  expect(createHash('sha256').update(fragment).digest('hex')).toBe(
    '29cb2e2ea0a951a9c66ab75828a0c37b6918a733f9f4dad82657a0173268a1bd',
  )
  await page.goto('/' + fragment)
  await expect(page).toHaveURL(new URL('/', baseURL).href)
  await expect(page.getByTestId('balance')).toHaveText('£5,769.85')
  expect(await page.evaluate(() => localStorage.getItem('compound:v1'))).toBeNull()
  await page.getByRole('button', { name: 'Replace current plan' }).click()
  await expectComparison(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})
