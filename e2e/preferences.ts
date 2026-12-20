import { expect, type Page } from '@playwright/test'
import { languages, type Language } from '../src/locale'
export async function changeLanguage(page: Page, lang: Language) {
  await page.locator('.globe').click()
  await page.getByRole('radio', { name: languages[lang][0], exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
}
export async function changeCurrency(page: Page, code: string) {
  await page.locator('.globe').click()
  await page.locator('.region-head button').nth(1).click()
  await page
    .getByRole('radio', { name: new RegExp(code) })
    .first()
    .click()
}
