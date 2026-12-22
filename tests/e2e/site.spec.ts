import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const settled = (page: Page) => expect(page.locator('html')).not.toHaveClass(/page-transitioning|intro-loading/, { timeout: 10_000 })

test('l’accueil mène à un projet, puis y revient', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.project')).toHaveCount(6)
  await expect(page.locator('.main-menu')).toBeVisible()
  await page.waitForTimeout(500)
  await settled(page)
  await page.locator('.project a').first().click()
  await expect(page).toHaveURL(/\/projet\/28-minutes$/)
  await expect(page.locator('h1')).toHaveText('28 Minutes - ARTE')
  await settled(page)
  await page.locator('.menu-trigger').click()
  await expect(page).toHaveURL(/\/$/)
  await settled(page)
  await expect(page.locator('.view')).toHaveCount(1)
})

test('le carrousel boucle au clavier', async ({ page }) => {
  await page.goto('/projet/causette')
  await page.waitForTimeout(500)
  await settled(page)
  const current = page.locator('.pagination .current')
  await page.keyboard.press('ArrowLeft')
  await expect(current).toHaveText('9')
  await expect(page.locator('.slider')).not.toHaveClass(/animated/)
  await page.keyboard.press('ArrowRight')
  await expect(current).toHaveText('1')
})

test('les types filtrent les projets', async ({ page }) => {
  await page.goto('/type/illustration')
  await expect(page.locator('.project')).toHaveCount(2)
})

test('les catégories absentes du menu ont aussi leur page', async ({ page }) => {
  await page.goto('/type/book')
  await expect(page.locator('.project')).toHaveCount(2)
})

test('une adresse inconnue affiche la 404, qui ramène à l’accueil', async ({ page }) => {
  await page.goto('/inconnue')
  await page.getByRole('link', { name: 'Retour au site' }).click()
  await expect(page.locator('.home')).toBeVisible({ timeout: 10_000 })
  await settled(page)
})
