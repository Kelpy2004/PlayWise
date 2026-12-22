import { readFileSync } from 'node:fs'
import { afterEach, expect, test, vi } from 'vitest'

import { GET } from '../../api/game-page'
import type { GameRecord } from '../types/catalog'
import { renderGamePage } from './gamePageHtml'

const SITE = 'https://playwise.test'
const shell = readFileSync('index.html', 'utf8')
const game = {
  slug: 'hades',
  title: 'Hades',
  genre: ['Roguelike'],
  description: 'Escape the "underworld" for $& more.',
  banner: 'https://img.test/hades.jpg'
} as GameRecord

function answerWith(gameResponse: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith('/index.html') ? new Response(shell) : gameResponse())))
}

afterEach(() => vi.unstubAllGlobals())

test('the first html has the title, text, link preview and data of the game', () => {
  const html = renderGamePage(shell, 'hades', game, SITE)

  expect(html.match(/<title>/g)).toHaveLength(1)
  expect(html).toContain('<title>Hades | PlayWise</title>')
  expect(html).toContain('property="og:description" content="Escape the &quot;underworld&quot; for $&amp; more."')
  expect(html).toContain('property="og:image" content="https://img.test/hades.jpg"')
  expect(html).toContain('rel="canonical" href="https://playwise.test/games/hades"')
  expect(html).toMatch(/<div id="root"><main[\s\S]*Hades<\/h1>/)
  expect(html).not.toContain('Decide Before You Download')
  expect(html).toContain('src="/src/main.tsx"')
})

test('text from a game cannot add its own tags', () => {
  const html = renderGamePage(shell, 'x', { ...game, title: '</script><script>alert(1)</script>' }, SITE)

  expect(html).not.toContain('<script>alert')
  const served = html.match(/id="served-game">(.*?)<\/script>/)![1]
  expect(JSON.parse(served).game.title).toBe('</script><script>alert(1)</script>')
})

test('a known game is kept by the cdn', async () => {
  answerWith(async () => Response.json(game))
  const page = await GET(new Request(`${SITE}/api/game-page?slug=hades`))

  expect(page.status).toBe(200)
  expect(page.headers.get('Vercel-CDN-Cache-Control')).toContain('max-age=600')
  expect(await page.text()).toContain('<title>Hades | PlayWise</title>')
})

test('an unknown game answers 404 with the normal app', async () => {
  answerWith(async () => Response.json({ message: 'Game not found' }, { status: 404 }))
  const page = await GET(new Request(`${SITE}/api/game-page?slug=nope`))

  expect(page.status).toBe(404)
  expect(page.headers.get('Cache-Control')).toBe('no-store')
  expect(await page.text()).toBe(shell)
})

test('the app still opens when the api does not answer', async () => {
  answerWith(async () => { throw new Error('timeout') })
  const page = await GET(new Request(`${SITE}/api/game-page?slug=hades`))

  expect(page.status).toBe(200)
  expect(page.headers.get('Cache-Control')).toBe('no-store')
  expect(await page.text()).toBe(shell)
})
