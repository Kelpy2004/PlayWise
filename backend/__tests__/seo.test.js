const request = require('supertest')

// env is parsed once on first require, so this has to be set before the app is loaded
process.env.APP_ORIGIN = 'https://playwise.test/'

const gameCatalog = require('../utils/gameCatalog')
const originalLoadGames = gameCatalog.loadGames
const GAMES = [
  { slug: 'hades', title: 'Hades', description: 'Escape the "underworld".', banner: 'https://img.test/hades.jpg' },
  { slug: 'tricky', title: '<script>alert(1)</script>' }
]
gameCatalog.loadGames = async () => GAMES

const { createApp } = require('../app')

const app = createApp()

afterAll(() => {
  gameCatalog.loadGames = originalLoadGames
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

describe('GET /robots.txt', () => {
  it('points crawlers at the sitemap', async () => {
    const res = await request(app).get('/robots.txt')

    expect(res.text).toContain('Sitemap: https://playwise.test/sitemap.xml')
  })
})
