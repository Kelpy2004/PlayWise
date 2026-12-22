const request = require('supertest')
const { createTestApp, mountRoutes } = require('./helpers/setup')
const { resetRuntimeStoreForTests, setRuntimeDeals } = require('../utils/runtimeStore')

const FIXTURE_DEALS = [
  { externalId: 'epic-free-1', type: 'FREE_GAME', title: 'Free Epic Game', store: 'Epic Games', dealPrice: 0, discountPct: 100, url: 'https://store.epicgames.com/p/free', source: 'epic', isActive: true },
  { externalId: 'steam-free-1', type: 'FREE_GAME', title: 'Free Steam Game', store: 'Steam', dealPrice: 0, discountPct: 100, url: 'https://store.steampowered.com/app/1', source: 'steam', isActive: true },
  { externalId: 'steam-sale-1', type: 'DISCOUNT', title: 'Big Sale Game', store: 'Steam', dealPrice: 4.99, discountPct: 80, url: 'https://store.steampowered.com/app/2', source: 'steam', isActive: true }
]

let app

beforeAll(() => {
  resetRuntimeStoreForTests()
  setRuntimeDeals(FIXTURE_DEALS)
  app = createTestApp()
  const dealRoutes = require('../routes/deals')
  mountRoutes(app, { '/api/deals': dealRoutes })
})

describe('GET /api/deals', () => {
  it('returns a deals list with correct shape', async () => {
    const res = await request(app).get('/api/deals')

    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('ok', true)
    expect(res.body.count).toBe(FIXTURE_DEALS.length)
    expect(res.body.deals).toHaveLength(FIXTURE_DEALS.length)
  })

  it('filters by type parameter', async () => {
    const res = await request(app).get('/api/deals?type=DISCOUNT')

    expect(res.status).toBe(200)
    expect(res.body.deals.map((deal) => deal.externalId)).toEqual(['steam-sale-1'])
  })

  it('filters by freeOnly parameter', async () => {
    const res = await request(app).get('/api/deals?freeOnly=true')

    expect(res.status).toBe(200)
    expect(res.body.deals.map((deal) => deal.externalId).sort()).toEqual(['epic-free-1', 'steam-free-1'])
  })
})

describe('copies of the deals list kept by the CDN', () => {
  it('are allowed only when there are deals to show', async () => {
    const full = await request(app).get('/api/deals')
    const empty = await request(app).get('/api/deals?store=Nowhere')

    expect(full.headers['vercel-cdn-cache-control']).toMatch(/max-age=/)
    expect(empty.body.deals).toEqual([])
    expect(empty.headers).not.toHaveProperty('vercel-cdn-cache-control')
  })
})

describe('GET /api/deals/free', () => {
  it('returns only free game deals', async () => {
    const res = await request(app).get('/api/deals/free')

    expect(res.status).toBe(200)
    expect(res.body.deals).toHaveLength(2)
    expect(res.body.deals.every((deal) => deal.type === 'FREE_GAME')).toBe(true)
  })
})

describe('GET /api/deals/news', () => {
  it('requires appIds parameter', async () => {
    const res = await request(app).get('/api/deals/news')
    expect(res.status).toBe(400)
  })

  it('accepts comma-separated appIds', async () => {
    const res = await request(app).get('/api/deals/news?appIds=730')

    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('ok', true)
    expect(Array.isArray(res.body.news)).toBe(true)
  })
})

describe('POST /api/deals/subscribe', () => {
  it('rejects an empty body with 400 (a valid email is required)', async () => {
    const res = await request(app)
      .post('/api/deals/subscribe')
      .send({})

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('ok', false)
  })

  it('allows a guest to subscribe with a valid email (201 created)', async () => {
    const res = await request(app)
      .post('/api/deals/subscribe')
      .send({
        email: 'deals@playwise.dev',
        minDiscountPct: 50,
        notifyFreeGames: true,
        notifyDiscounts: true
      })

    expect(res.status).toBe(201)
    expect(res.body).toHaveProperty('ok', true)
    expect(res.body).toHaveProperty('action', 'created')
  })
})

describe('deal record shape validation', () => {
  it('every deal has required fields', async () => {
    const res = await request(app).get('/api/deals')

    expect(res.body.deals.length).toBeGreaterThan(0)
    for (const deal of res.body.deals) {
      expect(deal).toHaveProperty('title')
      expect(deal).toHaveProperty('store')
      expect(deal).toHaveProperty('type')
      expect(deal).toHaveProperty('url')
      expect(deal).toHaveProperty('source')
      expect(['FREE_GAME', 'DISCOUNT', 'MISSION_FREE']).toContain(deal.type)
    }
  })
})
