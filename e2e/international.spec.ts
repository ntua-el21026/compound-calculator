import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { changeLanguage, changeCurrency } from './preferences'
import { supported, localeTag, type Language } from '../src/locale'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const audits = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}
test('keyboard, focus return, outside click, and independent display preferences', async ({
  page,
}) => {
  await page.goto('/')
  const globe = button(page, 'Language and currency')
  await globe.press('Enter')
  await expect(page.getByRole('radio', { name: 'English' })).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByRole('radio', { name: 'हिन्दी' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: 'English' })).toBeFocused()
  await audits(page)
  await page.keyboard.press('Escape')
  await expect(globe).toBeFocused()
  await globe.click()
  await page.locator('.brand').click()
  await expect(page.locator('.region-popup')).toHaveCount(0)
  await changeCurrency(page, 'KWD')
  await changeLanguage(page, 'fr')
  await page.locator('#initial').fill('12 345,678')
  await page.locator('#rate').fill('4,5')
  await page.locator('#rate').blur()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.locator('#initial')).toHaveValue('12 345,678')
  await changeLanguage(page, 'ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.locator('#initial').fill('١٢٬٣٤٥٫٦٧٨')
  await page.locator('#rate').fill('٤٫٥')
  await page.locator('#rate').blur()
  await expect(page.getByTestId('balance')).toContainText('د.ك')
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('compound:v1')!).plans[0]))
    .toMatchObject({ rate: 4.5, initial: 12345.678 })
  await changeLanguage(page, 'en')
  await changeCurrency(page, 'JPY')
  await expect(page.locator('#initial')).toHaveValue('12,345.678')
  await expect(page.getByTestId('balance')).toHaveText(/^¥[\d,]+$/)
})
test('opens shared assumptions in a separate preview and saves an independent named copy', async ({
  page,
}) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const draft = await page.evaluate(() => [
    localStorage.getItem('compound:v1'),
    localStorage.getItem('compound:draft:v2'),
  ])
  const settings = JSON.parse(draft[0]!)
  settings.plans[0].initial = 8888
  await page.goto('about:blank')
  await page.goto('/#plan=' + Buffer.from(JSON.stringify(settings)).toString('base64url'))
  await expect(page.locator('#initial')).toHaveValue('8,888')
  await page.locator('#initial').fill('13579')
  await button(page, 'Save a copy').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Plan name', { exact: true }).fill('Preview copy')
  await dialog.getByRole('button', { name: 'Save a copy' }).click()
  await expect(dialog.getByRole('checkbox', { name: 'Compare Preview copy' })).toBeVisible()
  await button(page, 'Close').click()
  expect(
    await page.evaluate(() => [
      localStorage.getItem('compound:v1'),
      localStorage.getItem('compound:draft:v2'),
    ]),
  ).toEqual(draft)
  await page.reload()
  await expect(page.getByTestId('balance')).toHaveText('€462,290.03')
  await button(page, 'My plans').click()
  await button(page, 'Open').click()
  await expect(page.locator('#initial')).toHaveValue('13,579')
})
test('compares derived metrics, highlights changes and avoids mixing currencies', async ({
  page,
}) => {
  await page.goto('/')
  const save = async (name: string) => {
    await button(page, 'My plans').click()
    await page.getByLabel('Plan name', { exact: true }).fill(name)
    await button(page, 'Save a copy').click()
    await button(page, 'Close').click()
  }
  await save('Original')
  await page.locator('#initial').fill('20000')
  await save('Higher')
  await changeCurrency(page, 'USD')
  await save('Dollar')
  await button(page, 'My plans').click()
  const compare = (name: string) => page.getByRole('checkbox', { name: 'Compare ' + name })
  await compare('Original').check()
  await compare('Higher').check()
  const results = page.locator('.compare-saved')
  await expect(results).toContainText('€383,621.10', { timeout: 15000 })
  await expect(results).toContainText('€546.56')
  await expect(results).toContainText('Financial independence')
  await expect(results).toContainText('47.20%')
  await expect(results.locator('td small').filter({ hasText: /%/ }).first()).toBeVisible()
  await page.setViewportSize({ width: 320, height: 780 })
  await button(page, 'Compare (2)').click()
  await results.getByRole('combobox').selectOption('risk')
  await expect(results.getByText('Financial independence', { exact: true })).toBeHidden()
  await expect(results.getByText('€383,621.10', { exact: true })).toBeVisible()
  expect(await results.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  await audits(page)
  await results.locator('summary').click()
  await expect(results.locator('td.different').first()).toContainText('20,000')
  await compare('Dollar').check()
  await expect(page.getByText('Different currencies. No conversion.')).toBeVisible()
  await expect(button(page, 'Compare in calculator')).toHaveCount(0)
})
for (const lang of supported) {
  test(
    'offline locale, workspaces, theme and accessible navigation · ' + lang,
    async ({ page, context }) => {
      const errors: string[] = []
      page.on('pageerror', (err) => errors.push(err.message))
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(new URL(response.url()).pathname)
      })
      await page.setViewportSize({ width: 320, height: 780 })
      await page.goto('/')
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
      await context.setOffline(true)
      await changeLanguage(page, lang)
      const catalog = (await import(`../src/messages/${lang}.json`, { with: { type: 'json' } }))
        .default
      await expect(page.locator('#initial')).toHaveAccessibleName(catalog['Initial investment'])
      await expect(page.getByTestId('balance')).toHaveText(
        new Intl.NumberFormat(localeTag(lang), { style: 'currency', currency: 'EUR' }).format(
          462290.03,
        ),
      )
      expect(await page.locator('html').getAttribute('dir')).toBe(lang === 'ar' ? 'rtl' : 'ltr')
      for (const [i, id] of [
        'balance',
        'goal-answer',
        'timeline-balance',
        'retirement-balance',
        'risk-median',
      ].entries()) {
        await page.locator('nav button').nth(i).click()
        await expect(page.getByTestId(id)).toBeVisible({ timeout: 8000 })
        if (i === 4) await expect(page.locator('.risk-map')).toBeVisible()
        for (const dark of [true, false]) {
          await page.locator('.theme').click()
          await expect(page.locator('html')).toHaveAttribute('data-theme', dark ? 'dark' : 'light')
          await page.evaluate(() => document.fonts.ready)
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(320)
          expect(
            await page
              .locator('.nav-short')
              .evaluateAll((nodes) =>
                nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent),
              ),
          ).toEqual([])
          if (dark && i === 0) await audits(page)
          if (!dark && i === 4 && lang === 'ar') await audits(page)
        }
      }
      await page.reload()
      await expect(page.getByTestId('risk-median')).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      expect(errors).toEqual([])
    },
  )
}
test('an extreme deflator does not block the nominal projection or linked risk simulation', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Advanced settings').click()
  await page.getByLabel('Adjust for inflation', { exact: true }).check()
  await page.getByLabel('Annual inflation', { exact: true }).fill('-99')
  await expect(page.getByTestId('balance')).toHaveText('€462,290.03')
  await expect(page.locator('.outcomes')).toContainText('Outside range')
  await button(page, 'Analyze risk · Calculator').click()
  await expect(page.getByTestId('risk-median')).toHaveText('€383,621.10')
  await page.reload()
  await expect(page.getByTestId('risk-median')).toHaveText('€383,621.10')
  await button(page, 'Edit source').click()
  await button(page, 'Advanced settings').click()
  await expect(page.getByLabel('Annual inflation', { exact: true })).toHaveValue('-99')
})
test.describe('first visit', () => {
  const first: Language = 'es'
  test.use({ locale: 'es-MX' })
  test('selects a supported regional locale without changing default currency', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', first)
    await expect(page.getByTestId('balance')).toContainText('€')
  })
})

