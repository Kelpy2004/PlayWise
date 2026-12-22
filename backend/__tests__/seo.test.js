const request = require('supertest')

// env is parsed once on first require, so this has to be set before the app is loaded
process.env.APP_ORIGIN = 'https://playwise.test/'

const gameCatalog = require('../utils/gameCatalog')
const originalLoadGames = gameCatalog.loadGames
const originalLoadGameBySlug = gameCatalog.loadGameBySlug
const GAMES = [
  { slug: 'hades', title: 'Hades', description: 'Escape the "underworld".', banner: 'https://img.test/hades.jpg' },
  { slug: 'tricky', title: '<script>alert(1)</script>' }
]
gameCatalog.loadGames = async () => GAMES
gameCatalog.loadGameBySlug = async (slug) => GAMES.find((game) => game.slug === slug) || null

const { createApp } = require('../app')

const app = createApp()

afterAll(() => {
  gameCatalog.loadGames = originalLoadGames
  gameCatalog.loadGameBySlug = originalLoadGameBySlug
})

describe('GET /sitemap.xml', () => {
  it('lists every public page and game on the site address', async () => {
    const res = await request(app).get('/sitemap.xml')
    const urls = [...res.text.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])

    expect(res.type).toBe('application/xml')
    expect(urls).toEqual([
      'https://playwise.test/',
      'https://playwise.test/games',
      'https://playwise.test/deals',
      'https://playwise.test/tournaments',
      'https://playwise.test/news',
      'https://playwise.test/open-source',
      'https://playwise.test/developers',
      'https://playwise.test/privacy',
      'https://playwise.test/terms',
      'https://playwise.test/cookies',
      'https://playwise.test/games/hades',
      'https://playwise.test/games/tricky'
    ])
  })

  it('does not claim every page changed today', async () => {
    const res = await request(app).get('/sitemap.xml')

    expect(res.text).not.toContain('<lastmod>')
  })
})

describe('GET /api/games/:slug/preview', () => {
  it('describes the game for link previews', async () => {
    const res = await request(app).get('/api/games/hades/preview')

    expect(res.type).toBe('text/html')
    expect(res.text).toContain('<title>Hades | PlayWise</title>')
    expect(res.text).toContain('<meta property="og:description" content="Escape the &quot;underworld&quot;." />')
    expect(res.text).toContain('<meta property="og:image" content="https://img.test/hades.jpg" />')
    expect(res.text).toContain('<meta property="og:url" content="https://playwise.test/games/hades" />')
  })

  it('escapes game text and falls back to the site image', async () => {
    const res = await request(app).get('/api/games/tricky/preview')

    expect(res.text).not.toContain('<script>')
    expect(res.text).toContain('<meta property="og:image" content="https://playwise.test/og-image.png" />')
  })

  it('returns 404 for an unknown game', async () => {
    const res = await request(app).get('/api/games/not-a-game-xyz/preview')

    expect(res.status).toBe(404)
  })
})

describe('GET /robots.txt', () => {
  it('points crawlers at the sitemap', async () => {
    const res = await request(app).get('/robots.txt')

    expect(res.text).toContain('Sitemap: https://playwise.test/sitemap.xml')
  })
})
