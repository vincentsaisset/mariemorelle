import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'devalue'
import type { SiteContent } from '../../app/types/content'

const settled = (page: Page) => expect(page.locator('html')).not.toHaveClass(/page-transitioning|intro-loading/, { timeout: 10_000 })
const VIDEO = 'https://videos.test/video.webm'

/**
 * Aucun projet n'a de vidéo dans Prismic : on en ajoute une en deuxième visuel de « Causette », dans les
 * contenus de l'accueil. On rejoint ensuite le projet par un lien, sans recharger ces contenus.
 */
async function openProject (page: Page, { sound = false } = {}) {
  const revive = Object.fromEntries(['Reactive', 'ShallowReactive', 'Ref', 'ShallowRef', 'EmptyRef', 'EmptyShallowRef', 'NuxtError', 'Island'].map(type => [type, (value: unknown) => ({ __type: type, value })]))
  const reduce = Object.fromEntries(Object.keys(revive).map(type => [type, (value: { __type?: string, value: unknown }) => value?.__type === type && value.value]))
  await page.route('**/_payload.json*', async (route) => {
    const response = await route.fetch()
    const payload = parse(await response.text(), revive)
    const content: SiteContent = payload.data.value['site-content']
    const images = content.projects.find(({ uid }) => uid === 'causette')!.images
    images[1] = { ...images[1]!, video: { url: VIDEO, sound } }
    await route.fulfill({ response, body: stringify(payload, reduce) })
  })
  await page.route(VIDEO, route => route.fulfill({ path: fileURLToPath(new URL('fixtures/video.webm', import.meta.url)), contentType: 'video/webm' }))
  await page.goto('/')
  await page.waitForTimeout(500)
  await settled(page)
  await page.evaluate(() => { document.querySelector<HTMLElement>('a[href="/projet/causette"]')!.click() })
  await expect(page).toHaveURL(/causette$/)
  await page.waitForTimeout(500)
  await settled(page)
}

const isPaused = (page: Page) => page.locator('.slide video').evaluate((video: HTMLVideoElement) => video.paused)
/** Refuse la lecture hors d'un clic. `navigator.userActivation` ne convient pas : Playwright l'active avec `evaluate` */
const refusePlayback = (page: Page) => page.addInitScript(() => {
  let clicking = false
  window.addEventListener('click', (event) => {
    clicking = event.isTrusted
    setTimeout(() => { clicking = false })
  }, true)
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () {
    return clicking || !this.paused ? play.call(this) : Promise.reject(new DOMException('', 'NotAllowedError'))
  }
})

test('la vidéo joue une fois entièrement visible, et s’arrête dès qu’elle part', async ({ page }) => {
  await openProject(page)
  expect(await isPaused(page)).toBe(true)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.slider')).toHaveClass(/animated/)
  expect(await isPaused(page)).toBe(true)
  await expect.poll(() => isPaused(page)).toBe(false)
  await expect(page.locator('.slider')).not.toHaveClass(/animated/)
  await expect(page.locator('.play')).not.toHaveClass(/shown/)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.slider')).toHaveClass(/animated/)
  expect(await isPaused(page)).toBe(true)
})

test('un glissement annulé met la vidéo en pause, puis la relance', async ({ page }) => {
  await openProject(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => isPaused(page)).toBe(false)
  const { x, y, width, height } = (await page.locator('.slider').boundingBox())!
  await page.mouse.move(x + width - 20, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width - 60, y + height / 2, { steps: 5 })
  await expect.poll(() => isPaused(page)).toBe(true)
  await page.waitForTimeout(400)
  expect(await isPaused(page)).toBe(true)
  await page.mouse.up()
  await expect.poll(() => isPaused(page)).toBe(false)
  await expect(page.locator('.current')).toHaveText('2')
})

test('un clic sur la vidéo la met en pause, le bouton la relance', async ({ page }) => {
  await openProject(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => isPaused(page)).toBe(false)
  const { x, y, width, height } = (await page.locator('.slider').boundingBox())!
  await page.mouse.click(x + width * 0.7, y + height / 2)
  await expect(page.locator('.play')).toHaveClass(/shown/)
  expect(await isPaused(page)).toBe(true)
  await page.locator('.play').click()
  await expect.poll(() => isPaused(page)).toBe(false)
  await expect(page.locator('.current')).toHaveText('2')
})

test('si la lecture est refusée, le bouton play apparaît et lance la vidéo avec le son', async ({ page }) => {
  await refusePlayback(page)
  await openProject(page, { sound: true })
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.play')).toHaveClass(/shown/)
  expect(await isPaused(page)).toBe(true)
  await page.locator('.play').click()
  await expect.poll(() => isPaused(page)).toBe(false)
  expect(await page.locator('.slide video').evaluate((video: HTMLVideoElement) => video.muted)).toBe(false)
  await expect(page.locator('.play')).not.toHaveClass(/shown/)
  await expect(page.locator('.current')).toHaveText('2')
})

test('animations réduites : la vidéo attend un clic', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openProject(page)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.play')).toHaveClass(/shown/)
  expect(await isPaused(page)).toBe(true)
})
