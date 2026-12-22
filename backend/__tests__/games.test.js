const request = require('supertest')
const { createTestApp, mountRoutes } = require('./helpers/setup')

const MOCK_GAMES = [
  {
    slug: 'test-game-alpha',
    title: 'Test Game Alpha',
    genres: ['RPG', 'Adventure'],
    catalogBuckets: ['top-rated'],
    platform: ['PC'],
    supportedPlatforms: ['PC'],
    heroTag: 'An epic RPG',
    description: 'A test game for vitest',
    steamAppId: '12345'
  },
  {
    slug: 'test-game-beta',
    title: 'Assassin Quest Beta',
    genres: ['FPS', 'Action'],
    catalogBuckets: ['new-release'],
    platform: ['PC', 'Xbox'],
    supportedPlatforms: ['PC', 'Xbox'],
    heroTag: 'A shooter',
    description: 'Another test game',
    steamAppId: '67890'
  }
]

const gameCatalog = require('../utils/gameCatalog')
const originalLoadGames = gameCatalog.loadGames
const originalLoadGameBySlug = gameCatalog.loadGameBySlug
gameCatalog.loadGames = async () => MOCK_GAMES
gameCatalog.loadGameBySlug = async (slug) => MOCK_GAMES.find((g) => g.slug === slug) || null

let app

beforeAll(() => {
  app = createTestApp()
  const gameRoutes = require('../routes/games')
  mountRoutes(app, { '/api/games': gameRoutes })
})

afterAll(() => {
  gameCatalog.loadGames = originalLoadGames
  gameCatalog.loadGameBySlug = originalLoadGameBySlug
})

describe('GET /api/games', () => {
  it('returns an array of games', async () => {
    const res = await request(app).get('/api/games')

    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body.length).toBe(2)
  })

  it('sets cache-control headers', async () => {
    const res = await request(app).get('/api/games')

    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toMatch(/max-age/)
  })

  it('supports search query parameter', async () => {
    const res = await request(app).get('/api/games?q=assassin')

    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body.length).toBe(1)
    expect(res.body[0].slug).toBe('test-game-beta')
  })

  it('supports section filter', async () => {
    const res = await request(app).get('/api/games?section=top')

    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body.length).toBe(1)
    expect(res.body[0].slug).toBe('test-game-alpha')
  })

  it('supports platform filter', async () => {
    const res = await request(app).get('/api/games?platform=xbox')

    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body.length).toBe(1)
    expect(res.body[0].slug).toBe('test-game-beta')
  })
})

describe('GET /api/games/titles', () => {
  it('returns only what a search box needs', async () => {
    const res = await request(app).get('/api/games/titles')

    expect(res.status).toBe(200)
    expect(res.body).toEqual([
      { slug: 'test-game-alpha', title: 'Test Game Alpha' },
      { slug: 'test-game-beta', title: 'Assassin Quest Beta' }
    ])
  })
})

describe('GET /api/games/search', () => {
  it('finds a mistyped title and says the match is only close', async () => {
    const res = await request(app).get('/api/games/search?q=asassin')

    expect(res.status).toBe(200)
    expect(res.body.match).toBe('close')
    expect(res.body.games.map((game) => game.slug)).toEqual(['test-game-beta'])
    expect(res.body.games[0].platforms).toEqual(['PC', 'Xbox'])
  })

  it('always answers with games', async () => {
    const res = await request(app).get('/api/games/search?q=zzzzqqqq')

    expect(res.body.match).toBe('popular')
    expect(res.body.games).toHaveLength(2)
  })
})

describe('GET /api/games/:slug', () => {
  it('returns a game when slug exists', async () => {
    const res = await request(app).get('/api/games/test-game-alpha')

    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('slug', 'test-game-alpha')
    expect(res.body).toHaveProperty('title', 'Test Game Alpha')
  })

  it('returns 404 for non-existent slug', async () => {
    const res = await request(app).get('/api/games/this-game-does-not-exist-xyz')
    expect(res.status).toBe(404)
  })
})

describe('copies kept by the CDN', () => {
  it('allows them for public game data', async () => {
    for (const path of ['/api/games/titles', '/api/games/test-game-alpha']) {
      const res = await request(app).get(path)
      expect(res.headers['vercel-cdn-cache-control']).toMatch(/stale-while-revalidate/)
    }
  })

  it('does not allow them for a missing game or for reactions, which differ per user', async () => {
    for (const path of ['/api/games/not-a-game', '/api/games/test-game-alpha/reactions']) {
      const res = await request(app).get(path)
      expect(res.headers).not.toHaveProperty('vercel-cdn-cache-control')
    }
  })
})

describe('GET /api/games/:slug/prices', () => {
  it('returns a price snapshot structure', async () => {
    const res = await request(app).get('/api/games/test-game-alpha/prices')

    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('supported')
    expect(res.body).toHaveProperty('message')
    expect(typeof res.body.supported).toBe('boolean')
  })
})

describe('GET /api/games/:slug/reactions', () => {
  it('returns reaction summary without auth', async () => {
    const res = await request(app).get('/api/games/test-game-alpha/reactions')

    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('gameSlug')
    expect(res.body).toHaveProperty('likeCount')
    expect(res.body).toHaveProperty('dislikeCount')
    expect(typeof res.body.likeCount).toBe('number')
    expect(typeof res.body.dislikeCount).toBe('number')
  })
})

describe('game record shape', () => {
  it('every game has required fields', async () => {
    const res = await request(app).get('/api/games')

    for (const game of res.body) {
      expect(game).toHaveProperty('slug')
      expect(game).toHaveProperty('title')
      expect(typeof game.slug).toBe('string')
      expect(typeof game.title).toBe('string')
    }
  })
})
