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

test('le défilement de l’accueil finit sur un projet centré', async ({ page, isMobile }) => {
  test.skip(isMobile, 'au doigt, la liste se fait glisser')
  await page.goto('/')
  await page.waitForTimeout(500)
  await settled(page)
  // Écart entre le milieu de l'écran et chaque projet, corrigé du décalage optique (`OPTICAL_SHIFT`)
  const offsets = () => page.locator('.project a').evaluateAll(links => links.map((link) => {
    const { top, height } = link.getBoundingClientRect()
    return Math.round(top + height / 2 - window.innerHeight / 2 - 6)
  }))
  await expect.poll(async () => (await offsets())[0]).toBe(0)
  await page.mouse.move(1000, 200)
  await page.mouse.wheel(0, 40)
  await expect.poll(async () => (await offsets())[1]).toBe(0)
  await page.mouse.wheel(0, 5000)
  await expect.poll(async () => (await offsets()).at(-1)).toBe(0)
  await page.keyboard.press('Home')
  await expect.poll(async () => (await offsets())[0]).toBe(0)
  // Un clic sur un autre projet l'amène au centre, un second l'ouvre
  await page.locator('.project a').nth(2).click()
  await expect.poll(async () => (await offsets())[2]).toBe(0)
  await expect(page).toHaveURL(/\/$/)
  await page.locator('.project a').nth(2).click()
  await expect(page).toHaveURL(/\/projet\//)
})

test('la bande prend la couleur du projet centré', async ({ page, isMobile }) => {
  test.skip(isMobile, 'pas de clavier au doigt')
  await page.goto('/')
  await page.waitForTimeout(500)
  await settled(page)
  const band = page.locator('.shape-background')
  await expect(band).toHaveCSS('background-color', 'rgb(243, 234, 202)')
  await page.keyboard.press('ArrowDown')
  await expect(band).toHaveCSS('background-color', 'rgb(236, 213, 218)')
  // Les couleurs traversées par un défilement rapide disparaissent une fois recouvertes
  await page.keyboard.press('End')
  await expect(band).toHaveCSS('background-color', 'rgb(223, 229, 195)')
  await expect(band.locator('span')).toHaveCount(0)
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