test.describe('localized touch hints', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 780 } })
  for (const start of [0, 4, 8]) {
    const group = supported.slice(start, start + 4)
    test(
      'keeps rate and fee explanations inside the screen · ' + group.join(', '),
      async ({ page }) => {
        await page.goto('/')
        await button(page, 'Advanced settings').tap()
        for (const lang of group) {
          await changeLanguage(page, lang)
          const catalog = (await import(`../src/messages/${lang}.json`, { with: { type: 'json' } }))
            .default
          await page.evaluate(() => document.fonts.ready)
          const covered = await page.locator('.compact').evaluateAll((fields) =>
            fields.some((field) => {
              const arrow = field.querySelector('svg')!.getBoundingClientRect()
              return [...field.querySelectorAll('.selection span')].some((item) => {
                const rect = item.getBoundingClientRect()
                return rect.width > 0 && rect.left < arrow.right && rect.right > arrow.left
              })
            }),
          )
          expect(covered).toBe(false)
          for (const key of ['About interest rates', 'About fees']) {
            const help = button(page, catalog[key])
            await help.evaluate((el) => el.scrollIntoView({ block: 'center' }))
            await help.tap()
            const tip = page.getByRole('tooltip')
            await expect(tip).toBeVisible()
            const box = await tip.boundingBox()
            expect(box!.x).toBeGreaterThanOrEqual(0)
            expect(box!.x + box!.width).toBeLessThanOrEqual(320)
            expect(box!.y).toBeGreaterThanOrEqual(0)
            expect(box!.y + box!.height).toBeLessThanOrEqual(780)
            await help.tap()
            await expect(tip).toBeHidden()
          }
        }
      },
    )
  }
})
