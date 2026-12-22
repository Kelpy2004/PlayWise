import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const PAGES = ['/', '/games', '/games/assassins-creed', '/deals', '/tournaments', '/news', '/open-source', '/developers', '/privacy', '/login']

test.beforeEach(async ({ page }) => {
  // game covers come from other sites, and one slow picture would stall a test
  await page.route((url) => url.hostname !== 'localhost', (route) => route.abort())
  await page.addInitScript(() => sessionStorage.setItem('pw.intro.played', '1'))
})

for (const path of PAGES) {
  test(`${path} opens cleanly`, async ({ page }) => {
    const crashes: string[] = []
    page.on('pageerror', (error) => crashes.push(error.message))

    await page.goto(path)
    await expect(page.locator('h1, [role=dialog]').first()).toBeVisible()
    await page.waitForLoadState('networkidle')

    expect(crashes).toEqual([])
    const isTooWide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    expect(isTooWide, 'the page scrolls sideways').toBe(false)

    // text that is still fading in counts as too faint
    await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running' || animation.effect?.getComputedTiming().endTime === Infinity))
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`)).toEqual([])
  })
}

test('a search with typos still opens the right game', async ({ page }) => {
  await page.goto('/')
  await page.getByPlaceholder('Search games').first().fill('assasins cred')
  await page.keyboard.press('Enter')
  await page.locator('a[href="/games/assassins-creed"]').first().click()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Assassin's Creed")
})

test('an unknown game says so', async ({ page }) => {
  await page.goto('/games/not-a-real-game')

  await expect(page.getByRole('heading', { name: 'This game was not found' })).toBeVisible()
})

test('the API page shows a real answer', async ({ page }) => {
  await page.goto('/developers')
  await page.getByRole('button', { name: 'Try it: Search games' }).click()

  await expect(page.getByLabel('Answer')).toContainText('assassins-creed')
})

test('someone can sign up, save a game and delete the account', async ({ page }, { project }) => {
  const username = `e2e.${project.name}`
  await page.goto('/register')
  await page.getByPlaceholder('you@example.com').fill(`${username}@example.com`)
  await page.getByPlaceholder('Choose a unique username').fill(username)
  await page.getByPlaceholder('Create a password').fill('Str0ng-enough!')
  await page.getByPlaceholder('Re-enter your password').fill('Str0ng-enough!')
  await page.locator('form button[type=submit]').click()
  await expect(page.getByRole('link', { name: `Your account, ${username}` })).toBeVisible()

  await page.goto('/games/assassins-creed')
  await page.getByRole('button', { name: 'Add to Wishlist' }).click()
  await expect(page.getByRole('button', { name: 'Wishlisted' })).toBeVisible()

  await page.getByRole('link', { name: `Your account, ${username}` }).click()
  await expect(page.locator('a[href="/games/assassins-creed"]').first()).toBeVisible()

  await page.getByLabel(`Type ${username} to confirm`).fill(username)
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(page.getByRole('heading', { name: 'Your account is deleted' })).toBeVisible()

  await page.goto('/login')
  await page.getByPlaceholder('Enter your username or email').fill(username)
  await page.getByPlaceholder('Enter your password').fill('Str0ng-enough!')
  await page.locator('form button[type=submit]').click()
  await expect(page.getByRole('link', { name: `Your account, ${username}` })).toBeHidden()
  await expect(page.getByRole('dialog')).toBeVisible()
})
