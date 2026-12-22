const request = require('supertest')

const { createApp } = require('../../app')
const { connectPrisma, disconnectPrisma, getPrisma } = require('../../lib/prisma')
const { resetDatabase } = require('./helpers')

const ADMIN_PAGES = [
  '/api/admin/notifications/overview',
  '/api/admin/notifications/price-alerts',
  '/api/admin/notifications/newsletter-subscribers',
  '/api/admin/notifications/tournament-subscribers',
  '/api/admin/notifications/deliveries',
  '/api/admin/deals',
  '/api/analytics/trending',
  '/api/analytics/price-movement?slug=dishonored',
  '/api/analytics/activity',
  '/api/health/integrations'
]
const ACCOUNT_PAGES = ['overview', 'export', 'favorites', 'price-alerts', 'newsletter', 'tournament-subscriptions']

const app = createApp()
let fan
let other
let admin

async function signUp(username) {
  const user = { username, email: `${username}@playwise.dev`, password: 'Str0ng!Pass' }
  const { body } = await request(app).post('/api/auth/register').send(user)
  return { Authorization: `Bearer ${body.token}` }
}

async function signInAsAdmin() {
  await signUp('boss')
  const { body } = await request(app).post('/api/auth/login').send({ usernameOrEmail: 'boss', password: 'Str0ng!Pass' })
  return { Authorization: `Bearer ${body.token}` }
}

beforeAll(async () => {
  await connectPrisma()
  await resetDatabase()
  fan = await signUp('fan')
  other = await signUp('other')
  admin = await signInAsAdmin()
})
afterAll(disconnectPrisma)

describe('admin pages', () => {
  it.each(ADMIN_PAGES)('%s opens for admins only', async (url) => {
    expect((await request(app).get(url)).status).toBe(401)
    expect((await request(app).get(url).set(fan)).status).toBe(403)
    expect((await request(app).get(url).set(admin)).status).toBe(200)
  })

  it('lets only an admin add, change and remove a deal', async () => {
    const deal = { type: 'DISCOUNT', title: 'Hades', store: 'Steam', url: 'https://example.com', dealPrice: 5 }
    expect((await request(app).post('/api/admin/deals').set(fan).send(deal)).status).toBe(403)

    const { body } = await request(app).post('/api/admin/deals').set(admin).send(deal)
    const url = `/api/admin/deals/${body.deal.id}`
    expect((await request(app).put(url).set(fan).send({ title: 'Mine' })).status).toBe(403)
    expect((await request(app).delete(url).set(fan)).status).toBe(403)

    await request(app).put(url).set(admin).send({ title: 'Hades II' })
    expect((await getPrisma().deal.findUnique({ where: { id: body.deal.id } })).title).toBe('Hades II')
    expect((await request(app).delete(url).set(admin)).status).toBe(200)
  })

  it('shows how a price moved', async () => {
    const price = (amount, day) => ({ gameSlug: 'dishonored', amount, recordedAt: new Date(`2026-12-${day}`) })
    await getPrisma().priceHistoryEntry.createMany({ data: [price(400, '01'), price(100, '02')] })

    const { body } = await request(app).get('/api/analytics/price-movement?slug=dishonored').set(admin)

    expect(body.entries[0]).toMatchObject({ amount: 100, changeFromPrev: -300, pctChange: -75, movingAvg7: 250 })
  })
})

describe('account pages', () => {
  it.each(ACCOUNT_PAGES)('/me/%s needs a signed-in user', async (page) => {
    expect((await request(app).get(`/api/users/me/${page}`)).status).toBe(401)
    expect((await request(app).get(`/api/users/me/${page}`).set(fan)).status).toBe(200)
  })

  it.each([
    ['price-alerts', { gameSlug: 'dishonored' }],
    ['tournament-subscriptions', { scope: 'ALL' }]
  ])('keeps %s away from other users', async (page, alert) => {
    const { body } = await request(app).post(`/api/users/me/${page}`).set(fan).send(alert)
    const url = `/api/users/me/${page}/${body.id}`

    expect((await request(app).patch(url).set(other).send({ isActive: false })).status).toBe(404)
    expect((await request(app).delete(url).set(other)).status).toBe(404)
    expect((await request(app).get(`/api/users/me/${page}`).set(other)).body).toEqual([])

    expect((await request(app).patch(url).set(fan).send({ isActive: false })).body.isActive).toBe(false)
    expect((await request(app).delete(url).set(fan)).status).toBe(200)
  })
})
